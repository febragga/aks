import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const suite = process.argv[2] === "supports" ? "supports" : "loads";
const app = fileURLToPath(new URL("..", import.meta.url));
const staticExport = process.env.AKS_TEST_STATIC === "1";
const evidence = path.resolve(app, process.env.AKS_TEST_EVIDENCE ?? "test-results/v034/" + (staticExport ? "static" : "next"));
const port = Number(process.env.AKS_PORT ?? (suite === "supports" ? 3436 : 3435));
const url = "http://127.0.0.1:" + port;
const launch = staticExport ? ["scripts/serve-static-v012.mjs"] : ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"];
const server = spawn(process.execPath, launch, { cwd: app, stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) } });
const report = { suite, staticExport, runs: [], errors: [], axe: {}, timing: {} };
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const dialog = (page) => page.locator("dialog.aks-load-dialog[open]");
let browser;

async function open(locale, colorScheme, viewport, example) {
  const context = await browser.newContext({ locale, colorScheme, viewport, ...(viewport.width <= 768 ? { hasTouch: true } : {}) });
  const page = await context.newPage();
  page.on("pageerror", (err) => report.errors.push(err.message));
  page.on("console", (entry) => { if (entry.type() === "error") report.errors.push(entry.text()); });
  page.on("response", (response) => { if (response.status() >= 400) report.errors.push(response.status() + " " + response.url()); });
  await page.addInitScript(() => document.addEventListener("geogen-camera-frame", (event) => {
    event.target.dataset.loadCameraPose = JSON.stringify(event.detail.pose);
  }));
  await page.goto(url + "/viewer/?" + example);
  await page.locator(".aks-load-controls").waitFor({ timeout: 30_000 });
  await page.locator("canvas").first().waitFor();
  return page;
}

async function capture(page, name, modal = true) {
  if (modal) {
    const response = await new AxeBuilder({ page }).include("dialog.aks-load-dialog").withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    report.axe[name] = response.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }));
    const horizontal = await dialog(page).evaluate((root) => Math.max(
      root.scrollWidth - root.clientWidth,
      ...Array.from(root.querySelectorAll(".aks-section-workspace, .aks-material-content"), (el) => el.scrollWidth - el.clientWidth),
    ));
    assert.ok(horizontal <= 1, name + " horizontal overflow " + horizontal);
  }
  if (process.env.AKS_CAPTURE !== "0") await page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled" });
}

async function save(page) {
  const waiting = page.waitForEvent("download");
  await button(page, "Salvar projeto AKS").click();
  return JSON.parse(await readFile(await (await waiting).path(), "utf8"));
}

try {
  await mkdir(evidence, { recursive: true });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) break; } catch { /* server starting */ }
    if (i === 79) throw new Error("Loads smoke server unavailable");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await open("pt-BR", "light", { width: 1440, height: 900 }, "load-example=combined");
  const modal = dialog(page);
  const active = page.locator(".aks-load-controls select");
  await button(page, "Cargas e apoios").click();
  await modal.waitFor();
  if (suite === "loads") {
    await button(modal, "Casos").click();
    await modal.getByLabel("Nome", { exact: true }).fill("Ensaio browser");
    await button(modal, "Salvar").click();
    await button(modal, "Ensaio browser").waitFor();
    await button(modal, "Cargas").click();
    await modal.getByLabel("Nome", { exact: true }).fill("Trapézio browser");
    await modal.getByLabel("Tipo", { exact: true }).selectOption("lineForce");
    await modal.getByLabel("Alvo", { exact: true }).selectOption({ label: "M1" });
    await modal.getByLabel("Caso de carga", { exact: true }).selectOption({ label: "Ensaio browser" });
    await modal.getByLabel("Componentes Z", { exact: true }).fill("-4000");
    await modal.getByLabel("Variação linear").check();
    await modal.getByLabel("Fim · Componentes Z", { exact: true }).fill("-10000");
    await button(modal, "Prévia").click();
    await modal.getByText("28.000", { exact: false }).first().waitFor();
    await capture(page, "loads-desktop-trapezoid-pt");
    await button(modal, "Salvar").click();
    await button(modal, "Trapézio browser").waitFor();
    await button(modal, "Novo").click();
    await modal.getByLabel("Tipo", { exact: true }).selectOption("weight");
    await modal.getByLabel("Nome", { exact: true }).fill("Gravidade browser");
    await modal.getByLabel("Caso de carga", { exact: true }).selectOption({ label: "Ensaio browser" });
    await button(modal, "Salvar").click();
    await button(modal, "Gravidade browser").click();
    await modal.getByText("ρ (kg/m³)", { exact: true }).first().waitFor();
    await button(modal, "Combinações").click();
    await modal.getByLabel("Nome", { exact: true }).fill("Sinal browser");
    await modal.getByLabel("Ensaio browser", { exact: true }).fill("-0.5");
    await button(modal, "Salvar").click();
    await button(modal, "Sinal browser").click();
    await modal.getByRole("heading", { name: "Resultante global na origem" }).waitFor();
    await modal.getByText("Exibição", { exact: true }).click();
    await modal.getByRole("slider", { name: "Escala gráfica" }).press("ArrowRight");
    await modal.getByLabel("Rótulos de carga").check();
    await button(modal, "Fechar").click();
    await page.locator('[data-aks-action="undo"]').click();
    let snapshot = await save(page);
    assert.ok(!snapshot.models[0].combinations.some(({ label }) => label === "Sinal browser"));
    await page.locator('[data-aks-action="redo"]').click();
    snapshot = await save(page);
    assert.ok(snapshot.models[0].loads.some(({ label, action }) => label === "Trapézio browser" && action.endForceNPerM[2] === -10000));
    assert.ok(snapshot.models[0].combinations.some(({ label, factors }) => label === "Sinal browser" && factors[0].factor === -0.5));
    await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
      name: "browser.aks.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(snapshot)),
    });
    await active.getByRole("option", { name: "Ensaio browser" }).waitFor({ state: "attached" });
    await page.locator(".aks-view-switch").getByRole("button").first().click();
    const physical = page.locator("[data-aks-prisms]");
    await physical.waitFor();
    const prism = await physical.getAttribute("data-aks-prisms");
    await page.locator("canvas[data-load-camera-pose]").waitFor();
    const camera = await page.locator("canvas").getAttribute("data-load-camera-pose");
    const oldCanvas = await page.locator("canvas").boundingBox();
    const values = await active.locator("option").evaluateAll((items) => items.map(({ value }) => value).filter(Boolean));
    const times = [];
    for (let i = 0; i < 15; i++) {
      const start = performance.now();
      await active.selectOption(values[i % values.length]);
      await page.locator('[data-aks-load-segments]:not([data-aks-load-segments="0"])').waitFor();
      times.push(performance.now() - start);
      assert.equal(await physical.getAttribute("data-aks-prisms"), prism);
    }
    times.sort((a, b) => a - b);
    report.timing.smallSceneSwitchMs = { samples: times.length, p50: times[7], p95: times[14] };
    assert.deepEqual(await page.locator("canvas").boundingBox(), oldCanvas);
    assert.equal(await page.locator("canvas").getAttribute("data-load-camera-pose"), camera);
    await capture(page, "loads-desktop-physical-pt", false);
    report.runs.push("PT desktop: case, trapezoid preview, weight inspector, signed combination, Undo/Redo, save/reopen, physical buffer identity and camera bounds");
  } else {
    await button(modal, "Apoios").click();
    await modal.getByLabel("Nome", { exact: true }).fill("Apoio navegador");
    await modal.getByLabel("Alvo", { exact: true }).selectOption({ label: "N1" });
    await modal.getByLabel("Predefinição", { exact: true }).selectOption("fixed");
    await button(modal, "Prévia").click();
    await capture(page, "supports-desktop-fixed-pt");
    await button(modal, "Salvar").click();
    await button(modal, "Apoio navegador").waitFor();
    await button(modal, "Liberações").click();
    await modal.getByLabel("Nome", { exact: true }).fill("Liberação navegador");
    await modal.getByLabel("Alvo", { exact: true }).selectOption({ label: "M1" });
    await button(modal, "Salvar").click();
    await button(modal, "Liberação navegador").waitFor();
    await button(modal, "Fechar").click();
    let snapshot = await save(page);
    assert.equal(snapshot.models[0].supports.find(({ label }) => label === "Apoio navegador").conditions.rz.type, "fixed");
    assert.equal(snapshot.models[0].releases.find(({ label }) => label === "Liberação navegador").conditions.rz.type, "free");
    await page.locator('[data-aks-action="undo"]').click();
    snapshot = await save(page);
    assert.equal(snapshot.models[0].releases.length, 0);
    await page.locator("#aks-cmd-input").fill("SUPPORT");
    await page.locator("#aks-cmd-input").press("Enter");
    await modal.locator("nav button[aria-pressed=true]").getByText("Apoios").waitFor();
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached" });
    report.runs.push("PT desktop: fixed support replacement, preview, end release, persisted independent DOFs, Undo, SUPPORT alias and Escape");
  }
  await page.context().close();

  for (const [locale, colorScheme, viewport, title, tab, name] of [
    ["en", "dark", { width: 768, height: 1024 }, "Loads and supports", suite === "supports" ? "Supports" : "Loads", "tablet-en-dark"],
    ["fr", "light", { width: 375, height: 812 }, "Charges et appuis", suite === "supports" ? "Appuis" : "Charges", "mobile-fr-light"],
  ]) {
    const page = await open(locale, colorScheme, viewport, "load-example=triangular-beam");
    await button(page, title).click();
    await button(dialog(page), tab).click();
    await capture(page, suite + "-" + name);
    await page.context().close();
    report.runs.push(name);
  }
  if (suite === "loads" && process.env.AKS_TEST_LARGE === "1") {
    report.timing.largeModels = [];
    const fixtures = path.resolve(app, process.env.AKS_BENCHMARK_FIXTURES ?? "test-results/v034");
    for (const n of [100, 1000, 10000]) {
      const page = await open("pt-BR", "light", { width: 1440, height: 900 }, "project=new");
      const native = path.join(fixtures, "benchmark-" + n + ".aks.json");
      const file = page.locator('input[type="file"][accept=".json,application/json"]');
      await file.setInputFiles(native);
      const active = page.locator(".aks-load-controls select");
      await active.waitFor();
      const cases = await active.locator("option").evaluateAll((options) => {
        const values = options.map(({ value }) => value).filter((value) => value.startsWith("case:"));
        return [values.find((value) => value.endsWith("/case-g")), values.find((value) => value === "case:C0"), values.length];
      });
      assert.equal(cases[2], 5);
      assert.ok(cases[0] && cases[1]);
      const canvas = page.locator("[data-aks-load-segments]");
      async function change(value, count) {
        await active.selectOption(value);
        await page.waitForFunction((segments) =>
          Number(document.querySelector("[data-aks-load-segments]")?.getAttribute("data-aks-load-segments")) === segments, count);
      }
      // Five five-segment arrows plus four segments connecting their tails.
      const segments = 29;
      await change(cases[0], n * segments);
      await change(cases[1], n / 4 * segments);
      const times = [];
      for (let i = 0; i < 15; i++) {
        const start = performance.now();
        await change(cases[i % 2], (i % 2 ? n / 4 : n) * segments);
        times.push(performance.now() - start);
      }
      await canvas.waitFor();
      const explorer = page.locator('[data-aks-panel="project-explorer"]:visible');
      await explorer.getByRole("combobox", { name: "Categoria", exact: true }).selectOption("members");
      await explorer.locator('input[type="search"]').fill("M" + (n - 1));
      await button(explorer, "M" + (n - 1)).click();
      const snapshot = await save(page);
      assert.equal(snapshot.models[0].members.length, n);
      assert.equal(snapshot.models[0].loadCases.length, 5);
      assert.equal(snapshot.models[0].combinations.length, 5);
      times.sort((a, b) => a - b);
      report.timing.largeModels.push({ members: n, samples: times.length, p50: times[7], p95: times[14] });
      await page.context().close();
    }
    report.runs.push("100, 1000 and 10000 members: case updates, filtering, selection and native open/save");
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(Object.values(report.axe).flat(), []);
  console.log("AKS " + suite + " verified (" + (staticExport ? "static" : "Next.js") + ").");
} finally {
  await writeFile(path.join(evidence, suite + "-browser.json"), JSON.stringify(report, null, 2));
  await browser?.close();
  server.kill();
}
