import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const app = fileURLToPath(new URL("..", import.meta.url));
const evidence = path.resolve(app, process.env.AKS_TEST_EVIDENCE ?? "../docs/v031/evidence");
const port = Number(process.env.AKS_PORT ?? 3431);
const url = "http://127.0.0.1:" + port;
const staticExport = process.env.AKS_TEST_STATIC === "1";
const launch = staticExport ? ["scripts/serve-static-v012.mjs"]
  : ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"];
const server = spawn(process.execPath, launch, { cwd: app, stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) } });
const report = { staticExport, runs: [], axe: {}, errors: [], render: {} };
let browser;
await mkdir(evidence, { recursive: true });

const exactButton = (scope, name) => scope.getByRole("button", { name, exact: true });
const explorer = (page) => page.locator('[data-aks-panel="project-explorer"]:visible');
const inspector = (page) => page.locator('[data-aks-panel="project-inspector"]:visible');
const modal = (page) => page.locator(".aks-section-dialog");
async function shot(page, name) {
  if (process.env.AKS_CAPTURE !== "0") await page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled" });
}
async function audit(page, name) {
  const results = await new AxeBuilder({ page }).exclude("canvas").exclude(".gg-view-cube")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  report.axe[name] = results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
}
async function context(options) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") report.errors.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) report.errors.push(response.status() + " " + response.url()); });
  await page.addInitScript(() => {
    document.addEventListener("geogen-camera-frame", (event) => {
      event.target.dataset.cameraPose = JSON.stringify(event.detail.pose);
      event.target.dataset.renderInfo = JSON.stringify(event.detail.render);
    });
  });
  return page;
}
async function go(page, query) {
  await page.goto(url + "/viewer/?" + query);
  await page.locator("canvas[data-camera-pose]").waitFor({ timeout: 25_000 });
}
async function openLibrary(page) {
  await exactButton(explorer(page), "Biblioteca de seções").click();
  await modal(page).waitFor();
}
async function create(page, name, family, assign = false) {
  const library = modal(page);
  await exactButton(library, "Nova seção").click();
  const form = library.locator(".aks-section-form");
  await form.getByLabel("Nome", { exact: true }).fill(name);
  await form.locator("select").selectOption(family);
  await library.locator("[data-aks-section-preview]").waitFor();
  if (family === "rhs") {
    await form.getByLabel("Espessura t (mm)", { exact: true }).fill("150 mm");
    assert.ok(await exactButton(form, "Salvar seção").isDisabled());
    await form.getByLabel("Espessura t (mm)", { exact: true }).fill("5 mm");
  }
  await exactButton(form, assign ? "Salvar e atribuir" : "Salvar seção").click();
  await library.getByRole("heading", { name, exact: true }).waitFor();
}
async function savedProject(page) {
  const pending = page.waitForEvent("download");
  await exactButton(page, "Salvar projeto AKS").click();
  const file = await pending;
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { if ((await fetch(url)).ok) { ready = true; break; } } catch { /* server warming up */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, "Section smoke server did not become ready");
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await context({ locale: "pt-BR", colorScheme: "light", viewport: { width: 1440, height: 900 } });
  await go(page, "example=spatial");
  const tree = explorer(page);
  await tree.getByRole("combobox", { name: "Categoria" }).selectOption("members");
  await exactButton(tree, "M1").click();
  await openLibrary(page);
  await create(page, "Retângulo 200 × 400", "rectangle", true);
  await create(page, "Perfil I de autoria", "i");
  await create(page, "Tubo com vazio", "rhs");
  await create(page, "Cantoneira assimétrica", "angle");
  const library = modal(page);
  assert.match(await library.innerText(), /Eixos principais|Exibir no desenho/);
  await shot(page, "01-editor-cantoneira");
  await audit(page, "desktopEditorPT");
  await library.locator(".aks-section-list select").first().selectOption("catalog");
  await library.getByRole("button", { name: /IPE 200/ }).click();
  await library.getByText(/Euronorm 19-57/).waitFor();
  await exactButton(library, "Adicionar ao projeto").click();
  await library.getByRole("heading", { name: "IPE 200", exact: true }).waitFor();
  await shot(page, "02-catalogo-ipe");
  await exactButton(library, "Fechar").click();
  await exactButton(tree, "M2").click();
  await exactButton(tree, "M3").click({ modifiers: ["Control"] });
  await openLibrary(page);
  await library.getByRole("button", { name: /Tubo com vazio/ }).click();
  assert.match(await library.innerText(), /Barras selecionadas 2/);
  await exactButton(library, "Atribuir seção").click();
  await exactButton(library, "90°").click();
  await exactButton(library, "Aplicar rotação").click();
  await exactButton(library, "Editar seção").click();
  await library.getByText(/A atualização afeta todas/).waitFor();
  await library.getByLabel("Altura h (mm)", { exact: true }).fill("250");
  await exactButton(library, "Atualizar definição").click();
  await exactButton(library, "Fechar").click();
  await page.locator('[data-aks-action="undo"]').click();
  assert.equal((await savedProject(page)).models[0].sections.find(({ label }) => label === "Tubo com vazio").definition.dimensionsM.h, .2);
  await page.locator('[data-aks-action="redo"]').click();
  const saved = await savedProject(page);
  const section = saved.models[0].sections.find(({ label }) => label === "Tubo com vazio");
  assert.equal(section.definition.dimensionsM.h, .25);
  assert.equal(saved.models[0].members.filter(({ sectionId }) => sectionId === section.id).length, 2);
  assert.ok(saved.models[0].members.filter(({ sectionId }) => sectionId === section.id).every(({ sectionRotationRad }) => sectionRotationRad === Math.PI/2));
  assert.notEqual(saved.models[0].members[0].sectionId, section.id);
  assert.ok(saved.models[0].members.every(({ materialId }) => materialId === undefined));
  const canvas = page.locator("canvas");
  await canvas.evaluate((node) => { node.dataset.sameCanvas = "yes"; });
  const pose = await canvas.getAttribute("data-camera-pose");
  const before = JSON.parse(await canvas.getAttribute("data-render-info"));
  await exactButton(page, "Modelo físico").click();
  await page.getByText(/Barras sem geometria física aparecem como linhas/).waitFor();
  await page.waitForFunction((triangles) => Number(JSON.parse(document.querySelector("canvas").dataset.renderInfo).triangles) !== triangles, before.triangles);
  const physical = JSON.parse(await canvas.getAttribute("data-render-info"));
  assert.equal(await canvas.getAttribute("data-same-canvas"), "yes");
  assert.equal(await canvas.getAttribute("data-camera-pose"), pose);
  report.render.desktop = { analytical: before, physical };
  assert.ok(physical.triangles >= 80, JSON.stringify(report.render.desktop));
  await shot(page, "03-modelo-fisico-espacial");
  await audit(page, "desktopPhysicalPT");
  await page.getByText("Visibilidade analítica", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Cores por seção", exact: true }).check();
  const legend = page.getByRole("list", { name: "Cores por seção", exact: true });
  await legend.getByRole("button", { name: /Tubo com vazio/ }).click();
  await legend.getByRole("button", { name: /Tubo com vazio/ }).click();
  await page.getByRole("checkbox", { name: "Cores por seção", exact: true }).uncheck();
  await page.getByText("Visibilidade analítica", { exact: true }).click();
  await exactButton(page, "Nós e barras").click();
  assert.equal(await canvas.getAttribute("data-camera-pose"), pose);
  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "sections.aks.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)),
  });
  await openLibrary(page);
  await modal(page).getByRole("button", { name: /Tubo com vazio/ }).waitFor();
  await exactButton(modal(page), "Fechar").click();
  report.runs.push("Parametric rectangle, I, RHS with validation, and asymmetric angle. Catalog add. Single and batch assignments. Rotation, shared update, undo/redo, save/reopen, derived WebGL triangles, canvas/camera continuity.");

  await go(page, "sample=analytical");
  await exactButton(page, "Nós e barras").click();
  await explorer(page).getByRole("combobox", { name: "Categoria" }).selectOption("sections");
  await explorer(page).getByRole("button", { name: /COL-400x400/ }).click();
  await exactButton(inspector(page), "Biblioteca de seções").click();
  await modal(page).getByText(/IfcRectangleProfileDef/).waitFor();
  await modal(page).locator("[data-aks-section-preview]").waitFor();
  await shot(page, "04-perfil-ifc");
  await exactButton(modal(page), "Fechar").click();
  await exactButton(page, "Modelo físico").click();
  await page.getByLabel("Origem física").selectOption("overlay");
  await page.getByLabel("Origem física").selectOption("original");
  report.runs.push("IFC source profile inspection, derived and original physical source switching.");

  const tablet = await context({ locale: "fr", colorScheme: "dark", isMobile: true, hasTouch: true, viewport: { width: 768, height: 1024 } });
  await go(tablet, "example=truss&sections=1");
  await exactButton(tablet, "Bibliothèque de sections").first().click();
  await modal(tablet).getByRole("button", { name: /CHS/ }).click();
  await modal(tablet).locator("[data-aks-section-preview]").waitFor();
  assert.equal(await tablet.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await audit(tablet, "tabletSectionFR");
  await shot(tablet, "05-editor-tablet-fr");

  const mobile = await context({ locale: "en-US", colorScheme: "dark", isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 } });
  await go(mobile, "example=beam&sections=1");
  await exactButton(mobile, "Section library").first().click();
  await modal(mobile).getByRole("button", { name: /RECTANGLE/ }).click();
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await audit(mobile, "mobileSectionEN");
  report.runs.push("Touch emulation and dark theme on tablet French and mobile English, with no page-level horizontal overflow.");
  assert.deepEqual(report.errors, []);
  assert.equal(Object.values(report.axe).flat().length, 0, JSON.stringify(report.axe, null, 2));
  console.log(`AKS Section Engine browser verification passed (${staticExport ? "static export" : "Next.js server"}).`);
} finally {
  await writeFile(path.join(evidence, staticExport ? "static-browser.json" : "browser.json"), JSON.stringify(report, null, 2) + "\n");
  await browser?.close();
  server.kill();
}
