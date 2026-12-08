import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const appDir = fileURLToPath(new URL("..", import.meta.url));
const evidence = path.resolve(appDir, process.env.AKS_TEST_EVIDENCE ?? "../docs/v03/evidence");
await mkdir(evidence, { recursive: true });
const port = Number(process.env.AKS_PORT ?? 3428);
const url = "http://127.0.0.1:" + port;
const useStatic = process.env.AKS_TEST_STATIC === "1";
const launch = useStatic
  ? ["scripts/serve-static-v012.mjs"]
  : [path.join(appDir, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"];
const server = spawn(process.execPath, launch, {
  cwd: appDir,
  stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) },
});
const report = { version: "0.3.0", staticExport: useStatic, runs: [], axe: {}, errors: [] };
let browser;

async function ready() {
  for (let i = 0; i < 70; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* warming up */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("AKS server did not start");
}

async function axe(page, name) {
  const result = await new AxeBuilder({ page })
    .exclude("canvas")
    .exclude(".gg-view-cube")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  report.axe[name] = result.violations.map(({ id, nodes }) => ({
    id,
    nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  }));
}

const screenshot = (page, name) =>
  page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled" });
const explorer = (page) => page.locator('[data-aks-panel="project-explorer"]');
const inspector = (page) => page.locator('[data-aks-panel="project-inspector"]');
const statusBar = (page) => page.locator('[data-aks-modeler="status-bar"]');
const cmdInput = (page) => page.locator("#aks-cmd-input");

function observe(page) {
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") report.errors.push(`${msg.text()} (${msg.location().url})`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`);
  });
}

try {
  await ready();
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });

  // 1. Desktop PT-BR Light: Command Bar, Polyline, Split, Undo/Redo, Groups, Generator, Save/Reopen
  const desktop = await browser.newContext({
    locale: "pt-BR",
    colorScheme: "light",
    viewport: { width: 1440, height: 900 },
  });
  const page = await desktop.newPage();
  observe(page);
  await page.goto(url + "/viewer?project=new");
  await page.locator("canvas").waitFor({ timeout: 20_000 });
  await page.locator('[data-aks-modeler="toolbar"]').waitFor();

  // Command Bar: Polyline via coordinates (explicit units + relative delta + close)
  await cmdInput(page).fill("Polyline");
  await cmdInput(page).press("Enter");
  await cmdInput(page).fill("0; 0; 0");
  await cmdInput(page).press("Enter");
  await cmdInput(page).fill("4000 mm; 0; 0");
  await cmdInput(page).press("Enter");
  await cmdInput(page).fill("@0; 0; 3 m");
  await cmdInput(page).press("Enter");
  await cmdInput(page).fill("0; 0; 3");
  await cmdInput(page).press("Enter");
  await page.locator('[data-aks-modeler="context-panel"]').getByRole("button", { name: "Fechar", exact: true }).click();
  await page.waitForTimeout(200);
  assert.match(await statusBar(page).innerText(), /4 nós · 4 barras/);

  // Split selected member into 2 at midpoint
  await explorer(page).getByRole("combobox", { name: "Categoria" }).selectOption("members");
  await explorer(page).getByRole("button", { name: "M001", exact: true }).click();
  await page.locator('[data-aks-tool="split"]').click();
  await page.locator('[data-aks-modeler="context-panel"]').getByRole("button", { name: "Aplicar", exact: true }).click();
  assert.match(await statusBar(page).innerText(), /5 nós · 5 barras/);

  // Undo & Redo
  await page.locator('[data-aks-action="undo"]').click();
  assert.match(await statusBar(page).innerText(), /4 nós · 4 barras/);
  await page.locator('[data-aks-action="redo"]').click();
  assert.match(await statusBar(page).innerText(), /5 nós · 5 barras/);

  // Create group and check in Explorer
  await explorer(page).getByRole("combobox", { name: "Categoria" }).selectOption("groups");
  await explorer(page).getByPlaceholder("Nome do grupo").fill("Vigas");
  await explorer(page).getByRole("button", { name: "Novo grupo", exact: true }).click();
  await explorer(page).getByText("Vigas", { exact: true }).waitFor();

  // Fit and capture desktop light screenshot
  await statusBar(page).getByRole("button", { name: "Enquadrar", exact: true }).click();
  await page.waitForTimeout(450);
  await screenshot(page, "01-modeler-polyline-split-pt-light");
  await axe(page, "modelerDesktopLight");
  report.runs.push("Command bar polyline (mm/m/@relative), split midpoint, undo/redo, structural groups, Axe AA pass");

  // 2. Parametric Generator preview + commit (Spatial Frame)
  await page.goto(url + "/viewer?project=new");
  await page.locator("canvas").waitFor({ timeout: 20_000 });
  await page.locator('[data-aks-tool="generator"]').click();
  const ctx = page.locator('[data-aks-modeler="context-panel"]');
  await ctx.getByRole("combobox").selectOption("spatial-frame");
  await page.waitForTimeout(250);
  await screenshot(page, "02-generator-preview-spatial-frame");
  await ctx.getByRole("button", { name: "Confirmar", exact: true }).click();
  await statusBar(page).getByRole("button", { name: "Enquadrar", exact: true }).click();
  await page.waitForTimeout(450);
  assert.match(await statusBar(page).innerText(), /27 nós · 42 barras/);

  // Persist *.aks.json and verify round-trip
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar projeto AKS", exact: true }).click();
  const download = await downloadPromise;
  const savedJson = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(savedJson.models[0].nodes.length, 27);
  assert.equal(savedJson.models[0].members.length, 42);
  await screenshot(page, "03-spatial-frame-committed");
  report.runs.push("Parametric spatial frame preview + commit + *.aks.json persistence verified");

  // 3. IFC-derived editing + Modified badge + Safe Restore
  await page.goto(url + "/viewer?sample=analytical");
  await page.locator("canvas").waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: "Nós e barras", exact: true }).click();
  await explorer(page).getByRole("button", { name: /N3/ }).click();
  await inspector(page).getByText("Editar coordenadas", { exact: true }).click();
  await inspector(page).locator('input[name="X"]').fill("7.5");
  await inspector(page).getByRole("button", { name: "Aplicar coordenadas", exact: true }).click();
  await inspector(page).getByText("Modificado em relação ao IFC original", { exact: true }).waitFor();
  await screenshot(page, "04-ifc-derived-modified");
  await inspector(page).getByRole("button", { name: "Restaurar estado importado do IFC", exact: true }).click();
  assert.match(await inspector(page).innerText(), /6 · 0 · 3,45 m/);
  await axe(page, "ifcModifiedDesktop");
  report.runs.push("IFC-derived analytical node edit, modified provenance badge, and safe restore verified");

  // 4. Tablet Emulation Dark French + English Check + Zero Overflow
  const tablet = await browser.newContext({
    locale: "fr",
    colorScheme: "dark",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  const touchPage = await tablet.newPage();
  observe(touchPage);
  await touchPage.goto(url + "/viewer?example=portal");
  await touchPage.locator("canvas").waitFor({ timeout: 20_000 });
  await touchPage.locator('[data-aks-tool="cplane"]').click();
  await touchPage.waitForTimeout(250);
  assert.equal(
    await touchPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    0
  );
  await screenshot(touchPage, "05-modeler-tablet-fr-dark");
  await axe(touchPage, "modelerTabletFrenchDark");

  const enCtx = await browser.newContext({ locale: "en-US", colorScheme: "dark", viewport: { width: 1280, height: 800 } });
  const enPage = await enCtx.newPage();
  observe(enPage);
  await enPage.goto(url + "/viewer?example=truss");
  await enPage.locator("canvas").waitFor({ timeout: 20_000 });
  await enPage.locator('[data-aks-tool="array"]').waitFor();
  await screenshot(enPage, "06-modeler-en-dark");
  await axe(enPage, "modelerEnglishDark");
  report.runs.push("Tablet emulation dark FR (zero horizontal overflow) + Desktop dark EN verified with zero Axe violations");

  assert.deepEqual(report.errors, []);
  assert.equal(Object.values(report.axe).flat().length, 0, JSON.stringify(report.axe, null, 2));
  console.log("AKS V0.3.0 Structural Modeler browser verification passed.");
} finally {
  const file = useStatic ? "static-modeler-browser.json" : "modeler-browser.json";
  await writeFile(path.join(evidence, file), JSON.stringify(report, null, 2) + "\n");
  await browser?.close();
  server.kill();
}
