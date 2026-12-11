import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { evidence, openViewer, runBrowser } from "./dual-view-browser.mjs";

const shot = (page, name) =>
  process.env.AKS_CAPTURE === "0"
    ? null
    : page.screenshot({ path: path.join(evidence, `${name}.png`), animations: "disabled", scale: "css" });

async function auditAxe(page, report, name) {
  const result = await new AxeBuilder({ page })
    .include(".aks-validation-panel")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  report.axe ??= {};
  report.axe[name] = result.violations.map(({ id, nodes }) => ({
    id,
    targets: nodes.map(({ target }) => target),
  }));
  assert.deepEqual(report.axe[name], [], `Axe violations on ${name}: ${JSON.stringify(report.axe[name])}`);
}

function makeFixtureWithDuplicateMember() {
  return {
    schemaVersion: 1,
    id: "val-browser-proj",
    name: "Validation Browser Fixture",
    displayLength: "m",
    displayForce: "kN",
    displayTemperature: "C",
    sources: [],
    activeModelId: "val-browser-model",
    models: [
      {
        id: "val-browser-model",
        name: "Portal with duplicate member",
        units: { length: "m", angle: "rad", force: "N", stress: "Pa", density: "kg/m3", temperature: "K" },
        coordinateSystem: { upAxis: "Z", handedness: "right-handed", origin: [0, 0, 0] },
        nodes: [
          { id: "n1", label: "N1", position: [0, 0, 0], provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] } },
          { id: "n2", label: "N2", position: [0, 0, 3], provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] } },
          { id: "n3", label: "N3", position: [5, 0, 3], provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] } },
          { id: "n4", label: "N4", position: [5, 0, 0], provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] } },
        ],
        sections: [
          {
            id: "sec-1",
            name: "R300x500",
            profileType: "IfcRectangleProfileDef",
            dimensionsM: { XDim: 0.3, YDim: 0.5 },
            properties: {},
            definition: { kind: "parametric", shape: "rectangle", dimensionsM: { b: 0.3, h: 0.5 } },
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
        ],
        materials: [
          {
            id: "mat-1",
            name: "C30/37",
            category: "concrete",
            grade: "C30/37",
            constitutiveModel: "linear-elastic-isotropic",
            elastic: { ePa: 33e9, gPa: 13.75e9, nu: 0.2 },
            densityKgM3: 2500,
            thermalAlphaPerK: 1e-5,
            strength: { fckPa: 30e6 },
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
        ],
        members: [
          {
            id: "m1",
            label: "C1",
            role: "column",
            startNodeId: "n1",
            endNodeId: "n2",
            sectionId: "sec-1",
            materialId: "mat-1",
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
          {
            id: "m2",
            label: "B1",
            role: "beam",
            startNodeId: "n2",
            endNodeId: "n3",
            sectionId: "sec-1",
            materialId: "mat-1",
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
          {
            id: "m2-dup",
            label: "B1-DUP",
            role: "beam",
            startNodeId: "n2",
            endNodeId: "n3",
            sectionId: "sec-1",
            materialId: "mat-1",
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
          {
            id: "m3",
            label: "C2",
            role: "column",
            startNodeId: "n4",
            endNodeId: "n3",
            sectionId: "sec-1",
            materialId: "mat-1",
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
        ],
        surfaces: [],
        connections: [],
        supports: [
          {
            id: "sup-1",
            label: "S1",
            nodeId: "n1",
            preset: "fixed",
            conditions: {
              dx: { type: "fixed" }, dy: { type: "fixed" }, dz: { type: "fixed" },
              rx: { type: "fixed" }, ry: { type: "fixed" }, rz: { type: "fixed" },
            },
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
          {
            id: "sup-2",
            label: "S2",
            nodeId: "n4",
            preset: "pinned",
            conditions: {
              dx: { type: "fixed" }, dy: { type: "fixed" }, dz: { type: "fixed" },
              rx: { type: "free" }, ry: { type: "free" }, rz: { type: "free" },
            },
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
        ],
        releases: [],
        loadCases: [
          {
            id: "lc-dead",
            label: "G1",
            name: "Dead",
            category: "dead",
            selfWeight: { enabled: true, factor: 1, direction: [0, 0, -1], gravityMps2: 9.80665 },
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
        ],
        loads: [],
        loadCombinations: [
          {
            id: "comb-1",
            label: "ULS1",
            name: "ULS",
            type: "ULS",
            terms: [{ loadCaseId: "lc-dead", factor: 1.4 }],
            provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
          },
        ],
        physicalAssociations: [],
        retained: [],
        importDiagnostics: [],
      },
    ],
  };
}

await runBrowser("validation-browser", 3478, async ({ browser, base, report }) => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "aks-val-"));
  const fixturePath = path.join(tmpDir, "duplicate-member.aks.json");
  await writeFile(fixturePath, JSON.stringify(makeFixtureWithDuplicateMember(), null, 2));

  try {
    // 1. Desktop PT-BR Light: open combined example, open Validation panel, inspect readiness & Axe
    const ptPage = await openViewer(browser, base, report, {
      locale: "pt-BR",
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
    });
    const valTrigger = ptPage.getByRole("button", { name: /Validação estrutural/i });
    await valTrigger.click();
    const panel = ptPage.locator(".aks-validation-panel");
    await panel.waitFor({ state: "visible" });
    await ptPage.getByText(/Solver indisponível/i).first().waitFor({ state: "visible" });
    await auditAxe(ptPage, report, "desktop-pt-light");
    await shot(ptPage, "validation-desktop-pt-light");
    report.runs.push({ scenario: "desktop-pt-light-combined", status: "ok" });

    // 2. Desktop Dark + Transactional Fix Preview -> Apply -> Undo -> Redo
    const darkPage = await openViewer(browser, base, report, {
      locale: "pt-BR",
      viewport: { width: 1440, height: 900 },
      colorScheme: "dark",
    });
    await darkPage.locator('input[type="file"][accept^=".json"]').setInputFiles(fixturePath);
    await darkPage.getByText("Validation Browser Fixture", { exact: false }).first().waitFor({ timeout: 20_000 });
    await darkPage.getByRole("button", { name: /Validação estrutural/i }).click();
    await darkPage.locator(".aks-validation-panel").waitFor({ state: "visible" });

    // Locate GEO-005 duplicate member issue
    const geo005Row = darkPage.locator(".aks-validation-row", { hasText: "GEO-005" }).first();
    await geo005Row.waitFor({ state: "visible" });
    await geo005Row.click();

    // Verify Issue Inspector shows GEO-005 and safe fix preview
    const inspector = darkPage.locator(".aks-validation-inspector");
    await inspector.waitFor({ state: "visible" });
    await inspector.getByRole("button", { name: /Pré-visualizar correção/i }).click();
    const previewBox = darkPage.locator(".aks-validation-fix-preview");
    await previewBox.waitFor({ state: "visible" });
    await auditAxe(darkPage, report, "desktop-pt-dark-fix-preview");
    await shot(darkPage, "validation-desktop-pt-dark-fix-preview");

    // Apply safe fix -> GEO-005 count drops to 0
    await previewBox.getByRole("button", { name: /Aplicar correção/i }).click();
    await darkPage.waitForFunction(() => !document.querySelector(".aks-validation-row")?.textContent?.includes("GEO-005"));
    assert.equal(await darkPage.locator(".aks-validation-row", { hasText: "GEO-005" }).count(), 0);
    await shot(darkPage, "validation-desktop-pt-dark-after-fix");

    // Undo restores duplicate member and GEO-005 reappears upon revalidation
    await darkPage.keyboard.press("Escape");
    await darkPage.keyboard.press("Control+z");
    await darkPage.getByRole("button", { name: /Validação estrutural/i }).click();
    await darkPage.locator(".aks-validation-row", { hasText: "GEO-005" }).first().waitFor({ state: "visible" });
    report.runs.push({ scenario: "desktop-pt-dark-fix-and-undo", status: "ok" });

    // 3. Tablet FR
    const frPage = await openViewer(browser, base, report, {
      locale: "fr-FR",
      viewport: { width: 1024, height: 768 },
      colorScheme: "light",
    });
    await frPage.getByRole("button", { name: /Validation structurelle/i }).click();
    await frPage.locator(".aks-validation-panel").waitFor({ state: "visible" });
    await frPage.getByText(/Solveur indisponible/i).first().waitFor({ state: "visible" });
    await auditAxe(frPage, report, "tablet-fr-light");
    await shot(frPage, "validation-tablet-fr-light");
    report.runs.push({ scenario: "tablet-fr-light", status: "ok" });

    // 4. Mobile EN
    const enPage = await openViewer(browser, base, report, {
      locale: "en-US",
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
    await enPage.getByRole("button", { name: /Structural validation/i }).click();
    await enPage.locator(".aks-validation-panel").waitFor({ state: "visible" });
    await enPage.getByText(/Solver unavailable/i).first().waitFor({ state: "visible" });
    await auditAxe(enPage, report, "mobile-en-dark");
    await shot(enPage, "validation-mobile-en-dark");
    report.runs.push({ scenario: "mobile-en-dark", status: "ok" });

    assert.deepEqual(report.errors, [], `Console/page errors detected: ${JSON.stringify(report.errors)}`);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
