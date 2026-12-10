import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { app, openViewer, percentiles, runBrowser } from "./dual-view-browser.mjs";

const baseline = process.argv.includes("--baseline");
const sizes = (process.env.AKS_BENCHMARK_SIZES ?? "100,1000,10000").split(",").map(Number);
await runBrowser(baseline ? "benchmark-baseline" : "benchmark-rendering", 3475, async ({ browser, base, report }) => {
  report.hardware = { os: os.version(), cpu: os.cpus()[0].model, logicalCpus: os.cpus().length,
    ramGiB: Math.round(os.totalmem() / 2 ** 30), graphics: "ANGLE SwiftShader", viewport: "1440×900", dpr: 1 };
  report.method = "15 measured alternating case selections after 3 warmups. In-page refresh ends at MutationObserver delivery for the updated segment count.";
  for (const members of sizes) {
    const page = await openViewer(browser, base, report, { locale: "pt-BR", viewport: { width: 1440, height: 900 } });
    await page.locator(".aks-load-controls select").selectOption("");
    const native = path.join(app, "test-results/v034", `benchmark-${members}.aks.json`);
    const file = page.locator('input[type="file"][accept=".json,application/json"]');
    const started = performance.now();
    await file.setInputFiles(native);
    await page.waitForFunction(() => document.querySelectorAll('.aks-load-controls select option[value^="case:"]').length === 5);
    const preparationMs = performance.now() - started;
    const sample = await page.evaluate(async () => {
      const input = document.querySelector(".aks-load-controls select");
      const values = [input.querySelector('option[value$="/case-g"]')?.value, input.querySelector('option[value="case:C0"]')?.value];
      if (values.some((value) => !value)) throw new Error("Required benchmark cases are missing");
      if (input.value === values[0]) values.reverse();
      const node = document.querySelector("[data-aks-load-segments]");
      const times = [], segments = [], firstVisits = [];
      if (!node) throw new Error("Load buffers are unavailable");
      for (let i = 0; i < 18; i++) {
        const time = performance.now();
        const value = values[i % 2];
        const original = node.dataset.aksLoadSegments;
        await new Promise((resolve, reject) => {
          const observer = new MutationObserver(() => {
            if (node.dataset.aksLoadSegments === original) return;
            observer.disconnect();
            clearTimeout(timeout);
            resolve();
          });
          const timeout = setTimeout(() => { observer.disconnect(); reject(new Error(`${value}: unchanged (${original})`)); }, 5000);
          observer.observe(node, { attributes: true, attributeFilter: ["data-aks-load-segments"] });
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(input, value);
          input.dispatchEvent(new Event("change", { bubbles: true }));
        });
        const dt = performance.now() - time;
        if (i < 2) { segments.push(Number(node.dataset.aksLoadSegments)); firstVisits.push(dt); }
        if (i >= 3) times.push(dt);
        await new Promise(requestAnimationFrame);
      }
      return { times, segments, firstVisits, hits: Number(node.dataset.aksCacheHits ?? 0), frame: window.aksFrame.at(-1)?.render };
    });
    const result = { members, preparationMs, segments: sample.segments, firstVisitsMs: sample.firstVisits,
      switches: percentiles(sample.times), hits: sample.hits, frame: sample.frame };
    if (!baseline) {
      const motion = async (name, button = "left") => {
        const box = await page.locator(".gg-viewport canvas").boundingBox();
        const x = box.x + box.width * .27, y = box.y + box.height * .44;
        await page.evaluate(() => { window.aksFrame = []; });
        await page.mouse.move(x, y);
        await page.mouse.down({ button });
        await page.mouse.move(x + 85, y + 50, { steps: 24 });
        await page.mouse.up({ button });
        const frames = await page.evaluate(() => window.aksFrame.slice(1).map(({ render }) => render));
        result[name] = { frames: frames.length, intervalsMs: percentiles(frames.flatMap(({ frameMs }) => frameMs > 0 ? [frameMs] : [])),
          cpuMs: percentiles(frames.flatMap(({ cpuMs }) => cpuMs > 0 ? [cpuMs] : [])), last: frames.at(-1) };
      };
      await page.getByRole("button", { name: "Sobreposição", exact: true }).click();
      await motion("overlayOrbit");
      await page.getByRole("button", { name: "Vista dividida", exact: true }).click();
      await motion("splitOrbit");
      await motion("splitPan", "right");
      await page.locator(".aks-pane-divider").press("End");
      await page.waitForFunction(() => window.aksFrame.at(-1)?.panes[0].region.width > window.aksFrame.at(-1)?.panes[1].region.width);
      result.resize = await page.evaluate(() => window.aksFrame.at(-1)?.render);
    }
    report.runs.push(result);
    console.log(JSON.stringify(result));
    await page.context().close();
  }
  assert.deepEqual(report.errors, []);
});
