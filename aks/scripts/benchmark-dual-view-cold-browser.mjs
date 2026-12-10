import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { app, openViewer, percentiles, runBrowser } from "./dual-view-browser.mjs";

await runBrowser("benchmark-cold", 3478, async ({ browser, base, report }) => {
  report.hardware = { os: os.version(), cpu: os.cpus()[0].model, logicalCpus: os.cpus().length,
    ramGiB: Math.round(os.totalmem() / 2 ** 30), graphics: "ANGLE SwiftShader", viewport: "1440×900", dpr: 1 };
  report.method = "First selection of the full gravity case after each native model open in a fresh browser context. Three warmups and 15 measured trials per size. End at DOM segment-count delivery.";
  for (const members of [100, 1000, 10000]) {
    const times = [];
    for (let i = 0; i < 18; i++) {
      const page = await openViewer(browser, base, report, { locale: "pt-BR", viewport: { width: 1440, height: 900 } });
      await page.locator(".aks-load-controls select").selectOption("");
      await page.locator('input[type="file"][accept^=".json"]').setInputFiles(path.join(app, "test-results/v034", `benchmark-${members}.aks.json`));
      await page.waitForFunction(() => document.querySelectorAll('.aks-load-controls select option[value^="case:"]').length === 5);
      const result = await page.evaluate(async (expected) => {
        const select = document.querySelector(".aks-load-controls select");
        const viewport = document.querySelector("[data-aks-load-segments]");
        const option = select.querySelector('option[value$="/case-g"]');
        if (select.value || !option || !viewport || Number(viewport.dataset.aksLoadSegments) !== 0) {
          throw new Error("Benchmark requires a fresh model with no selected load case");
        }
        return new Promise((resolve, reject) => {
          const observer = new MutationObserver(() => {
            if (Number(viewport.dataset.aksLoadSegments) !== expected) return;
            observer.disconnect();
            clearTimeout(timeout);
            resolve(performance.now() - start);
          });
          const timeout = setTimeout(() => { observer.disconnect(); reject(new Error("Gravity buffers were not mounted")); }, 10000);
          observer.observe(viewport, { attributes: true, attributeFilter: ["data-aks-load-segments"] });
          const start = performance.now();
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, option.value);
          select.dispatchEvent(new Event("change", { bubbles: true }));
        });
      }, members * 29);
      if (i >= 3) times.push(result);
      await page.context().close();
    }
    report.runs.push({ members, fullGravityCase: percentiles(times) });
    console.log(JSON.stringify(report.runs.at(-1)));
  }
  assert.deepEqual(report.errors, []);
});
