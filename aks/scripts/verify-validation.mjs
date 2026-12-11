import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { app, evidence, openViewer, runBrowser } from "./dual-view-browser.mjs";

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

async function makeFixtureWithDuplicateMember() {
  const base = JSON.parse(await readFile(path.join(app, "examples/dual-view/offset-structure.aks.json"), "utf8"));
  const model = base.models[0];
  const dup = { ...model.members[0], id: `${model.members[0].id}-dup`, label: "M-DUP" };
  return {
    ...base,
    name: "Validation Browser Fixture",
    models: [{ ...model, label: "Validation Browser Fixture", members: [...model.members, dup] }],
  };
}

await runBrowser("validation-browser", 3478, async ({ browser, base, report }) => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "aks-val-"));
  const fixturePath = path.join(tmpDir, "duplicate-member.aks.json");
  await writeFile(fixturePath, JSON.stringify(await makeFixtureWithDuplicateMember(), null, 2));

  try {
    // 1. Desktop PT-BR Light: open combined example, open Validation panel, inspect readiness & Axe
    const ptPage = await openViewer(browser, base, report, {
      locale: "pt-BR",
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
    });
    const valTrigger = ptPage.getByRole("button", { name: /^Validação/i });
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
    await darkPage.getByRole("button", { name: /^Validação/i }).click();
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
    await previewBox.getByRole("button", { name: /Confirmar e aplicar/i }).click();
    await darkPage.waitForFunction(() => !document.querySelector(".aks-validation-row")?.textContent?.includes("GEO-005"));
    assert.equal(await darkPage.locator(".aks-validation-row", { hasText: "GEO-005" }).count(), 0);
    await shot(darkPage, "validation-desktop-pt-dark-after-fix");

    // Undo restores duplicate member and GEO-005 reappears upon revalidation
    await darkPage.keyboard.press("Escape");
    await darkPage.keyboard.press("Control+z");
    await darkPage.getByRole("button", { name: /^Validação/i }).click();
    await darkPage.locator(".aks-validation-row", { hasText: "GEO-005" }).first().waitFor({ state: "visible" });
    report.runs.push({ scenario: "desktop-pt-dark-fix-and-undo", status: "ok" });

    // 3. Tablet FR
    const frPage = await openViewer(browser, base, report, {
      locale: "fr-FR",
      viewport: { width: 1024, height: 768 },
      colorScheme: "light",
    });
    await frPage.getByRole("button", { name: /^Validation/i }).click();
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
    await enPage.getByRole("button", { name: /^Validation/i }).click();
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
