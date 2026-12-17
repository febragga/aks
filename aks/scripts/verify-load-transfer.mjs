import assert from "node:assert/strict";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { evidence, openViewer, runBrowser } from "./dual-view-browser.mjs";

const panel = (page, name) => page.locator(`[data-aks-panel="${name}"]`);

function buildBrowserFixtureProject() {
  const prov = { origin: "user", method: "fixture", references: [] };
  const mk = (id, label = id) => ({ id, label, provenance: prov });
  return {
    schemaVersion: 1,
    id: "ltr-browser-fixture",
    revisionId: "ltr-browser-rev-1",
    name: "Load Transfer Fixture",
    units: "SI",
    displayLength: "m",
    coordinateSystem: "right-handed-z-up",
    toleranceM: 1e-6,
    sources: [],
    models: [{
      ...mk("m1", "Laje 6x4"),
      nodes: [
        { ...mk("n1", "N1"), position: [0, 0, 0] },
        { ...mk("n2", "N2"), position: [6, 0, 0] },
        { ...mk("n3", "N3"), position: [6, 4, 0] },
        { ...mk("n4", "N4"), position: [0, 4, 0] },
      ],
      members: [
        { ...mk("b1", "V1-Sul"), type: "beam", startNodeId: "n1", endNodeId: "n2", materialId: "mat-c30" },
        { ...mk("b2", "V2-Leste"), type: "beam", startNodeId: "n2", endNodeId: "n3", materialId: "mat-c30" },
        { ...mk("b3", "V3-Norte"), type: "beam", startNodeId: "n3", endNodeId: "n4", materialId: "mat-c30" },
        { ...mk("b4", "V4-Oeste"), type: "beam", startNodeId: "n4", endNodeId: "n1", materialId: "mat-c30" },
      ],
      surfaces: [{
        ...mk("s1", "Laje L1"),
        type: "planar",
        physicalKind: "slab",
        behavior: "plate",
        frame: { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], basis: "declared" },
        outer: [[0, 0], [6, 0], [6, 4], [0, 4]],
        reference: { kind: "middle" },
        openings: [],
        connections: [
          { ...mk("c1"), target: { kind: "member", id: "b1" }, domain: { kind: "line", start: [0, 0], end: [6, 0] }, continuity: "rigid", confirmation: "confirmed" },
          { ...mk("c2"), target: { kind: "member", id: "b2" }, domain: { kind: "line", start: [6, 0], end: [6, 4] }, continuity: "rigid", confirmation: "confirmed" },
          { ...mk("c3"), target: { kind: "member", id: "b3" }, domain: { kind: "line", start: [6, 4], end: [0, 4] }, continuity: "rigid", confirmation: "confirmed" },
          { ...mk("c4"), target: { kind: "member", id: "b4" }, domain: { kind: "line", start: [0, 4], end: [0, 0] }, continuity: "rigid", confirmation: "confirmed" },
        ],
        boundaries: [],
        sectionId: "sec-l15",
        confirmation: "confirmed",
      }],
      surfaceSections: [{
        ...mk("sec-l15", "Laje 15cm"),
        family: "homogeneous-constant",
        constitutiveModel: "linear-elastic-isotropic",
        thicknessM: 0.15,
        materialId: "mat-c30",
      }],
      materials: [{
        ...mk("mat-c30", "Concreto C30"),
        category: "concrete",
        constitutiveModel: "linear-isotropic",
        elastic: { ePa: 30e9, poisson: 0.2 },
        densityKgM3: 2500,
      }],
      sections: [],
      supports: [],
      connections: [],
      releases: [],
      rigidLinks: [],
      loads: [],
      loadCases: [
        { ...mk("lc-g", "G - Permanente"), category: "dead" },
        { ...mk("lc-q", "Q - Sobrecarga"), category: "live" },
      ],
      combinations: [],
      groups: [],
      physicalAssociations: [],
      retained: [],
      importDiagnostics: [],
      modifications: [],
    }],
  };
}

await runBrowser("load-transfer-browser", 3491, async ({ browser, base, report }) => {
  const fixtureJson = JSON.stringify(buildBrowserFixtureProject());
  const page = await openViewer(browser, base, report, {
    locale: "pt-BR",
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
  });

  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "ltr-fixture.aks.json",
    mimeType: "application/json",
    buffer: Buffer.from(fixtureJson),
  });

  const explorer = panel(page, "project-explorer");
  const inspector = panel(page, "project-inspector");
  await explorer.waitFor();

  // Open Load Transfer Popover and author a uniform surface load (-5 kN/m²)
  await page.getByRole("button", { name: /^Transferência/ }).click();
  const ltPanel = panel(page, "load-transfer");
  await ltPanel.waitFor();
  await ltPanel.getByRole("tab", { name: "Aplicar carga" }).click();
  await ltPanel.getByLabel("Estratégia de transferência").selectOption("two-way-tributary");
  await ltPanel.getByRole("button", { name: "Aplicar carga" }).click();

  // Verify transfer result & conservation inside popover
  await ltPanel.getByText("Conservação verificada").waitFor();
  const ltText = await ltPanel.innerText();
  assert.match(ltText, /120\.00 kN/);
  assert.match(ltText, /solverReady: false/);

  // Toggle layers tab and verify all 8 layer toggles exist
  await ltPanel.getByRole("tab", { name: "Camadas 3D" }).click();
  const layerChecks = await ltPanel.locator('input[type="checkbox"]').count();
  assert.equal(layerChecks, 9, "1 master toggle + 8 independent visualization layers");

  // Run Axe on the open Load Transfer popover
  const axePopover = await new AxeBuilder({ page })
    .include('[data-aks-panel="load-transfer"]')
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  assert.deepEqual(
    axePopover.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
    [],
  );

  // Switch back to inspect tab for screenshot if requested
  await ltPanel.getByRole("tab", { name: "Resultados" }).click();
  if (process.env.AKS_CAPTURE === "1") {
    await page.screenshot({ path: path.join(evidence, "load-transfer-desktop.png"), animations: "disabled" });
  }

  // Close popover with Escape
  await page.keyboard.press("Escape");

  // Inspect the Slab in Surface Inspector -> check SurfaceLoadTransferInspector
  await explorer.getByRole("combobox", { name: "Categoria" }).selectOption("surfaces");
  await explorer.getByRole("button", { name: "Laje L1", exact: true }).click();
  await inspector.getByRole("heading", { name: "Laje L1" }).waitFor();
  const surfInspText = await inspector.innerText();
  assert.match(surfInspText, /Transferência de cargas da superfície \(1\)/);
  assert.match(surfInspText, /120\.00 kN/);
  assert.match(surfInspText, /0\.00 kN/);

  // Click receiving member chip V1-Sul -> inspect MemberDerivedLoadsInspector (read-only derived loads)
  await inspector.locator(".aks-link-chip").filter({ hasText: "V1-Sul" }).first().click();
  await inspector.getByRole("heading", { name: "V1-Sul" }).waitFor();
  const memInspText = await inspector.innerText();
  assert.match(memInspText, /Cargas recebidas de superfícies \(derivadas\)/);
  assert.match(memInspText, /Somente leitura/);
  assert.match(memInspText, /Laje L1/);

  // Axe WCAG 2.2 AA check on Member Inspector with derived loads
  const axeInspector = await new AxeBuilder({ page })
    .include('[data-aks-panel="project-inspector"]')
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  assert.deepEqual(
    axeInspector.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
    [],
  );

  // Verify Undo removes derived loads and Redo restores them
  await page.keyboard.press("Control+z");
  await explorer.getByRole("combobox", { name: "Categoria" }).selectOption("surfaces");
  await explorer.getByRole("button", { name: "Laje L1", exact: true }).click();
  assert.match(await inspector.innerText(), /Transferência de cargas da superfície \(0\)/);
  await page.keyboard.press("Control+y");
  await explorer.getByRole("button", { name: "Laje L1", exact: true }).click();
  assert.match(await inspector.innerText(), /Transferência de cargas da superfície \(1\)/);

  report.runs.push({
    desktop: "PT-BR light",
    authoredSurfaceLoad: true,
    conservationVerified: true,
    layerToggles: 8,
    surfaceInspector: true,
    memberDerivedInspector: true,
    undoRedo: true,
    axeViolations: 0,
  });
  await page.context().close();

  // Responsive checks (FR tablet dark, EN mobile dark)
  for (const [locale, width, height] of [["fr-FR", 1024, 768], ["en-US", 390, 844]]) {
    const compact = await openViewer(browser, base, report, {
      locale,
      viewport: { width, height },
      colorScheme: "dark",
      hasTouch: true,
    });
    await compact.locator(".aks-dual-toolbar").waitFor();
    await compact.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
      name: "ltr-fixture.aks.json",
      mimeType: "application/json",
      buffer: Buffer.from(fixtureJson),
    });
    const triggerLabel = locale === "fr-FR" ? /^Transfert/ : /^Load Transfer/;
    await compact.getByRole("button", { name: triggerLabel }).tap();
    await panel(compact, "load-transfer").waitFor();
    assert.equal(
      await compact.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      0,
    );
    report.runs.push({ locale, width, height, horizontalOverflow: 0, emulatedTouch: true });
    await compact.context().close();
  }

  assert.deepEqual(report.errors, []);
});
