import assert from "node:assert/strict";
import test from "node:test";
import { Color, Matrix4, Vector3 } from "three";
import { createPhysicalSectionsLayer } from "../src/features/viewer/scene/physical-sections-layer.ts";

const section = { id: "L", label: "Angle", category: "parametric", provenance: { origin: "parametric" },
  definition: { family: "angle", dimensionsM: { b: .2, h: .3, t: .025 } } };
const material = { id: "S", appearance: { colorHex: "#aa3030" } };
const line = { id: "M", memberType: "beam", start: [1, 2, 3], end: [5, 2, 3], length: 4, section, material,
  directions: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], sectionRotationRad: Math.PI / 2, sectionReflected: false };
const appearance = { color: "#808080", dark: false, wireframe: false, unlit: false, opacity: 1, shading: "by-material" };

test("all color changes stay in instanceColor; layout and coordinates are tracked separately", () => {
  const layer = createPhysicalSectionsLayer("fixture");
  const options = { members: true };
  layer.update({ lines: [line, { ...line, id: "second" }] }, options);
  layer.style(appearance);
  const [mesh] = layer.group.children;
  const before = layer.stats();
  const endpoint = new Vector3(1, 2, 1);
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  assert.ok(matrix.determinant() > 0);
  assert.ok(endpoint.applyMatrix4(matrix).distanceTo(new Vector3(5, 1, 5)) < 1e-6);
  layer.update({ lines: [{ ...line, material: { ...material, appearance: { colorHex: "#4477aa" } } }, { ...line, id: "second" }] }, options);
  layer.style(appearance);
  assert.equal(layer.stats().geometryBuilds, before.geometryBuilds);
  assert.equal(layer.stats().matrixWrites, before.matrixWrites);
  assert.equal(layer.stats().colorWrites, before.colorWrites + 1);
  assert.equal(layer.group.children[0], mesh);
  const actual = new Color();
  mesh.getColorAt(0, actual);
  assert.equal(actual.getHexString(), "4477aa");
  layer.style({ ...appearance, shading: "monochrome" }, undefined, 1);
  const alternate = layer.group.children[1];
  assert.equal(alternate.geometry, mesh.geometry);
  assert.equal(alternate.instanceMatrix, mesh.instanceMatrix);
  assert.notEqual(alternate.instanceColor, mesh.instanceColor);
  const painted = layer.stats().colorWrites;
  layer.style(appearance);
  layer.style({ ...appearance, shading: "monochrome" }, undefined, 1);
  assert.equal(layer.stats().colorWrites, painted);
  layer.update({ lines: [{ ...line, id: "second", start: [7, 2, 3] }] }, options);
  layer.style(appearance);
  assert.equal(mesh.count, 1);
  assert.equal(layer.stats().geometryBuilds, before.geometryBuilds);
  assert.equal(layer.stats().matrixWrites, before.matrixWrites + 1);
  assert.ok(layer.bounds(["second"]).max.x >= 11);
  layer.dispose();
  assert.equal(layer.stats().geometries, 0);
});
