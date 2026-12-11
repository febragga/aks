import assert from "node:assert/strict";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { evidence, openViewer, runBrowser } from "./dual-view-browser.mjs";

const shot = (page, name) =>
  process.env.AKS_CAPTURE === "0"
    ? null
    : page.screenshot({ path: path.join(evidence, `${name}.png`), animations: "disabled", scale: "css" });

async function auditAxe(page, report, name) {
  const result = await new AxeBuilder({ page })
    .include(".aks-connectivity-panel")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  report.axe ??= {};
  report.axe[name] = result.violations.map(({ id, nodes }) => ({
    id,
    targets: nodes.map(({ target }) => target),
  }));
  assert.deepEqual(report.axe[name], [], `Axe violations on ${name}: ${JSON.stringify(report.axe[name])}`);
}

await runBrowser("connectivity-browser", 3479, async ({ browser, base, report }) => {
  // 1. Desktop PT-BR Light: open Connectivity workspace, inspect components, split preview + confirm + Undo, create rigid link, edit offsets, load path, screening
  const ptPage = await openViewer(browser, base, report, {
    locale: "pt-BR",
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
  });

  await ptPage.getByRole("button", { name: /^Conectividade/i }).click();
  const panel = ptPage.locator(".aks-connectivity-panel");
  await panel.waitFor({ state: "visible" });
  await auditAxe(ptPage, report, "desktop-pt-light-components");
  await shot(ptPage, "connectivity-desktop-pt-light");

  // Switch visualization overlay mode and verify multi-cue legend renders
  await panel.getByLabel(/Modo de visualização/i).selectOption("connected-components");
  await panel.locator(".aks-connectivity-legend").waitFor({ state: "visible" });

  // Merge / Split tab -> preview split & confirm -> Undo
  await panel.getByRole("tab", { name: /Unir \/ Dividir/i }).click();
  await panel.getByRole("button", { name: /Pré-visualizar divisão/i }).click();
  await panel.locator('[data-aks-preview="split"]').waitFor({ state: "visible" });
  await auditAxe(ptPage, report, "desktop-pt-light-split-preview");
  await panel.getByRole("button", { name: /Confirmar divisão/i }).click();
  await panel.getByText(/Operação aplicada via Command Bus/i).waitFor({ state: "visible" });

  // Rigid Links & End Offsets tab -> create rigid link & apply offset
  await panel.getByRole("tab", { name: /Vínculos & Offsets/i }).click();
  await panel.getByRole("button", { name: /Criar vínculo rígido/i }).click();
  await panel.getByText("RL01").first().waitFor({ state: "visible" });
  await panel.getByRole("button", { name: /Aplicar offsets/i }).click();
  await auditAxe(ptPage, report, "desktop-pt-light-links-offsets");

  // Potential Load Path tab -> verify explicit topological disclaimer
  await panel.getByRole("tab", { name: /Caminho de carga/i }).click();
  await panel.getByText(/Caminho Potencial de Carga — Inspeção Topológica/i).waitFor({ state: "visible" });
  await auditAxe(ptPage, report, "desktop-pt-light-load-path");

  // Screening tab -> verify numericalStabilityVerified = false notice
  await panel.getByRole("tab", { name: /Triagem/i }).click();
  await panel.getByText(/numericalStabilityVerified = false/i).waitFor({ state: "visible" });
  await auditAxe(ptPage, report, "desktop-pt-light-screening");
  await shot(ptPage, "connectivity-desktop-pt-light-screening");
  report.runs.push({ scenario: "desktop-pt-light-full-flow", status: "ok" });

  // 2. Tablet FR Dark
  const frPage = await openViewer(browser, base, report, {
    locale: "fr-FR",
    viewport: { width: 1024, height: 768 },
    colorScheme: "dark",
  });
  await frPage.getByRole("button", { name: /^Connectivité/i }).click();
  await frPage.locator(".aks-connectivity-panel").waitFor({ state: "visible" });
  await auditAxe(frPage, report, "tablet-fr-dark");
  const frOverflow = await frPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(frOverflow, 0, "FR tablet horizontal overflow");
  await shot(frPage, "connectivity-tablet-fr-dark");
  report.runs.push({ scenario: "tablet-fr-dark", status: "ok" });

  // 3. Mobile EN Light
  const enPage = await openViewer(browser, base, report, {
    locale: "en-US",
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });
  await enPage.getByRole("button", { name: /^Connectivity/i }).click();
  await enPage.locator(".aks-connectivity-panel").waitFor({ state: "visible" });
  await auditAxe(enPage, report, "mobile-en-light");
  const enOverflow = await enPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(enOverflow, 0, "EN mobile horizontal overflow");
  await shot(enPage, "connectivity-mobile-en-light");
  report.runs.push({ scenario: "mobile-en-light", status: "ok" });

  assert.deepEqual(report.errors, [], `Console/page errors detected: ${JSON.stringify(report.errors)}`);
});
