import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { app, evidence, openViewer, runBrowser } from "./dual-view-browser.mjs";

const rendering = process.argv.includes("--rendering");
const section = (page) => page.locator(".aks-view-switch");
const exact = (scope, name) => scope.getByRole("button", { name, exact: true });
const frame = (page) => page.evaluate(() => window.aksFrame.at(-1));
const shot = (page, name) => process.env.AKS_CAPTURE === "0" ? null
  : page.screenshot({ path: path.join(evidence, `${name}.png`), animations: "disabled", scale: "css" });
const desktop = { locale: "pt-BR", viewport: { width: 1440, height: 900 }, colorScheme: "light" };

async function save(page) {
  const download = page.waitForEvent("download");
  await exact(page, "Salvar projeto AKS").click();
  return JSON.parse(await readFile(await (await download).path(), "utf8"));
}

async function axe(page, report, name) {
  const result = await new AxeBuilder({ page }).include(".aks-view-strip").include(".aks-pane-chrome").include(".aks-dual-popover").include(".aks-dual-sheet")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  report.axe ??= {};
  report.axe[name] = result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
  assert.deepEqual(report.axe[name], []);
}

async function orbit(page, slot, pan = false) {
  const previous = await frame(page);
  const { region } = previous.panes.find((pane) => pane.region.slot === slot);
  const box = await page.locator(".gg-viewport canvas").boundingBox();
  const x = box.x + region.x + region.width * .40, y = box.y + region.y + region.height * .45;
  await page.mouse.move(x, y);
  await page.mouse.down({ button: pan ? "right" : "left" });
  await page.mouse.move(x + 58, y + 24, { steps: 8 });
  await page.mouse.up({ button: pan ? "right" : "left" });
  await page.waitForFunction(({ slot, previous }) => {
    const current = window.aksFrame.at(-1);
    const old = previous.panes.find((pane) => pane.region.slot === slot);
    const next = current.panes.find((pane) => pane.region.slot === slot);
    return JSON.stringify(old.pose.position) !== JSON.stringify(next.pose.position);
  }, { slot, previous });
  return [previous, await frame(page)];
}

await runBrowser(rendering ? "rendering-browser" : "dual-view-browser", rendering ? 3477 : 3476, async ({ browser, base, report }) => {
  const page = await openViewer(browser, base, report, desktop);
  const canvas = page.locator(".gg-viewport canvas");
  const canvasHandle = await canvas.elementHandle();
  const presets = section(page).getByRole("button");
  await presets.nth(0).click();
  await presets.nth(1).click();
  const before = await save(page);
  await exact(section(page), "Sobreposição").click();
  await page.waitForFunction(() => window.aksFrame.at(-1).render.draws > 2);
  await shot(page, "desktop-overlay-pt-light");
  await exact(section(page), "Vista dividida").click();
  await page.waitForFunction(() => window.aksFrame.at(-1).panes?.length === 2);
  assert.equal(await canvas.count(), 1);
  assert.equal(await canvas.evaluate((node, original) => node === original, canvasHandle), true);

  if (rendering) {
    const select = page.locator(".aks-load-controls select");
    const values = await select.locator('option[value^="case:"]').evaluateAll((options) => options.map((option) => option.value));
    assert.ok(values.length >= 2);
    for (let i = 0; i < 8; i++) await select.selectOption(values[i % 2]);
    const viewport = page.locator("[data-aks-cache-hits]");
    assert.ok(Number(await viewport.getAttribute("data-aks-cache-hits")) >= 3);
    const prism = await viewport.getAttribute("data-aks-prisms");
    const initial = await frame(page);
    for (let i = 0; i < 4; i++) {
      await exact(section(page), "Sobreposição").click();
      await exact(section(page), "Vista dividida").click();
    }
    assert.equal(await viewport.getAttribute("data-aks-prisms"), prism);
    const cycled = await frame(page);
    assert.ok(cycled.render.geometries <= initial.render.geometries + 4);
    await page.getByLabel("Representação · Painel 2", { exact: true }).selectOption("overlay");
    await exact(page, "Camadas").click();
    await page.locator(".aks-dual-popover select").first().selectOption("by-section");
    await page.keyboard.press("Escape");
    const context = await canvas.evaluate((node) => {
      const gl = node.getContext("webgl2");
      const extension = gl?.getExtension("WEBGL_lose_context");
      if (!extension) return false;
      node.addEventListener("webglcontextlost", () => setTimeout(() => extension.restoreContext(), 150), { once: true });
      node.addEventListener("webglcontextrestored", () => { node.dataset.contextRestored = "true"; }, { once: true });
      extension.loseContext();
      return true;
    });
    assert.equal(context, true);
    await page.waitForFunction(() => document.querySelector(".gg-viewport canvas")?.dataset.contextRestored === "true");
    await orbit(page, 1, true);
    report.runs.push({ scenario: "case cache, repeated layout cycles and native WebGL context restoration", before: initial.render, after: (await frame(page)).render });
    await shot(page, "webgl-restored-split");
    const references = [];
    for (const [fixture, name] of [["offset-structure", "Clear span and eccentric offset"],
      ["reflected-asymmetric", "Reflected asymmetric section"], ["offset-structure", "Clear span and eccentric offset"]]) {
      await page.locator('input[type="file"][accept^=".json"]').setInputFiles(path.join(app, "examples/dual-view", `${fixture}.aks.json`));
      await page.getByText(name, { exact: true }).first().waitFor();
      await exact(section(page), "Sobreposição").click();
      await page.waitForFunction(() => window.aksFrame.at(-1).panes?.length === 1);
      await page.waitForFunction(() => window.aksFrame.at(-1).render.draws >= 5);
      references.push((await frame(page)).render);
    }
    assert.ok(references[2].geometries <= references[0].geometries + 3);
    report.runs.push({ scenario: "native model switch and reopen", frames: references });
  } else {
    const divider = page.locator(".aks-pane-divider");
    await divider.press("ArrowRight");
    assert.equal(await divider.getAttribute("aria-valuenow"), "55");
    const handle = await divider.boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height * .25);
    await page.mouse.down();
    await page.mouse.move(handle.x + 60, handle.y + handle.height * .25, { steps: 8 });
    await page.mouse.up();
    assert.ok(Number(await divider.getAttribute("aria-valuenow")) > 55);
    const [, linked] = await orbit(page, 1);
    assert.deepEqual(linked.panes[0].pose.target, linked.panes[1].pose.target);
    const other = (await orbit(page, 0))[1].panes[1].pose;
    assert.notDeepEqual(other.position, linked.panes[1].pose.position);
    await exact(page, "Vincular câmeras").click();
    const [beforeOrbit, afterOrbit] = await orbit(page, 0);
    assert.deepEqual(afterOrbit.panes[1].pose, beforeOrbit.panes[1].pose);
    await exact(page, "Maximizar painel").last().click();
    await page.waitForFunction(() => window.aksFrame.at(-1).panes.length === 1 && window.aksFrame.at(-1).slot === 1);
    await exact(page, "Restaurar painéis").click();
    await page.waitForFunction(() => window.aksFrame.at(-1).panes.length === 2);
    await shot(page, "desktop-split-pt-light");
    await exact(page, "Camadas").click();
    const popover = page.locator(".aks-dual-popover");
    await popover.getByLabel("Rótulos", { exact: true }).selectOption("none");
    assert.ok(Number(await page.locator("[data-aks-load-segments]").getAttribute("data-aks-load-segments")) > 0);
    await popover.getByLabel("Corte", { exact: true }).selectOption("independent");
    await popover.getByLabel("Ativar plano", { exact: true }).check();
    await popover.getByLabel("Normal CAD Z").fill("1");
    await axe(page, report, "desktop-pt-light");
    await page.keyboard.press("Escape");
    await exact(page, "Discrepâncias").click();
    await page.locator(".aks-discrepancies li").first().waitFor();
    await exact(page.locator(".aks-discrepancies li").first(), "Selecionar").click();
    await shot(page, "desktop-discrepancies");
    await page.keyboard.press("Escape");
    assert.deepEqual((await save(page)).models, before.models);
    const input = page.locator("#aks-cmd-input");
    await input.fill("Node");
    await input.press("Enter");
    await input.fill("12; 0; 3");
    await input.press("Enter");
    assert.equal((await save(page)).models[0].nodes.length, before.models[0].nodes.length + 1);
    report.runs.push("desktop PT: split scissor, resize, camera link, maximization, independent clipping, label LOD, discrepancy selection, native persistence, analytical authoring");
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("aks:v035:dual-view-prefs:v1:")
      && JSON.parse(localStorage.getItem(key)).cameraSync === "independent"));
    await page.reload();
    await page.locator(".aks-pane-divider").waitFor();
    assert.ok(Number(await page.locator(".aks-pane-divider").getAttribute("aria-valuenow")) > 55);
    assert.equal(await exact(page, "Vincular câmeras").getAttribute("aria-pressed"), "false");
    assert.equal((await save(page)).models[0].nodes.length, before.models[0].nodes.length);
    report.runs.push("project-scoped view preferences survive reload while uncommitted file edits remain session-local");
    const fixture = path.join(app, "examples/dual-view/material-axis-mismatch.ifc");
    await page.locator('input[type="file"][accept^=".ifc"]').setInputFiles(fixture);
    await page.getByText("material-axis-mismatch.ifc", { exact: true }).first().waitFor();
    await page.waitForFunction(() => document.querySelector(".aks-view-switch button[aria-pressed=true]")?.textContent.includes("físico"));
    await exact(section(page), "Vista dividida").click();
    await exact(page, "Discrepâncias").click();
    await page.locator(".aks-dual-popover select").selectOption("proven-divergence");
    const material = page.locator(".aks-discrepancies li").filter({ hasText: "Comparação de materiais" });
    await material.first().waitFor();
    await exact(material.first(), "Enquadrar").click();
    await shot(page, "desktop-ifc-material-mismatch");
    report.runs.push("IFC import with explicit material discrepancy and linked Fit");
    for (const [locale, colorScheme, viewport, preset, layers] of [
      ["en", "dark", { width: 768, height: 1024 }, "Split View", "Layers"],
      ["fr", "light", { width: 375, height: 812 }, "Superposition", "Calques"],
    ]) {
      const small = await openViewer(browser, base, report, { locale, colorScheme, viewport, hasTouch: true, deviceScaleFactor: 2 });
      await exact(section(small), preset).tap();
      await exact(small, layers).tap();
      assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await axe(small, report, locale);
      await shot(small, `touch-${locale}-${colorScheme}`);
      if (locale === "fr") {
        await small.getByRole("tab", { name: "Écarts", exact: true }).tap();
        await small.locator(".aks-dual-sheet .aks-discrepancies li").first().waitFor();
        await small.keyboard.press("Escape");
        await small.locator(".aks-dual-sheet").waitFor({ state: "hidden" });
      }
      await small.context().close();
      report.runs.push(`${locale}: touch emulation, ${viewport.width}×${viewport.height}, ${colorScheme}`);
    }
  }
  await page.context().close();
  assert.deepEqual(report.errors, []);
});
