import assert from "node:assert/strict";
import test from "node:test";
import { initialPose, orientPose, poseForAspect, viewHeightAtDistance, viewRegions } from "../src/features/viewer/scene/camera-state.ts";

test("framing is aspect-compensated and keeps a custom FOV through projection changes", () => {
  const source = { ...initialPose("perspective", [0, 0, 0], 5, 2), verticalFovDeg: 36, height: 8 };
  assert.equal(poseForAspect(source, 2, 2), source);
  const pose = orientPose(source, [0, 0, 1]);
  const target = poseForAspect(pose, 2, .6);
  assert.ok(Math.abs(target.height * .6 - 8) < 1e-14);
  assert.ok(Math.abs(viewHeightAtDistance(target.position[2], 36) - target.height) < 1e-13);
  const ortho = orientPose(target, [0, 0, 1], "orthographic");
  assert.ok(Math.abs(orientPose(ortho, [0, 0, 1], "perspective").position[2] - target.position[2]) < 1e-13);
  for (let i = 0; i < 100; i++) assert.deepEqual(poseForAspect(pose, 2, .6), target);
});

test("split regions cover uneven pixel counts and preserve pane identity when maximized", () => {
  const horizontal = viewRegions("horizontal", null, 803, 643, .7);
  assert.equal(horizontal[0].width, 562);
  assert.equal(horizontal[1].width, 241);
  assert.equal(viewRegions("vertical", null, 803, 643, .25)[1].y, 160);
  assert.deepEqual(viewRegions("vertical", 1, 803, 643), [{ slot: 1, x: 0, y: 0, width: 803, height: 643 }]);
});
