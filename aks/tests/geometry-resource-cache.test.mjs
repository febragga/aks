import assert from "node:assert/strict";
import test from "node:test";
import { GeometryResourceRegistry, prismGeometryKey } from "../src/features/viewer/scene/geometry-resource-cache.ts";

const section = { id: "P1", label: "Asymmetric", category: "custom", provenance: { origin: "user" },
  geometry: { outer: [[[0, 0], [2, 0], [2, 1], [0, 2]]], holes: [], toleranceM: 1e-8 }, insertionM: [0, 0] };

test("same geometry ignores metadata revisions, and reflection and topology use separate ownership", () => {
  const pool = new GeometryResourceRegistry("test-project");
  const id = prismGeometryKey(pool.scope, section, false);
  assert.equal(id, prismGeometryKey(pool.scope, { ...section, label: "Renamed", revision: 3 }, false));
  assert.notEqual(id, prismGeometryKey("other", section, false));
  assert.notEqual(id, prismGeometryKey(pool.scope, { ...section, insertionM: [1, 0] }, false));
  const geometry = pool.acquire(id, section, false);
  assert.ok(geometry);
  assert.equal(pool.acquire(id, section, false), geometry);
  const reflection = prismGeometryKey(pool.scope, section, true);
  assert.notEqual(pool.acquire(reflection, section, true), geometry);
  let disposed = 0;
  geometry.addEventListener("dispose", () => disposed++);
  pool.release(id);
  assert.equal(disposed, 0);
  pool.release(id);
  assert.equal(disposed, 1);
  pool.release(reflection);
  assert.equal(pool.size, 0);
});
