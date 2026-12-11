import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { evidence, openViewer, runBrowser } from "./dual-view-browser.mjs";

const group = (page, name) => page.locator(name === "explorer" ? '[data-aks-panel="project-explorer"]' : '[data-aks-panel="project-inspector"]');
const click = (scope, name) => scope.getByRole("button", { name, exact: true }).click();

await runBrowser("surface-browser", 3487, async ({ browser, base, report }) => {
  const page = await openViewer(browser, base, report, { locale: "pt-BR", viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const explorer = group(page, "explorer");
  const inspector = group(page, "inspector");
  await explorer.locator("summary").filter({ hasText: /^Seções de superfície$/ }).click();
  const section = explorer.locator("details.aks-surface-controls");
  await section.getByLabel("Nome", { exact: true }).fill("H120");
  await section.getByLabel("Espessura (m)", { exact: true }).fill("0,12");
  await click(section, "Nova seção");
  await click(explorer, "Criar superfície");
  const draft = explorer.locator(".aks-surface-form").filter({ has: page.locator("textarea") });
  await draft.getByLabel("Nome", { exact: true }).fill("Laje de teste");
  await draft.getByLabel(/Vértices locais/).fill("0; 0\n6; 4");
  await draft.locator('select[name="surfaceSection"]').selectOption({ label: "H120" });
  await draft.getByRole("img", { name: "Prévia do contorno e das aberturas" }).waitFor();
  await click(draft, "Aplicar");
  await inspector.getByRole("heading", { name: "Laje de teste" }).waitFor();
  assert.match(await inspector.innerText(), /24 m² \/ 24 m²/);
  await inspector.locator("summary").filter({ hasText: /^Aberturas \(0\)$/ }).click();
  const openings = inspector.locator("details").filter({ has: page.getByRole("button", { name: "Adicionar abertura passante" }) });
  await openings.getByLabel(/Vértices locais/).fill("1; 1\n2; 3");
  await click(openings, "Adicionar abertura passante");
  assert.match(await inspector.innerText(), /24 m² \/ 22 m²/);
  await explorer.getByRole("combobox", { name: "Categoria" }).selectOption("surfaces");
  await click(explorer, "Laje de teste");
  await page.keyboard.press("Control+z");
  await click(explorer, "Laje de teste");
  assert.match(await inspector.innerText(), /24 m² \/ 24 m²/);
  await page.keyboard.press("Control+y");
  await click(explorer, "Laje de teste");
  assert.match(await inspector.innerText(), /24 m² \/ 22 m²/);
  await click(inspector, "Enquadrar superfície");
  for (const i of [0, 1, 2, 3]) {
    const mode = page.locator(".aks-view-switch").getByRole("button").nth(i);
    await mode.click();
    await page.locator(".gg-viewport canvas").waitFor();
  }
  const axe = await new AxeBuilder({ page }).include('[data-aks-panel="project-inspector"]').withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  assert.deepEqual(axe.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })), []);
  if (process.env.AKS_CAPTURE === "1") await page.screenshot({ path: path.join(evidence, "surface-desktop-split.png"), animations: "disabled" });
  const downloadEvent = page.waitForEvent("download");
  await click(page, "Salvar projeto AKS");
  const file = await (await downloadEvent).path();
  const saved = JSON.parse(await readFile(file, "utf8"));
  assert.equal(saved.models[0].surfaces[0].openings.length, 1);
  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "surface.aks.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)),
  });
  await explorer.getByRole("combobox", { name: "Categoria" }).selectOption("surfaces");
  await click(explorer, "Laje de teste");
  assert.match(await inspector.innerText(), /24 m² \/ 22 m²/);
  report.runs.push({ desktop: "PT-BR light", authoring: true, opening: true, undoRedo: true, visibilityModes: 4, roundTrip: true, axeViolations: 0 });
  await page.context().close();
  for (const [locale, width, height] of [["fr-FR", 1024, 768], ["en-US", 390, 844]]) {
    const compact = await openViewer(browser, base, report, { locale, viewport: { width, height }, colorScheme: "dark", hasTouch: true });
    await compact.locator(".aks-dual-toolbar").waitFor();
    await compact.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
      name: "surface.aks.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)),
    });
    const leftToggle = compact.locator('button[aria-keyshortcuts="["]');
    const rightToggle = compact.locator('button[aria-keyshortcuts="]"]');
    const compactExplorer = group(compact, "explorer");
    const compactInspector = group(compact, "inspector");
    if (!(await compactExplorer.isVisible())) await leftToggle.tap();
    await compactExplorer.getByRole("combobox", { name: locale === "fr-FR" ? /Catégorie/ : /Category/ }).selectOption("surfaces");
    await compactExplorer.getByRole("button", { name: "Laje de teste", exact: true }).tap();
    if (!(await compactInspector.isVisible())) {
      const tabs = compact.locator(".gg-bottom-sheet__bar").getByRole("tab");
      if (await tabs.last().isVisible()) await tabs.last().tap();
      else {
        if (await leftToggle.getAttribute("aria-pressed") === "true") await leftToggle.tap();
        await rightToggle.tap();
      }
    }
    await compactInspector.getByRole("heading", { name: "Laje de teste" }).waitFor();
    assert.match(await compactInspector.innerText(), /24\s*m²\s*\/\s*22\s*m²/);
    assert.equal(await compact.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    report.runs.push({ locale, width, height, horizontalOverflow: 0, emulatedTouch: true, roundTripInspection: true });
    await compact.context().close();
  }
  assert.deepEqual(report.errors, []);
});
