import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const appDir = fileURLToPath(new URL("..", import.meta.url));
const evidenceDir = path.resolve(appDir, process.env.AKS_TEST_EVIDENCE ?? "../docs/v033/evidence");
const staticExport = process.env.AKS_TEST_STATIC === "1";
const port = Number(process.env.AKS_PORT ?? 3433);
const baseUrl = `http://127.0.0.1:${port}`;
const launch = staticExport
  ? ["scripts/serve-static-v012.mjs"]
  : ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"];

await mkdir(evidenceDir, { recursive: true });
const server = spawn(process.execPath, launch, {
  cwd: appDir,
  stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) },
});

const report = { staticExport, runs: [], axe: {}, errors: [] };
let browser;

async function waitForServer(url, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if ((await fetch(url)).ok) return;
    } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timed out waiting for server at " + url);
}

async function createPage(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("pageerror", (err) => report.errors.push("PAGEERROR: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") report.errors.push("CONSOLE: " + msg.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 400) report.errors.push(`HTTP ${res.status()} ${res.url()}`);
  });
  return { context, page };
}

async function scanAxe(page, name) {
  const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  report.axe[name] = res.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
}

async function capture(page, name) {
  if (process.env.AKS_CAPTURE !== "0" && !staticExport) {
    await page.screenshot({ path: path.join(evidenceDir, name + ".png"), animations: "disabled" });
  }
}

try {
  await waitForServer(baseUrl);
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader"],
  });

  // 1. Direct URL entry via /#roadmap — PT-BR light desktop (1440x900)
  const pt = await createPage({ locale: "pt-BR", colorScheme: "light", viewport: { width: 1440, height: 900 } });
  await pt.page.goto(`${baseUrl}/#roadmap`, { waitUntil: "networkidle" });
  const dialog = pt.page.locator("dialog.aks-roadmap-dialog[open]");
  await dialog.waitFor({ timeout: 10_000 });
  assert.equal(await dialog.locator("details[data-milestone]").count(), 39);
  await dialog.getByText("V0.3.5", { exact: true }).first().waitFor();
  await dialog.getByText("V0.4.0", { exact: true }).first().waitFor();
  await dialog.locator('[data-milestone="v0.4.0"] [data-status="implemented"]').first().waitFor();
  await dialog.locator('[data-milestone="v0.4.1"] [data-status="implemented"]').first().waitFor();
  await dialog.locator('[data-milestone="v0.4.2"] [data-status="implemented"]').first().waitFor();
  await dialog.locator('[data-milestone="v0.4.3"] [data-status="implemented"]').first().waitFor();
  await scanAxe(pt.page, "roadmapDesktopLightPT");
  await capture(pt.page, "01-roadmap-desktop-light-pt");

  // 2. Filter Multidisciplinary Coordination & expand V0.7.1 MEP card
  await dialog.getByRole("button", { name: /Multidisciplinary Coordination/ }).click();
  assert.equal(await dialog.locator("details[data-milestone]").count(), 4);
  const mepCard = dialog.locator('details[data-milestone="v0.7.1"]');
  await mepCard.locator("summary").click();
  await mepCard.getByText(/Hard Clash, Soft Clash e Clearance Analysis/).waitFor();
  await capture(pt.page, "02-roadmap-mep-expanded");

  // 3. Close via Escape key and confirm hash cleared
  await pt.page.keyboard.press("Escape");
  await pt.page.locator("dialog.aks-roadmap-dialog[open]").waitFor({ state: "detached", timeout: 5_000 });
  await pt.page.waitForFunction(() => window.location.hash === "", null, { timeout: 3_000 });

  // 4. Re-open via existing navbar Roadmap link and close via button
  await pt.page.locator('header nav a[href="#roadmap"]').click();
  await dialog.waitFor({ timeout: 5_000 });
  assert.equal(await pt.page.evaluate(() => window.location.hash), "#roadmap");
  await dialog.locator(".aks-roadmap-close").click();
  await pt.page.locator("dialog.aks-roadmap-dialog[open]").waitFor({ state: "detached", timeout: 5_000 });
  await scanAxe(pt.page, "homeDesktopLightPT");
  await pt.context.close();
  report.runs.push("Desktop PT-BR light: direct /#roadmap, 39 milestones, MEP phase filter & expansion, Escape close, navbar reopen, button close, 0 Axe violations.");

  // 5. Dark tablet FR (768x1024)
  const fr = await createPage({
    locale: "fr",
    colorScheme: "dark",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  await fr.page.goto(`${baseUrl}/#roadmap`, { waitUntil: "networkidle" });
  const frDialog = fr.page.locator("dialog.aks-roadmap-dialog[open]");
  await frDialog.waitFor({ timeout: 10_000 });
  await frDialog.getByText("Feuille de route technique AKS").waitFor();
  const frOverflow = await fr.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(frOverflow, 0, "FR tablet horizontal overflow");
  await scanAxe(fr.page, "roadmapTabletDarkFR");
  await capture(fr.page, "03-roadmap-tablet-dark-fr");
  await fr.context.close();
  report.runs.push("Tablet FR dark (768x1024): direct /#roadmap, full FR translation, 0px overflow, 0 Axe violations.");

  // 6. Dark mobile phone EN (375x812)
  const en = await createPage({
    locale: "en-US",
    colorScheme: "dark",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 375, height: 812 },
  });
  await en.page.goto(`${baseUrl}/#roadmap`, { waitUntil: "networkidle" });
  const enDialog = en.page.locator("dialog.aks-roadmap-dialog[open]");
  await enDialog.waitFor({ timeout: 10_000 });
  await enDialog.getByText("AKS Technical Roadmap").waitFor();
  const enOverflow = await en.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(enOverflow, 0, "EN mobile horizontal overflow");
  await scanAxe(en.page, "roadmapMobileDarkEN");
  await capture(en.page, "04-roadmap-mobile-dark-en");
  await en.context.close();
  report.runs.push("Mobile EN dark (375x812): direct /#roadmap, full EN translation, 0px overflow, 0 Axe violations.");

  assert.deepEqual(report.errors, []);
  assert.equal(Object.values(report.axe).flat().length, 0, JSON.stringify(report.axe, null, 2));
  console.log(`AKS Roadmap UI verification passed (${staticExport ? "static" : "Next.js"}).`);
} finally {
  await writeFile(
    path.join(evidenceDir, staticExport ? "roadmap-static-browser.json" : "roadmap-browser.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  await browser?.close();
  server.kill();
}
