import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

export const app = fileURLToPath(new URL("../", import.meta.url));
export const staticExport = process.env.AKS_TEST_STATIC === "1";
export const evidence = path.resolve(app, process.env.AKS_TEST_EVIDENCE ?? `test-results/v035/${staticExport ? "static" : "next"}`);

export async function runBrowser(name, port, run) {
  await mkdir(evidence, { recursive: true });
  const base = `http://127.0.0.1:${port}`;
  const args = staticExport ? ["scripts/serve-static-v012.mjs"] : ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"];
  const server = spawn(process.execPath, args, { cwd: app, stdio: "inherit", env: { ...process.env, GEOGEN_V012_STATIC_PORT: String(port) } });
  const report = { staticExport, errors: [], runs: [] };
  let browser;
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(base)).ok) break; } catch { /* start in progress */ }
      if (i === 100 || server.exitCode !== null) throw new Error(`Server unavailable at ${base}`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    report.browser = browser.version();
    await run({ browser, base, report });
  } finally {
    await writeFile(path.join(evidence, name + ".json"), JSON.stringify(report, null, 2) + "\n");
    await browser?.close();
    server.kill();
  }
}

export async function openViewer(browser, base, report, options, search = "load-example=combined") {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("console", (event) => { if (event.type() === "error") report.errors.push(event.text()); });
  page.on("response", (response) => { if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`); });
  await page.addInitScript(() => {
    window.aksFrame = [];
    document.addEventListener("geogen-camera-frame", (event) => {
      const { pose, slot, region, render, panes } = event.detail;
      window.aksFrame.push({ pose, slot, region, render, panes });
      if (window.aksFrame.length > 260) window.aksFrame.shift();
    });
  });
  await page.goto(`${base}/viewer/?${search}`);
  await page.locator(".gg-viewport canvas").waitFor({ timeout: 45_000 });
  await page.waitForFunction(() => window.aksFrame.length > 0);
  return page;
}

export function percentiles(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  return { samples: sorted.length, min: sorted[0], p50: sorted[Math.ceil(sorted.length * .50) - 1],
    p95: sorted[Math.ceil(sorted.length * .95) - 1], max: sorted.at(-1) };
}
