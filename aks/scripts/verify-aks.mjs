import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = process.env.AKS_TEST_EVIDENCE
  ? path.resolve(appDir, process.env.AKS_TEST_EVIDENCE)
  : path.join(appDir, "test-results", "v01-regression");
await mkdir(outDir, { recursive: true });

const port = Number(process.env.AKS_PORT ?? 3417);
const baseUrl = `http://127.0.0.1:${port}`;
const staticExport = process.env.AKS_TEST_STATIC === "1";
const args = staticExport ? ["scripts/serve-static-v012.mjs"]
  : [path.join(appDir, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "127.0.0.1"];

const server = spawn(process.execPath, args, {
  cwd: appDir,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) },
});

async function waitForServer(url, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timed out waiting for AKS production server");
}

try {
  await waitForServer(baseUrl);
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    args: ["--use-gl=angle", "--use-angle=swiftshader"],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push("PAGEERROR: " + err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("CONSOLE: " + msg.text());
    });

    // 1. Landing page (Light + Dark + Axe)
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(outDir, "01-aks-home-light.png"), fullPage: true });
    const homeAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    console.log("Home light Axe violations:", homeAxe.violations.length);

    // 2. Viewer with synthetic IFC4 structural frame
    await page.goto(`${baseUrl}/viewer?sample=frame`, { waitUntil: "networkidle" });
    await page.waitForSelector("canvas", { timeout: 20_000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(outDir, "02-aks-viewer-physical.png") });

    // Switch to Structural Information Explorer
    const workspaceSelect = page.locator("select[aria-label]").first();
    await workspaceSelect.selectOption("structural");
    await page.waitForSelector('[data-aks-panel="structural"]', { timeout: 5000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(outDir, "03-aks-structural-explorer.png") });

    // Switch to Analytical Data Inventory
    await workspaceSelect.selectOption("analytical");
    await page.waitForSelector('[data-aks-panel="analytical"]', { timeout: 5000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(outDir, "04-aks-analytical-inventory.png") });

    // Switch to Geometry Diagnostics
    await workspaceSelect.selectOption("inspect");
    await page.waitForSelector('[data-aks-panel="diagnostics"]', { timeout: 5000 });
    await page.waitForTimeout(300);

    const viewerAxe = await new AxeBuilder({ page })
      .exclude("canvas")
      .exclude(".gg-view-cube")
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    if (viewerAxe.violations.length > 0) {
      console.log("Viewer Axe details:", JSON.stringify(viewerAxe.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({ html: n.html.slice(0, 140), summary: n.failureSummary })),
      })), null, 2));
    }
    console.log("Viewer Axe violations:", viewerAxe.violations.length);

    // Mobile responsive check on Home (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log("Mobile 375px horizontal overflow:", overflow);

    if (errors.length) {
      console.error("Browser errors detected:", errors);
      process.exitCode = 1;
    } else if (homeAxe.violations.length > 0 || viewerAxe.violations.length > 0 || overflow > 0) {
      console.error("Accessibility or layout check failed:", {
        homeViolations: homeAxe.violations.map((v) => v.id),
        viewerViolations: viewerAxe.violations.map((v) => v.id),
        overflow,
      });
      process.exitCode = 1;
    } else {
      console.log("AKS V0.1.0 browser verification PASSED (0 console/page errors, 0 Axe violations, 0px overflow).");
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
