import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const appDir = fileURLToPath(new URL("..", import.meta.url));
const evidence = path.resolve(appDir, process.env.AKS_TEST_EVIDENCE ?? "../docs/v02/evidence");
await mkdir(evidence, { recursive: true });
const port = Number(process.env.AKS_PORT ?? 3418);
const url = "http://127.0.0.1:" + port;
const useStatic = process.env.AKS_TEST_STATIC === "1";
const launch = useStatic ? ["scripts/serve-static-v012.mjs"]
  : [path.join(appDir, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"];
const server = spawn(process.execPath, launch, {
  cwd: appDir, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) },
});
const report = { runs: [], axe: {}, errors: [] };
let browser;

async function ready() {
  for (let i = 0; i < 70; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* server warming up */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("AKS did not start");
}
async function axe(page, name) {
  const result = await new AxeBuilder({ page }).exclude("canvas").exclude(".gg-view-cube")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  report.axe[name] = result.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }));
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const explorer = (page) => page.locator('[data-aks-panel="project-explorer"]');
const inspector = (page) => page.locator('[data-aks-panel="project-inspector"]');
const matching = (name) => new RegExp(name);
const canvasReady = (page) => page.locator("canvas").waitFor({ timeout: 20_000 });
const screenshot = (page, name) => page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled" });
function observe(page) {
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("console", (msg) => { if (msg.type() === "error") report.errors.push(`${msg.text()} (${msg.location().url})`); });
  page.on("response", (response) => { if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`); });
}

try {
  await ready();
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const desktop = await browser.newContext({ locale: "pt-BR", colorScheme: "light", viewport: { width: 1440, height: 900 } });
  const page = await desktop.newPage();
  await page.addInitScript(() => document.addEventListener("geogen-camera-frame", (event) => {
    event.target.dataset.testCameraPose = JSON.stringify(event.detail.pose);
  }));
  observe(page);
  await page.goto(url);
  await page.getByRole("link", { name: "Criar estrutura", exact: true }).waitFor();
  await screenshot(page, "00-home");
  await page.getByRole("link", { name: "Criar estrutura", exact: true }).click();
  await canvasReady(page);
  await explorer(page).locator("summary").getByText("Adicionar nó", { exact: true }).click();
  async function addNode(name, x, y, z) {
    const panel = explorer(page);
    const nodeForm = panel.locator("form").first();
    await nodeForm.locator('input[name="label"]').fill(name);
    for (const [key, value] of Object.entries({ X: x, Y: y, Z: z })) await nodeForm.locator(`input[name="${key}"]`).fill(String(value));
    await button(nodeForm, "Adicionar nó").click();
  }
  await addNode("A", 0, 0, 0);
  await addNode("B", 4, 0, 0);
  await explorer(page).locator("summary").getByText("Adicionar barra", { exact: true }).click();
  const memberForm = explorer(page).locator("form").nth(1);
  await memberForm.locator('input[name="label"]').fill("AB");
  await memberForm.locator('select[name="from"]').selectOption({ label: "A · 1" });
  await memberForm.locator('select[name="to"]').selectOption({ label: "B · 2" });
  await button(memberForm, "Adicionar barra").click();
  await inspector(page).getByText("AB", { exact: true }).waitFor();
  assert.match(await inspector(page).innerText(), /4 m/);
  await button(inspector(page), "B").click();
  await inspector(page).getByText("Editar coordenadas", { exact: true }).click();
  await inspector(page).locator('input[name="X"]').fill("3");
  await inspector(page).locator('input[name="Z"]').fill("4");
  await button(inspector(page), "Aplicar coordenadas").click();
  await button(inspector(page), "Excluir entidade").click();
  await page.getByRole("alert").getByText(/dependem desta seleção/).waitFor();
  await page.getByRole("alert").getByRole("button").click();
  await button(inspector(page), "AB").click();
  assert.match(await inspector(page).innerText(), /5 m/);
  await page.getByText("Visibilidade analítica", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Eixos locais" }).check();
  await page.getByRole("checkbox", { name: "Rótulos" }).check();
  await page.getByText("Visibilidade analítica", { exact: true }).click();
  await button(inspector(page), "Enquadrar").click();
  await page.waitForTimeout(550);
  await screenshot(page, "01-manual-inspector");
  await axe(page, "manualDesktop");
  const downloadPromise = page.waitForEvent("download");
  await button(page, "Salvar projeto AKS").click();
  const download = await downloadPromise;
  const filename = await download.path();
  const saved = JSON.parse(await readFile(filename, "utf8"));
  assert.equal(saved.models[0].members.length, 1);
  assert.deepEqual(saved.models[0].nodes[1].position, [3, 0, 4]);
  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "fixture.aks.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)),
  });
  await explorer(page).getByRole("button", { name: "B", exact: true }).click();
  assert.match(await inspector(page).innerText(), /3 · 0 · 4 m/);
  await button(inspector(page), "Enquadrar").click();
  await page.waitForTimeout(600);
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  await page.mouse.click(box.x + box.width * 0.15, box.y + box.height * 0.35);
  await inspector(page).getByText("Selecione uma entidade", { exact: true }).waitFor();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await inspector(page).getByRole("heading", { name: "B", exact: true }).waitFor();
  report.runs.push("Manual project, two nodes, member, edit, dependency rejection, fit, canvas picking, save and native load");

  await page.goto(url + "/viewer?sample=analytical");
  await canvasReady(page);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.testCameraPose);
  const pose = await page.locator("canvas").getAttribute("data-test-camera-pose");
  await page.locator("canvas").evaluate((canvas) => { canvas.dataset.v02SameCanvas = "yes"; });
  await button(page, "Nós e barras").click();
  const analyticalPanel = explorer(page);
  await analyticalPanel.getByRole("combobox", { name: "Categoria" }).selectOption("members");
  await analyticalPanel.getByRole("button", { name: matching("M2") }).click();
  assert.match(await inspector(page).innerText(), /6 m/);
  await page.getByText("Visibilidade analítica", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Eixos locais" }).check();
  await page.getByText("Visibilidade analítica", { exact: true }).click();
  assert.equal(await page.locator("canvas").getAttribute("data-v02-same-canvas"), "yes");
  assert.equal(await page.locator("canvas").getAttribute("data-test-camera-pose"), pose);
  await screenshot(page, "02-ifc-analytical");
  await axe(page, "ifcAnalyticalDesktop");
  await button(inspector(page), "Ver elemento físico").click();
  await page.getByRole("button", { name: /Ver entidade analítica.*M2/ }).waitFor();
  assert.equal(await page.locator("canvas").getAttribute("data-v02-same-canvas"), "yes");
  assert.equal(await page.locator("canvas").getAttribute("data-test-camera-pose"), pose);
  await screenshot(page, "03-ifc-physical");
  await page.getByRole("button", { name: /Ver entidade analítica.*M2/ }).click();
  assert.match(await inspector(page).innerText(), /RIGID_JOINED_MEMBER/);
  report.runs.push("IFC worker, explicit member inspection, local axes and bidirectional physical mapping on the same canvas");

  await page.goto(url + "/viewer?sample=physical");
  await canvasReady(page);
  await button(page, "Nós e barras").click();
  await page.getByRole("status").filter({ hasText: /Nenhum modelo analítico/ }).waitFor();
  await explorer(page).getByRole("combobox", { name: "Categoria" }).selectOption("diagnostics");
  await button(explorer(page), "IFC apenas físico").waitFor();
  await screenshot(page, "04-physical-only");
  report.runs.push("Physical IFC empty analytical view and source diagnostics");

  const tablet = await browser.newContext({ locale: "fr", colorScheme: "dark", isMobile: true, hasTouch: true,
    viewport: { width: 768, height: 1024 }, deviceScaleFactor: 1 });
  const touch = await tablet.newPage();
  observe(touch);
  await touch.goto(url + "/viewer?example=disconnected");
  await canvasReady(touch);
  await button(touch, "Cadrer").click();
  await touch.locator('button[aria-keyshortcuts="["]').click();
  await explorer(touch).getByRole("combobox", { name: "Catégorie" }).selectOption("diagnostics");
  await explorer(touch).getByRole("button", { name: /potentiellement coïncidents/ }).waitFor();
  assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await screenshot(touch, "05-tablet-fr-dark");
  await axe(touch, "tabletFrenchDark");
  const unitBefore = await touch.locator("html").getAttribute("lang");
  assert.match(unitBefore, /^fr/);
  await touch.keyboard.press("Escape");
  await touch.goto(url + "/viewer?example=portal");
  await canvasReady(touch);
  assert.match(await touch.locator(".aks-analytical-dock").innerText(), /4 nœuds · 3 barres/);
  const english = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 800 } });
  const englishPage = await english.newPage();
  observe(englishPage);
  await englishPage.goto(url + "/viewer?example=beam");
  await canvasReady(englishPage);
  await button(englishPage, "Nodes & lines").waitFor();
  assert.match(await englishPage.locator(".aks-analytical-dock").innerText(), /2 nodes · 1 member/);
  report.runs.push("Tablet touch emulation, dark French workspace, English workspace, Portuguese desktop");
  assert.deepEqual(report.errors, []);
  assert.equal(Object.values(report.axe).flat().length, 0, JSON.stringify(report.axe, null, 2));
  console.log("Structural browser verification passed.");
} finally {
  await writeFile(path.join(evidence, "browser.json"), JSON.stringify(report, null, 2) + "\n");
  await browser?.close();
  server.kill();
}
