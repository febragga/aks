import assert from "node:assert/strict";
import test from "node:test";
import { LoadGraphicsCache } from "../src/features/viewer/scene/load-graphics-cache.ts";
import { createLoadQuery } from "../src/lib/aks/structural/loads/query.ts";
import { loadExample } from "../src/lib/aks/structural/loads/examples.ts";

test("load buffer reuse, LRU eviction, scale and content revision preserve query semantics", () => {
  const model = loadExample("combined", "Loads").models[0];
  const evaluated = createLoadQuery(model).forCase(model.loadCases[0].id);
  const cache = new LoadGraphicsCache(2, 1024 ** 2);
  const input = { model, scale: 1, labels: true, combined: false, cacheKey: "caseA", supports: model.supports, releases: model.releases,
    actions: evaluated.entries.map((entry) => ({ ...entry, label: entry.evaluation.loadId })) };
  const acquire = (patch = {}) => cache.acquire({ ...input, ...patch }, [0, 0, 0], 20, false);
  const one = acquire();
  const firstGeometry = one.group.children[0].geometry;
  let disposed = 0;
  firstGeometry.addEventListener("dispose", () => disposed++);
  assert.ok(one.segments > 0 && one.labels.length > 0);
  assert.equal(acquire({ labels: false }).group.children[0].geometry, firstGeometry);
  const large = acquire({ scale: 2 });
  cache.commit(large);
  const other = acquire({ cacheKey: "caseB" });
  cache.commit(other);
  assert.equal(disposed, 1);
  assert.notEqual(acquire({ model: { ...model, nodes: [...model.nodes] } }), one);
  assert.equal(cache.hits, 1);
  cache.dispose();
  assert.equal(cache.bytes, 0);
  assert.equal(disposed, 1);
});

test("the uniform-load path preserves five application points and the sign of the force", () => {
  const model = loadExample("combined", "Uniform force").models[0];
  const cache = new LoadGraphicsCache();
  const graphic = { kind: "line", start: [0, 0, 0], end: [4, 0, 0], forces: [[0, 0, -1000], [0, 0, -1000]],
    moments: [[0, 0, 0], [0, 0, 0]] };
  const make = (factor) => cache.acquire({ model, scale: 1, labels: false, combined: true,
    supports: [], releases: [], actions: [{ evaluation: { loadId: "uniform", graphic }, factor }] }, [0, 0, 0], 100, false);
  for (const factor of [1, -1]) {
    const output = make(factor);
    const positions = output.group.children[0].geometry.getAttribute("position");
    assert.equal(output.segments, 29);
    const origins = [0, 10, 22, 34, 46];
    for (const [i, origin] of origins.entries()) {
      assert.equal(positions.getX(origin), i);
      assert.equal(positions.getY(origin + 1), 0);
      assert.ok(Math.abs(positions.getY(origin) - factor * 1.8) < 1e-6);
    }
  }
  cache.dispose();
});
