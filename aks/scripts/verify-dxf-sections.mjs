import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { demos, drawing, line, polyline, record, rectangle } from "./dxf-fixtures.mjs";

const app = fileURLToPath(new URL("..",import.meta.url));
const evidence = path.resolve(app,process.env.AKS_TEST_EVIDENCE ?? "../docs/v032/evidence");
const staticExport = process.env.AKS_TEST_STATIC === "1";
const port = Number(process.env.AKS_PORT ?? 3432);
const url = `http://127.0.0.1:${port}`;
const launch = staticExport ? ["scripts/serve-static-v012.mjs"]
  : ["node_modules/next/dist/bin/next","start","-p",String(port),"-H","127.0.0.1"];
const server = spawn(process.execPath,launch,{cwd:app,stdio:["ignore","inherit","inherit"],
  env:{...process.env,GEOGEN_V012_STATIC_PORT:String(port)}});
const report = { staticExport, runs:[], axe:{}, errors:[] };
let browser;
await mkdir(evidence,{recursive:true});
const button = (scope,name) => scope.getByRole("button",{name,exact:true});
const library = (page) => page.locator(".aks-section-dialog");
const wizard = (page) => page.locator(".aks-dxf-import");
const tree = (page) => page.locator('[data-aks-panel="project-explorer"]:visible');
const inspector = (page) => page.locator('[data-aks-panel="project-inspector"]:visible');

async function pageFor(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("pageerror",(error) => report.errors.push(error.message));
  page.on("console",(message) => { if (message.type() === "error") report.errors.push(message.text()); });
  page.on("response",(response) => { if (response.status() >= 400) report.errors.push(response.status()+" "+response.url()); });
  await page.addInitScript(() => document.addEventListener("geogen-camera-frame",(event) => {
    event.target.dataset.dxfPose = JSON.stringify(event.detail.pose);
    event.target.dataset.dxfRender = JSON.stringify(event.detail.render);
    const { camera, region } = event.detail;
    if (!camera || !region) return;
    const p = new camera.position.constructor(0, 1.5, 0).project(camera);
    const rect = event.target.getBoundingClientRect();
    event.target.dataset.dxfPick = JSON.stringify([rect.left + region.x + (p.x + 1) * region.width / 2,
      rect.top + region.y + (1 - p.y) * region.height / 2]);
  }));
  return page;
}
async function launchExample(page, example = "spatial") {
  await page.goto(url+"/viewer/?example="+example);
  await page.locator("canvas[data-dxf-pose]").waitFor({timeout:25000});
}
async function screenshot(page,name) {
  if (process.env.AKS_CAPTURE !== "0") await page.screenshot({path:path.join(evidence,name+".png"),animations:"disabled"});
}
async function scan(page,name) {
  const scan = await new AxeBuilder({page}).exclude("canvas").exclude(".gg-view-cube")
    .withTags(["wcag2a","wcag2aa","wcag22aa"]).analyze();
  report.axe[name] = scan.violations.map(({id,nodes}) => ({ id, targets:nodes.map(({target}) => target) }));
}
async function file(page,name,content = demos[name]) {
  await wizard(page).locator('input[name="section-dxf-file"]').setInputFiles({name,mimeType:"application/dxf",buffer:Buffer.from(content)});
}
async function importDialog(page) {
  await button(tree(page),"Biblioteca de seções").click();
  await button(library(page),"Importar DXF").click();
}
async function native(page) {
  const downloaded = page.waitForEvent("download");
  await button(page,"Salvar projeto AKS").click();
  return JSON.parse(await readFile(await (await downloaded).path(),"utf8"));
}

try {
  let ready = false;
  for (let i = 0; i < 70; i++) {
    try { if ((await fetch(url)).ok) { ready = true; break; } } catch { /* Server starting. */ }
    await new Promise((resolve) => setTimeout(resolve,250));
  }
  assert.ok(ready,"DXF test server unavailable");
  browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page = await pageFor({locale:"pt-BR",colorScheme:"light",viewport:{width:1440,height:900}});
  await launchExample(page);
  await tree(page).getByRole("combobox",{name:"Categoria"}).selectOption("members");
  await button(tree(page),"M1").click();
  await button(tree(page),"M2").click({modifiers:["Control"]});
  await importDialog(page);
  await file(page,"hollow-section.dxf");
  await wizard(page).getByText(/Unidade declarada.*mm.*INSUNITS=4/).waitFor();
  assert.equal(await button(wizard(page),"Salvar seção").count(),0);
  await button(wizard(page),"Confirmar unidade").click();
  const sourcePath = wizard(page).locator("[data-aks-dxf-preview] path.aks-dxf-line");
  await sourcePath.scrollIntoViewIfNeeded();
  const [corner, edge] = await sourcePath.evaluate((path) => {
    const coordinates = path.getAttribute("d").split(/\s+/);
    const a = coordinates.slice(7,9).map(Number);
    const b = coordinates.slice(10,12).map(Number);
    const matrix = path.getScreenCTM();
    return [a, a.map((value,i) => (value+b[i])/2)].map(([x,y]) => {
      const point = new DOMPoint(x,y).matrixTransform(matrix);
      return [point.x,point.y];
    });
  });
  await page.mouse.click(...corner);
  await wizard(page).getByText(/Vértice no plano local/).waitFor();
  await page.mouse.click(...edge);
  await wizard(page).getByText(/Segmento no plano local/).waitFor();
  assert.equal((await wizard(page).locator("path.aks-dxf-highlight").getAttribute("d")).split("M").length,2);
  await button(wizard(page),"Seção validada").click();
  await wizard(page).locator("[data-aks-section-preview]").waitFor();
  await wizard(page).getByText("Vazios internos",{exact:true}).waitFor();
  assert.match(await wizard(page).innerText(),/2\.900 mm²/);
  await screenshot(page,"01-dxf-hollow-preview");
  await scan(page,"validatedPT");
  await wizard(page).getByLabel("Nome",{exact:true}).fill("Tubo DXF");
  await wizard(page).getByRole("button",{name:/Salvar e atribuir/}).click();
  await library(page).getByRole("heading",{name:"Tubo DXF",exact:true}).waitFor();
  await button(library(page),"90°").click();
  await button(library(page),"Aplicar rotação").click();
  await button(library(page),"Salvar na biblioteca pessoal").click();
  const savedCopy = page.waitForEvent("download");
  await button(library(page),"Exportar seção").click();
  const standalone = JSON.parse(await readFile(await (await savedCopy).path(),"utf8"));
  assert.equal(standalone.models[0].sections[0].customImport.confirmedUnit,"mm");
  assert.equal(standalone.models[0].members.length,0);
  await button(library(page),"Fechar").click();
  await inspector(page).getByText("Tubo DXF",{exact:true}).waitFor();
  const canvas = page.locator("canvas");
  await canvas.evaluate((item) => { item.dataset.sameDxfCanvas="yes"; });
  const pose = await canvas.getAttribute("data-dxf-pose");
  const before = JSON.parse(await canvas.getAttribute("data-dxf-render")).triangles;
  await button(page,"Modelo físico").click();
  await page.waitForFunction((before) => JSON.parse(document.querySelector("canvas").dataset.dxfRender).triangles !== before,before);
  assert.ok(JSON.parse(await canvas.getAttribute("data-dxf-render")).triangles >= 64);
  assert.equal(await canvas.getAttribute("data-same-dxf-canvas"),"yes");
  assert.equal(await canvas.getAttribute("data-dxf-pose"),pose);
  const [pickX,pickY] = JSON.parse(await canvas.getAttribute("data-dxf-pick"));
  await page.mouse.click(pickX,pickY);
  await inspector(page).getByRole("heading",{name:"M1",exact:true}).waitFor();
  await screenshot(page,"02-dxf-physical-model");
  await button(page,"Nós e barras").click();
  const saved = await native(page);
  const tube = saved.models[0].sections.find(({label}) => label === "Tubo DXF");
  assert.equal(saved.models[0].members.filter(({sectionId}) => sectionId === tube.id).length,2);
  assert.ok(saved.models[0].members.filter(({sectionId}) => sectionId === tube.id).every(({sectionRotationRad}) => sectionRotationRad === Math.PI/2));
  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name:"native.aks.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(saved)),
  });
  await button(tree(page),"Biblioteca de seções").click();
  await library(page).getByRole("button",{name:/^Tubo DXF/}).click();
  await button(library(page),"Substituir geometria por DXF").click();
  await file(page,"asymmetric.dxf");
  await button(wizard(page),"Confirmar unidade").click();
  await button(wizard(page),"Atualizar definição").click();
  await library(page).getByRole("heading",{name:"Tubo DXF",exact:true}).waitFor();
  await button(library(page),"Fechar").click();
  const updated = (await native(page)).models[0].sections[0];
  assert.equal(updated.id,tube.id);
  assert.equal(updated.geometry.holes.length,0);
  await page.locator('[data-aks-action="undo"]').click();
  assert.equal((await native(page)).models[0].sections[0].geometry.holes.length,1);
  await page.locator('[data-aks-action="redo"]').click();
  assert.equal((await native(page)).models[0].sections[0].geometry.holes.length,0);
  report.runs.push("DXF hollow profile, units, vertex and edge picking in the source preview, assignment to two members, rotation, physical WebGL picking and retained camera/canvas, export, re-open, shared replacement, undo and redo.");

  await importDialog(page);
  await file(page,"repair-gap.dxf");
  await button(wizard(page),"Confirmar unidade").click();
  await wizard(page).getByText(/Há contornos abertos/).waitFor();
  assert.equal(await button(wizard(page),"Salvar seção").count(),0);
  await screenshot(page,"03-dxf-open-gap");
  await button(wizard(page),"Pré-visualizar reparo").click();
  const confirmRepair = wizard(page).getByRole("checkbox",{name:"Confirmo os deslocamentos de reparo",exact:true});
  await confirmRepair.waitFor();
  assert.ok(await button(wizard(page),"Salvar seção").isDisabled());
  await confirmRepair.check();
  await scan(page,"repairPT");
  await screenshot(page,"04-dxf-explicit-repair");
  await button(wizard(page),"Salvar seção").click();
  await button(library(page),"Fechar").click();
  const repaired = (await native(page)).models[0].sections.find(({label}) => label === "repair-gap");
  assert.equal(repaired.customImport.repairs[0].distanceM,.0003);
  assert.deepEqual(repaired.customImport.repairs[0].midpoint,[0,.00015]);
  await importDialog(page);
  await file(page,"cancelled.dxf",demos["rectangle.dxf"]);
  await button(wizard(page),"Cancelar importação").click();
  await button(library(page),"Fechar").click();
  assert.equal((await native(page)).models[0].sections.length,2);
  report.runs.push("Open contour, visible measured gap, opt-in midpoint repair, review confirmation and cancel without mutation.");

  await launchExample(page,"beam");
  await button(tree(page),"Biblioteca de seções").click();
  await library(page).locator('select[name="section-shelf"]').selectOption("personal");
  await library(page).getByRole("button",{name:/^Tubo DXF/}).click();
  await button(library(page),"Adicionar ao projeto").click();
  await button(library(page),"Fechar").click();
  const personal = (await native(page)).models[0].sections[0];
  assert.notEqual(personal.id,tube.id);
  assert.deepEqual(personal.geometry,tube.geometry);
  report.runs.push("A personal custom section survives reload and is incorporated as an independent definition in a second project.");

  const fr = await pageFor({locale:"fr",colorScheme:"dark",isMobile:true,hasTouch:true,viewport:{width:768,height:1024}});
  await launchExample(fr,"beam");
  await button(fr,"Bibliothèque de sections").first().click();
  await button(library(fr),"Importer un DXF").click();
  const fileChooser = fr.waitForEvent("filechooser");
  await button(wizard(fr),"Choisir un DXF").click();
  await (await fileChooser).setFiles({name:"circular-tube.dxf",mimeType:"application/dxf",buffer:Buffer.from(demos["circular-tube.dxf"])});
  await wizard(fr).getByText("circular-tube.dxf",{exact:true}).waitFor();
  await button(wizard(fr),"Confirmer l’unité").click();
  await button(wizard(fr),"Section validée").click();
  await wizard(fr).locator("[data-aks-section-preview]").waitFor();
  await scan(fr,"tabletFR");
  await screenshot(fr,"05-dxf-tablet-fr");
  assert.equal(await fr.evaluate(() => document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  const en = await pageFor({locale:"en-US",colorScheme:"dark",isMobile:true,hasTouch:true,viewport:{width:375,height:812}});
  await launchExample(en,"beam");
  await button(en,"Section library").first().click();
  await button(library(en),"Import DXF").click();
  const mixed = drawing([polyline(rectangle(200,400)),record("SPLINE"),line([1,1],[2,2],"GUIDES")],null);
  await file(en,"mixed.dxf",mixed);
  const selectUnit = wizard(en).locator('select[name="section-dxf-unit"]');
  await selectUnit.selectOption("mm");
  await button(wizard(en),"Confirm unit").click();
  await wizard(en).getByText(/Exclude unsupported entities/).waitFor();
  await wizard(en).getByText("Entities",{exact:true}).click();
  const row = wizard(en).locator(".aks-dxf-entity-list li").filter({hasText:"SPLINE"});
  await row.getByRole("checkbox",{name:"Exclude entity"}).check();
  await wizard(en).getByRole("checkbox",{name:/GUIDES/}).uncheck();
  await button(wizard(en),"Validated section").click();
  await scan(en,"mobileEN");
  assert.equal(await en.evaluate(() => document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  report.runs.push("Dark FR tablet and EN phone, manual unit selection, explicit entity and layer exclusions and no horizontal overflow.");
  assert.deepEqual(report.errors,[]);
  assert.equal(Object.values(report.axe).flat().length,0,JSON.stringify(report.axe,null,2));
  console.log(`AKS DXF sections passed (${staticExport ? "static" : "Next.js"}).`);
} finally {
  await writeFile(path.join(evidence,staticExport ? "static-browser.json" : "browser.json"),JSON.stringify(report,null,2)+"\n");
  await browser?.close();
  server.kill();
}
