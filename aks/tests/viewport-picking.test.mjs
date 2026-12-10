import assert from "node:assert/strict";
import test from "node:test";
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import { viewRegions, viewportPointer } from "../src/features/viewer/scene/camera-state.ts";
import { boundsInsidePlanes, structuralBoxHit, visualClipping } from "../src/features/viewer/scene/dual-view-pass.ts";
import { defaultPane } from "../src/features/viewer/state/dual-view.ts";

test("CSS mapping handles offset canvases, scaled DOM bounds and an exact divider coordinate", () => {
  const regions = viewRegions("horizontal", null, 1000, 600, .75);
  const rect = { left: 100, top: 60, width: 500, height: 300 };
  assert.equal(viewportPointer(474.999, 210, rect, 1000, 600, regions).region.slot, 0);
  assert.deepEqual(viewportPointer(475, 210, rect, 1000, 600, regions), { region: regions[1], x: -1, y: 0 });
  assert.equal(viewportPointer(600, 210, rect, 1000, 600, regions), null);
});

test("crossing selection clips perspective segments that cross the camera plane", () => {
  const camera = new PerspectiveCamera(90, 1, .1, 20);
  camera.updateMatrixWorld();
  const window = { left: .45, right: .55, top: .45, bottom: .55 };
  assert.equal(structuralBoxHit([0, 0, -2], [0, 0, 4], camera, window, false, []), true);
  assert.equal(structuralBoxHit([0, 0, -2], [0, 0, 4], camera, window, true, []), false);
  assert.equal(structuralBoxHit([0, 0, 2], [0, 0, 4], camera, window, false, []), false);
});

test("oriented CAD clipping preserves the world plane after rebasing and bounds the remaining volume", () => {
  const pane = defaultPane("analytical");
  const planes = visualClipping({ ...pane, clipping: { mode: "independent", enabled: true, normal: [1, 1, 0], position: 0, inverted: false } }, [], [3, 0, -3]);
  assert.ok(Math.abs(planes[0].distanceToPoint(new Vector3(-3, 0, 3))) < 1e-14);
  const same = visualClipping({ ...pane, clipping: { ...pane.clipping, mode: "independent", enabled: true, normal: [1, 0, 1], position: Math.sqrt(2), inverted: false } }, [], [0, 0, 0]);
  const box = boundsInsidePlanes(new Box3(new Vector3(-2, -2, -2), new Vector3(2, 2, 2)), same);
  assert.ok(Math.abs(box.min.x) < 1e-12 && Math.abs(box.min.y) < 1e-12);
  const camera = new OrthographicCamera(-2, 2, 2, -2, .1, 20);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  const region = { left: .4, right: .6, top: .4, bottom: .6 };
  assert.equal(structuralBoxHit([-2, 0, 0], [2, 0, 0], camera, region, true, []), false);
  assert.equal(structuralBoxHit([-2, 0, 0], [2, 0, 0], camera, region, false, []), true);
  assert.equal(structuralBoxHit([-2, 0, 0], [2, 0, 0], camera, region, false, same), false);
});
