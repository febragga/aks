import assert from "node:assert/strict";
import test from "node:test";
import { OrthographicCamera, Plane, Vector3 } from "three";
import { layoutLabels } from "../src/features/viewer/scene/label-layout.ts";

test("screen layout gives hover priority over selection, clips labels, and never changes candidates", () => {
  const camera = new OrthographicCamera(-2, 2, 2, -2, .01, 100);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  const labels = [
    { id: "gravity", position: [0, 0, 0], layer: "loads", value: "Gravity", weight: 999 },
    { id: "selected", position: [0, 0, 0], layer: "loads", value: "Selected", weight: 3 },
    { id: "hovered", position: [0, 0, 0], layer: "loads", value: "Hovered", weight: 1 },
  ];
  const layout = (mode, planes = []) => layoutLabels(labels, camera, { width: 350, height: 240 }, mode, 10,
    () => true, new Set(["selected"]), "hovered", planes, () => 60);
  assert.deepEqual(layout("auto").map((item) => item.label.id), ["hovered"]);
  assert.equal(layout("all").length, 3);
  assert.deepEqual(layout("none"), []);
  assert.deepEqual(layout("auto", [new Plane(new Vector3(1, 0, 0), -1)]), []);
  assert.equal(labels.length, 3);
});

test("Phase C regression (FIX-DV01): mode all enforces priority order and bounded safety cap", () => {
  const camera = new OrthographicCamera(-2, 2, 2, -2, .01, 100);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  const dense = Array.from({ length: 500 }, (_, i) => ({
    id: `L${i}`, position: [0, 0, 0], layer: "loads", value: `Load ${i}`, weight: i,
  }));
  const visible = layoutLabels(dense, camera, { width: 800, height: 600 }, "all", 40,
    () => true, new Set(["L3"]), "L1", [], () => 60);
  assert.equal(visible.length, 200);
  assert.equal(visible[0].label.id, "L1");
  assert.equal(visible[1].label.id, "L3");
});
