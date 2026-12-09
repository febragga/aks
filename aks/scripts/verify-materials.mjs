import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const app = fileURLToPath(new URL("..", import.meta.url));
const evidence = path.resolve(app, process.env.AKS_TEST_EVIDENCE ?? "../docs/v033/evidence");
const port = Number(process.env.AKS_PORT ?? 3434);
const url = "http://127.0.0.1:" + port;
const staticExport = process.env.AKS_TEST_STATIC === "1";
const launch = staticExport ? ["scripts/serve-static-v012.mjs"]
  : ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"];
await mkdir(evidence, { recursive: true });
const server = spawn(process.execPath, launch, { cwd: app, stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) } });
const report = { staticExport, runs: [], axe: {}, errors: [], render: {} };
const exact = (scope, name) => scope.getByRole("button", { name, exact: true });
const library = (page) => page.locator(".aks-material-dialog[open]");
const explorer = (page) => page.locator('[data-aks-panel="project-explorer"]:visible');
const inspector = (page) => page.locator('[data-aks-panel="project-inspector"]:visible');
let browser;
async function open(options, parameters = "example=spatial&sections=1") {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") report.errors.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) report.errors.push(response.status() + " " + response.url()); });
  await page.addInitScript(() => {
    document.addEventListener("geogen-camera-frame", (event) => {
      event.target.dataset.cameraPose = JSON.stringify(event.detail.pose);
      event.target.dataset.materialRender = JSON.stringify(event.detail.render);
      const { camera, region } = event.detail;
      if (!camera || !region) return;
      const point = new camera.position.constructor(0, 1.5, 0).project(camera);
      const bounds = event.target.getBoundingClientRect();
      event.target.dataset.materialPick = JSON.stringify([bounds.left + region.x + (point.x + 1) * region.width / 2,
        bounds.top + region.y + (1 - point.y) * region.height / 2]);
    });
  });
  await page.goto(url + "/viewer/?" + parameters);
  await page.locator("canvas[data-camera-pose]").waitFor({ timeout: 30_000 });
  return page;
}
async function capture(page, name) {
  const scan = await new AxeBuilder({ page }).include(".aks-material-dialog")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  report.axe[name] = scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
  const overflow = await library(page).evaluate((element) =>
    Math.max(element.scrollWidth - element.clientWidth, ...[...element.querySelectorAll(".aks-section-workspace, .aks-material-content")]
      .map((node) => node.scrollWidth - node.clientWidth)));
  assert.equal(overflow, 0, name + " horizontal overflow");
  if (process.env.AKS_CAPTURE !== "0" && !staticExport) await page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled" });
}
async function download(page, action) {
  const pending = page.waitForEvent("download");
  await action.click();
  return JSON.parse(await readFile(await (await pending).path(), "utf8"));
}
async function clickLibrary(page, name) {
  const desktop = exact(explorer(page), name);
  await (await desktop.count() ? desktop : exact(page, name).first()).click();
  await library(page).waitFor();
}
try {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) break; } catch { /* starting */ }
    if (i === 79) throw new Error("Material smoke server did not become ready");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await open({ locale: "pt-BR", colorScheme: "light", viewport: { width: 1440, height: 900 } });
  const modal = library(page);
  const name = "Biblioteca de materiais";
  const tree = explorer(page);
  await tree.getByRole("combobox", { name: "Categoria", exact: true }).selectOption("members");
  await exact(tree, "M1").click();
  await exact(tree, "M2").click({ modifiers: ["Control"] });
  await clickLibrary(page, name);
  await modal.getByLabel("Origem", { exact: true }).selectOption("standard");
  await exact(modal, "C30/37 · EN 1992").click();
  await modal.getByLabel("Comparar com").selectOption("catalog/a36");
  await modal.getByRole("img", { name: /Tensão × deformação/ }).waitFor();
  await capture(page, "materials-catalog-pt");
  const catalog = await download(page, exact(modal, "Exportar material"));
  assert.equal(catalog.materials[0].catalog.id, "aks-materials/1/c30");
  await exact(modal, "Novo material").click();
  const editor = modal.locator("form");
  await editor.getByLabel("Nome", { exact: true }).fill("Material de ensaio");
  await editor.getByLabel("Modelo constitutivo").selectOption("linear-isotropic");
  await editor.getByLabel("Unidade · E", { exact: true }).selectOption("GPa");
  await editor.getByLabel("E", { exact: true }).fill("200");
  await editor.getByLabel("ν", { exact: true }).fill("0,5");
  await exact(editor, "Salvar").click();
  assert.match(await modal.getByRole("alert").innerText(), /Revise/);
  await editor.getByLabel("ν", { exact: true }).fill("0,30");
  await editor.getByLabel("ρ", { exact: true }).fill("7850");
  await capture(page, "materials-editor-pt");
  await exact(editor, "Adicionar e atribuir").click();
  await modal.getByRole("heading", { name: "Material de ensaio" }).waitFor();
  await exact(modal, "Salvar na biblioteca pessoal").click();
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  assert.ok(await exact(tree, name).evaluate((element) => document.activeElement === element), "Escape returns focus to the opener");
  await page.locator('[data-aks-action="undo"]').click();
  let saved = await download(page, exact(page, "Salvar projeto AKS"));
  assert.equal(saved.models[0].materials.length, 0);
  await page.locator('[data-aks-action="redo"]').click();
  saved = await download(page, exact(page, "Salvar projeto AKS"));
  const [material] = saved.models[0].materials;
  assert.equal(material.elastic.ePa, 200e9);
  assert.equal(saved.models[0].members.filter(({ materialId }) => materialId === material.id).length, 2);
  assert.equal(saved.models[0].loads.length, 0);
  await exact(tree, "M1").click();
  await inspector(page).getByText("Propriedades mecânicas da barra").waitFor();
  await exact(inspector(page), name).click();
  await modal.getByRole("heading", { name: "Material de ensaio" }).waitFor();
  await exact(modal, "Fechar").click();
  await exact(page, "Modelo físico").click();
  const canvas = page.locator("canvas[data-camera-pose]");
  await canvas.evaluate((node) => { node.dataset.materialCanvas = "retained"; });
  const pose = await canvas.getAttribute("data-camera-pose");
  const visibility = page.locator(".aks-view-visibility");
  await visibility.locator("summary").click();
  await visibility.getByLabel("Cores por material").check();
  await visibility.getByRole("list", { name: "Cores por material" }).getByText("Material de ensaio").waitFor();
  await visibility.locator("summary").click();
  assert.equal(await canvas.getAttribute("data-material-canvas"), "retained");
  assert.equal(await canvas.getAttribute("data-camera-pose"), pose);
  const render = JSON.parse(await canvas.getAttribute("data-material-render"));
  assert.ok(render.triangles > 0);
  await exact(tree, "M2").click();
  await page.mouse.click(...JSON.parse(await canvas.getAttribute("data-material-pick")));
  await inspector(page).getByRole("heading", { name: "M1", exact: true }).waitFor();
  report.render.physicalByMaterial = { ...render, canvasPreserved: true, cameraPreserved: true, picked: "M1" };
  if (process.env.AKS_CAPTURE !== "0" && !staticExport) {
    await page.screenshot({ path: path.join(evidence, "materials-physical-pt.png"), animations: "disabled" });
  }
  await page.reload();
  await clickLibrary(page, name);
  await modal.getByLabel("Origem", { exact: true }).selectOption("personal");
  await exact(modal, "Material de ensaio").waitFor();
  await modal.locator('input[type="file"]').setInputFiles({ name: "catalog.aks-materials.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(catalog)) });
  await exact(modal, "C30/37 · EN 1992").waitFor();
  report.runs.push("PT-BR desktop: catalog, comparison, input, validation, batch assign, undo/redo, inspector, colors, physical picking, personal persistence and portable import");
  await page.context().close();

  for (const [locale, width, height, title, shelf] of [
    ["fr", 768, 1024, "Bibliothèque de matériaux", "Origine"], ["en", 375, 812, "Material library", "Source"],
  ]) {
    const mobile = await open({ locale, colorScheme: "dark", viewport: { width, height }, isMobile: true, hasTouch: true },
      "example=portal&materials=1");
    await clickLibrary(mobile, title);
    await library(mobile).getByLabel(shelf, { exact: true }).selectOption("standard");
    await exact(library(mobile), "ASTM A36").click();
    await capture(mobile, "materials-" + locale + "-" + width);
    report.runs.push(locale + " dark touch " + width + "×" + height);
    await mobile.context().close();
  }
  assert.deepEqual(report.errors, []);
  assert.ok(Object.values(report.axe).every((items) => items.length === 0), JSON.stringify(report.axe));
  console.log(`AKS Material Library verified (${staticExport ? "static export" : "Next.js"}).`);
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  await browser?.close();
  server.kill();
  await writeFile(path.join(evidence, staticExport ? "materials-static-browser.json" : "materials-browser.json"), JSON.stringify(report, null, 2) + "\n");
}
