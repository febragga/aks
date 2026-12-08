import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as runtime from "web-ifc";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import {
  executeStructuralCommand,
  isEntityModifiedFromIfc,
  runStructuralTransaction,
} from "../src/lib/aks/structural/commands.ts";
import { matchCommandInput, suggestCommands } from "../src/lib/aks/structural/command-bar.ts";
import {
  alignCPlaneToMember,
  cplaneLocalToGlobal,
  createCPlaneFromThreePoints,
  createPresetCPlane,
  defaultGridSettings,
  globalToCPlaneLocal,
  intersectRayWithCPlane,
  isValidCPlane,
  offsetCPlane,
} from "../src/lib/aks/structural/cplane.ts";
import { previewGeneratedStructure } from "../src/lib/aks/structural/generators.ts";
import { cross, dot } from "../src/lib/aks/structural/geometry.ts";
import {
  canRedo,
  canUndo,
  createStructuralHistory,
  pushHistoryRecord,
  redoStructuralProject,
  undoStructuralProject,
} from "../src/lib/aks/structural/history.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import {
  buildInteractionPreview,
  cancelInteraction,
  createInitialInteractionState,
  startToolInteraction,
} from "../src/lib/aks/structural/interaction.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { parseNumericInput, resolveParsedPoint } from "../src/lib/aks/structural/numeric-input.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import {
  invertStructuralSelection,
  normalizeRect,
  selectByGroup,
  selectByProjectedBox,
  selectConnectedComponentForEntity,
  selectIncidentMembersForNodes,
} from "../src/lib/aks/structural/selection.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import {
  applyDirectionConstraints,
  defaultSnapSettings,
  resolveStructuralPoint,
} from "../src/lib/aks/structural/snap.ts";
import { IncrementalStructuralIndex } from "../src/lib/aks/structural/spatial-index.ts";
import { modelPosition, viewPosition } from "../src/features/viewer/scene/structural-scene.ts";
import { diagnosticCopy, structuralCopy } from "../src/features/viewer/structural-copy.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);
const closeVec = (a, b, eps = 1e-9) => {
  close(a[0], b[0], eps);
  close(a[1], b[1], eps);
  close(a[2], b[2], eps);
};

function makeFrame() {
  let project = newStructuralProject("Mod", "mod-proj");
  const mid = project.models[0].id;
  for (const [id, position] of [
    ["n1", [0, 0, 0]],
    ["n2", [4, 0, 0]],
    ["n3", [4, 0, 3]],
    ["n4", [0, 0, 3]],
  ]) {
    const r = executeStructuralCommand(project, mid, { type: "create-node", id, label: id.toUpperCase(), position });
    assert.equal(r.ok, true);
    project = r.project;
  }
  for (const [id, s, e] of [
    ["m1", "n1", "n4"],
    ["m2", "n4", "n3"],
    ["m3", "n2", "n3"],
  ]) {
    const r = executeStructuralCommand(project, mid, {
      type: "create-member",
      id,
      label: id.toUpperCase(),
      startNodeId: s,
      endNodeId: e,
    });
    assert.equal(r.ok, true);
    project = r.project;
  }
  return { project, modelId: mid };
}

// 1-4: Construction Planes & Ray-CPlane Intersection
test("1-4. CPlane presets, 3-point custom inclined plane, collinear rejection, and near-parallel ray guard", () => {
  for (const preset of ["world-xy", "world-xz", "world-yz", "top", "front", "right"]) {
    const cp = createPresetCPlane(preset);
    assert.equal(isValidCPlane(cp), true);
  }
  // Custom inclined CPlane through 3 non-collinear points
  const res = createCPlaneFromThreePoints([1, 2, 3], [5, 2, 6], [1, 7, 3], "Inclined");
  assert.equal(res.ok, true);
  assert.equal(isValidCPlane(res.cplane), true);
  const globalPt = cplaneLocalToGlobal(res.cplane, [2, 3, 0]);
  closeVec(globalToCPlaneLocal(res.cplane, globalPt), [2, 3, 0]);

  // Offset & Align
  const offset = offsetCPlane(createPresetCPlane("world-xy"), 3.5);
  closeVec(offset.origin, [0, 0, 3.5]);
  const aligned = alignCPlaneToMember([0, 0, 0], [3, 4, 0]);
  assert.equal(aligned.ok, true);
  assert.equal(isValidCPlane(aligned.cplane), true);

  // Collinear / coincident rejection
  assert.equal(createCPlaneFromThreePoints([0, 0, 0], [2, 0, 0], [5, 0, 0]).ok, false);
  assert.equal(createCPlaneFromThreePoints([1, 1, 1], [1, 1, 1], [2, 3, 4]).ok, false);

  // Ray-CPlane intersection: normal hit, parallel guard, behind guard
  const xy = createPresetCPlane("world-xy");
  const hit = intersectRayWithCPlane([2, 3, 10], [0, 0, -1], xy);
  assert.equal(hit.status, "hit");
  closeVec(hit.point, [2, 3, 0]);
  const parallel = intersectRayWithCPlane([0, 0, 5], [1, 0, 1e-5], xy);
  assert.equal(parallel.status, "parallel");
  const behind = intersectRayWithCPlane([0, 0, 5], [0, 0, 1], xy);
  assert.equal(behind.status, "behind");

  // Exact viewPosition <-> modelPosition round-trip
  const orig = [12.5, -3.25, 8.75];
  const shift = [2, 4, -6];
  closeVec(modelPosition(viewPosition(orig, shift), shift), orig);
});

// 5-7: Structural OSNAP, True 3D vs Skew Intersection, Explicit Connectivity Policy
test("5-7. Structural OSNAP modes, skew crossing rejection, and explicit connectivity policies", () => {
  const { project } = makeFrame();
  const model = project.models[0];
  const xy = createPresetCPlane("world-xz");
  const index = new IncrementalStructuralIndex(model);

  // Node snap
  const nodeHit = resolveStructuralPoint({
    model,
    rawPoint: [4.05, 0, 3.02],
    cplane: xy,
    grid: defaultGridSettings,
    settings: defaultSnapSettings,
    index,
  });
  assert.equal(nodeHit.snap?.mode, "node");
  closeVec(nodeHit.point, [4, 0, 3]);
  assert.equal(nodeHit.connectivityHint.existingNodeId, "n3");

  // Midpoint snap on m2 ([0,0,3] -> [4,0,3], mid = [2,0,3])
  const midHit = resolveStructuralPoint({
    model,
    rawPoint: [2.04, 0, 2.98],
    cplane: xy,
    grid: defaultGridSettings,
    settings: defaultSnapSettings,
    index,
  });
  assert.equal(midHit.snap?.mode, "midpoint");
  closeVec(midHit.point, [2, 0, 3]);
  assert.equal(midHit.connectivityHint.splitMemberId, "m2");

  // True 3D intersection vs skew projected crossing
  let crossProj = newStructuralProject("Cross", "cross-3d");
  const cmid = crossProj.models[0].id;
  for (const [id, p] of [
    ["a1", [0, 0, 0]], ["a2", [4, 0, 0]],
    ["b1", [2, -2, 0]], ["b2", [2, 2, 0]],
    ["c1", [2, -2, 1]], ["c2", [2, 2, 1]], // skew 1m above a1-a2
  ]) {
    crossProj = executeStructuralCommand(crossProj, cmid, { type: "create-node", id, label: id, position: p }).project;
  }
  crossProj = executeStructuralCommand(crossProj, cmid, { type: "create-member", id: "ma", label: "MA", startNodeId: "a1", endNodeId: "a2" }).project;
  crossProj = executeStructuralCommand(crossProj, cmid, { type: "create-member", id: "mb", label: "MB", startNodeId: "b1", endNodeId: "b2" }).project;

  const trueInt = resolveStructuralPoint({
    model: crossProj.models[0],
    rawPoint: [2.02, 0.02, 0],
    cplane: createPresetCPlane("world-xy"),
    grid: { ...defaultGridSettings, snapEnabled: false },
    settings: { ...defaultSnapSettings, modes: ["intersection"] },
  });
  assert.equal(trueInt.snap?.mode, "intersection");
  closeVec(trueInt.point, [2, 0, 0]);

  // Skew members must NOT produce a false 3D intersection
  let skewProj = newStructuralProject("Skew", "skew-3d");
  const smid = skewProj.models[0].id;
  for (const [id, p] of [
    ["a1", [0, 0, 0]], ["a2", [4, 0, 0]],
    ["c1", [2, -2, 1]], ["c2", [2, 2, 1]],
  ]) {
    skewProj = executeStructuralCommand(skewProj, smid, { type: "create-node", id, label: id, position: p }).project;
  }
  skewProj = executeStructuralCommand(skewProj, smid, { type: "create-member", id: "ma", label: "MA", startNodeId: "a1", endNodeId: "a2" }).project;
  skewProj = executeStructuralCommand(skewProj, smid, { type: "create-member", id: "mc", label: "MC", startNodeId: "c1", endNodeId: "c2" }).project;
  const skewInt = resolveStructuralPoint({
    model: skewProj.models[0],
    rawPoint: [2, 0, 0.5],
    cplane: createPresetCPlane("world-xy"),
    grid: { ...defaultGridSettings, snapEnabled: false },
    settings: { ...defaultSnapSettings, modes: ["intersection"], pixelTolerance: 20 },
    screen: { cursorPx: [200, 200], project: (p) => [p[0] * 100, p[1] * 100 + 200] },
  });
  assert.equal(skewInt.snap, null);
  assert.equal(skewInt.apparentCrossingRejected, true);

  // Connectivity policy stays explicit and never silently mutates the model
  const indep = resolveStructuralPoint({
    model,
    rawPoint: [4, 0, 3],
    cplane: xy,
    grid: defaultGridSettings,
    settings: { ...defaultSnapSettings, connectivityPolicy: "independent-node" },
  });
  assert.equal(indep.connectivityHint.policy, "independent-node");
  assert.equal(model.nodes.length, 4);
});

// 8-9: Numeric Input Parser & Direction Constraints
test("8-9. Unambiguous numeric input parser (no eval) and direction constraints (Ortho, AxisLock, PlaneLock, Polar)", () => {
  const xy = createPresetCPlane("world-xy");
  const p1 = parseNumericInput("4; 0; 3", "m");
  assert.equal(p1.ok && p1.kind, "point");
  closeVec(resolveParsedPoint(p1, xy), [4, 0, 3]);

  const pDecimalComma = parseNumericInput("4,5; -2,25; 3000 mm", "m");
  assert.equal(pDecimalComma.ok && pDecimalComma.kind, "point");
  closeVec(resolveParsedPoint(pDecimalComma, xy), [4.5, -2.25, 3]);

  const pRel = parseNumericInput("@400 cm; 0; -1,5 m", "m");
  assert.equal(pRel.ok && pRel.kind, "point");
  closeVec(resolveParsedPoint(pRel, xy, [1, 2, 5]), [5, 2, 3.5]);

  const inclined = createCPlaneFromThreePoints([0, 0, 2], [1, 0, 2], [0, 0, 3]).cplane;
  const pLocal = parseNumericInput("c:3; 4; 0", "m");
  assert.equal(pLocal.ok && pLocal.kind, "point");
  closeVec(resolveParsedPoint(pLocal, inclined), [3, 0, 6]);

  const dist = parseNumericInput("4500 mm", "m");
  assert.equal(dist.ok && dist.kind, "distance");
  close(dist.valueM, 4.5);

  const ang = parseNumericInput("45 deg", "m");
  assert.equal(ang.ok && ang.kind, "angle");
  close(ang.radians, Math.PI / 4);

  // Reject malformed / ambiguous / injection strings
  assert.equal(parseNumericInput("1,234.5", "m").ok, false);
  assert.equal(parseNumericInput("process.exit(1)", "m").ok, false);
  assert.equal(parseNumericInput("NaN; 0; 0", "m").ok, false);

  // Constraints: Ortho, Axis Lock, Plane Lock, Polar Tracking, Direction Lock
  const ortho = applyDirectionConstraints([5, 1.2, 0.3], [0, 0, 0], xy, {
    ortho: true, polar: false, polarIncrementDeg: 45, axisLock: "none", planeLock: false,
  });
  assert.equal(ortho.applied, "ortho");
  closeVec(ortho.point, [5, 0, 0]);

  const zLock = applyDirectionConstraints([5, 2, 7], [1, 1, 1], xy, {
    ortho: false, polar: false, polarIncrementDeg: 45, axisLock: "z", planeLock: false,
  });
  assert.equal(zLock.applied, "axis-lock");
  closeVec(zLock.point, [1, 1, 7]);

  const polar = applyDirectionConstraints([10, 9.8, 0], [0, 0, 0], xy, {
    ortho: false, polar: true, polarIncrementDeg: 45, axisLock: "none", planeLock: false,
  });
  assert.equal(polar.applied, "polar");
  close(polar.point[0], polar.point[1], 1e-6);

  const dirLock = applyDirectionConstraints([1, 1, 0], [0, 0, 0], xy, {
    ortho: false, polar: false, polarIncrementDeg: 45, axisLock: "none", planeLock: false,
  }, { unit: [3, 4, 0], distanceM: 10 });
  assert.equal(dirLock.applied, "direction-lock");
  closeVec(dirLock.point, [6, 8, 0]);
});

// 10-11: Member creation, zero-length guard, Polyline members with closure & atomic rollback
test("10-11. Polyline creates independent members sharing node IDs, supports close and rolls back atomically on failure", () => {
  const empty = newStructuralProject("Poly", "poly");
  const mid = empty.models[0].id;
  const ok = executeStructuralCommand(empty, mid, {
    type: "create-polyline",
    points: [
      { position: [0, 0, 0] },
      { position: [4, 0, 0] },
      { position: [4, 0, 3] },
    ],
    closed: true,
  });
  assert.equal(ok.ok, true);
  const m = ok.project.models[0];
  assert.equal(m.nodes.length, 3);
  assert.equal(m.members.length, 3);
  // Shared intermediate nodes
  assert.equal(m.members[0].endNodeId, m.members[1].startNodeId);
  assert.equal(m.members[2].endNodeId, m.members[0].startNodeId);

  // Coincident consecutive points must fail atomically with zero orphan nodes
  const fail = executeStructuralCommand(empty, mid, {
    type: "create-polyline",
    points: [
      { position: [0, 0, 0] },
      { position: [4, 0, 0] },
      { position: [4, 0, 0] },
    ],
  });
  assert.equal(fail.ok, false);
  assert.equal(fail.error, "short-member");
  assert.equal(empty.models[0].nodes.length, 0);
});

// 12: Selection Engine (Window L->R vs Crossing R->L, component, incident, invert)
test("12. Selection Engine distinguishes Window (L->R) vs Crossing (R->L), incident members, components, and invert", () => {
  const { project } = makeFrame();
  const model = project.models[0];
  // Project X->pxX*100, Z->pxY*100
  const proj = (p) => [p[0] * 100, p[2] * 100];
  const win = normalizeRect(-10, -10, 200, 350); // L->R covers x in [-0.1, 2], z in [-0.1, 3.5] -> fully encloses m1, crosses m2
  assert.equal(win.mode, "window");
  const winIds = selectByProjectedBox(model, proj, win.rect, win.mode, "members");
  assert.deepEqual(winIds, ["m1"]);

  const crossBox = normalizeRect(200, 350, -10, -10); // R->L crossing
  assert.equal(crossBox.mode, "crossing");
  const crossIds = selectByProjectedBox(model, proj, crossBox.rect, crossBox.mode, "members");
  assert.deepEqual(crossIds.sort(), ["m1", "m2"]);

  assert.deepEqual(selectIncidentMembersForNodes(model, ["n4"]).sort(), ["m1", "m2"]);
  assert.equal(selectConnectedComponentForEntity(model, "m1").length, 7);
  assert.deepEqual(invertStructuralSelection(model, ["n1", "n2"], "nodes"), ["n3", "n4"]);
});

// 13-17: Shared Transform Engine (Move, Copy, Rotate, Mirror, Array)
test("13-17. Move deduplication, Copy without IFC GlobalIds, Rotate 3D, Mirror right-handed frames, and Arrays", () => {
  const { project, modelId } = makeFrame();

  // 13. Move both m1 & m2 (they share n4 -> n4 must move ONCE by +1, not +2!)
  const moved = executeStructuralCommand(project, modelId, {
    type: "move-entities",
    entityIds: ["m1", "m2", "n4"],
    delta: [1, 0, 0],
  });
  assert.equal(moved.ok, true);
  const qMoved = structuralQuery(moved.project.models[0]);
  closeVec(qMoved.getNode("n4").position, [1, 0, 3]);
  // m3 shares n3 so m3 is unselected adjacent member
  assert.ok(moved.diagnostics.some((d) => d.code === "affected-adjacent-members"));

  // 14. Copy creates new IDs, preserves internal topology, strips IFC GlobalIds
  const copied = executeStructuralCommand(project, modelId, {
    type: "copy-entities",
    entityIds: ["m1", "m2", "m3"],
    delta: [0, 5, 0],
  });
  assert.equal(copied.ok, true);
  assert.equal(copied.project.models[0].nodes.length, 8);
  assert.equal(copied.project.models[0].members.length, 6);
  const qCopied = structuralQuery(copied.project.models[0]);
  assert.equal(qCopied.getConnectedComponents().length, 2);

  // 15. Rotate 90 deg around global Z at origin
  const rotated = executeStructuralCommand(project, modelId, {
    type: "rotate-entities",
    entityIds: ["n1", "n2", "n3", "n4", "m1", "m2", "m3"],
    center: [0, 0, 0],
    axis: [0, 0, 1],
    angleRad: Math.PI / 2,
  });
  assert.equal(rotated.ok, true);
  closeVec(structuralQuery(rotated.project.models[0]).getNode("n2").position, [0, 4, 0]);

  // 16. Mirror across plane X=5 preserving right-handed orthonormal local axes
  const mirrored = executeStructuralCommand(project, modelId, {
    type: "mirror-entities",
    entityIds: ["m1", "m2", "m3"],
    planeOrigin: [5, 0, 0],
    planeNormal: [1, 0, 0],
    keepOriginal: true,
  });
  assert.equal(mirrored.ok, true);
  const qMir = structuralQuery(mirrored.project.models[0]);
  assert.equal(mirrored.project.models[0].members.length, 6);
  for (const m of mirrored.project.models[0].members) {
    const f = qMir.getMemberFrame(m.id);
    assert.ok(f);
    close(dot(cross(f.x, f.y), f.z), 1, 1e-9);
  }

  // 17. Arrays (Linear, Rectangular, Spatial, Polar) + entity limit guard
  const arrLin = executeStructuralCommand(project, modelId, {
    type: "array-entities",
    entityIds: ["m1", "m2", "m3"],
    spec: { kind: "linear", count: 3, delta: [0, 4, 0], includeOriginal: true },
  });
  assert.equal(arrLin.ok, true);
  assert.equal(arrLin.project.models[0].members.length, 9);
  assert.equal(structuralQuery(arrLin.project.models[0]).getConnectedComponents().length, 3);

  const arrRect = executeStructuralCommand(project, modelId, {
    type: "array-entities",
    entityIds: ["n1"],
    spec: { kind: "rectangular", countX: 2, countY: 3, stepX: [5, 0, 0], stepY: [0, 5, 0], includeOriginal: true },
  });
  assert.equal(arrRect.ok, true);
  assert.equal(arrRect.project.models[0].nodes.length, 4 + 5);

  const arrSpatial = executeStructuralCommand(project, modelId, {
    type: "array-entities",
    entityIds: ["n1"],
    spec: {
      kind: "spatial",
      countX: 2, countY: 2, countZ: 2,
      stepX: [2, 0, 0], stepY: [0, 2, 0], stepZ: [0, 0, 2],
      includeOriginal: true,
    },
  });
  assert.equal(arrSpatial.ok, true);
  assert.equal(arrSpatial.project.models[0].nodes.length, 4 + 7);

  const arrPolar = executeStructuralCommand(project, modelId, {
    type: "array-entities",
    entityIds: ["m1"],
    spec: { kind: "polar", center: [2, 0, 0], axis: [0, 0, 1], count: 4, angleRad: Math.PI / 2, includeOriginal: true },
  });
  assert.equal(arrPolar.ok, true);
  assert.equal(arrPolar.project.models[0].members.length, 3 + 3);

  const arrOverflow = executeStructuralCommand(project, modelId, {
    type: "array-entities",
    entityIds: ["m1", "m2", "m3"],
    spec: { kind: "linear", count: 5000, delta: [1, 0, 0], includeOriginal: true },
  });
  assert.equal(arrOverflow.ok, false);
  assert.equal(arrOverflow.error, "entity-limit-exceeded");
});

// 18-21: Split Member, Non-Transferable Guard, Merge Nodes, Delete Policies
test("18-21. Split Member modes & guards, Merge Nodes & conflict blocks, Delete dependency policies", () => {
  const { project, modelId } = makeFrame();

  // 18. Split midpoint & equal-segments
  const spMid = executeStructuralCommand(project, modelId, {
    type: "split-member",
    memberId: "m2",
    mode: { kind: "midpoint" },
  });
  assert.equal(spMid.ok, true);
  assert.equal(spMid.project.models[0].nodes.length, 5);
  assert.equal(spMid.project.models[0].members.length, 4);
  const newMidNode = spMid.project.models[0].nodes[4];
  closeVec(newMidNode.position, [2, 0, 3]);

  const spEq = executeStructuralCommand(project, modelId, {
    type: "split-member",
    memberId: "m2",
    mode: { kind: "equal-segments", segments: 4 },
  });
  assert.equal(spEq.ok, true);
  assert.equal(spEq.project.models[0].nodes.length, 7);
  assert.equal(spEq.project.models[0].members.length, 6);

  // 19. Block split when member has releases or loads
  const withRelease = {
    ...project,
    models: [
      {
        ...project.models[0],
        releases: [
          { id: "rel-1", label: "R1", memberId: "m2", end: "start", conditions: { ry: { type: "free" } }, provenance: userProvenance },
        ],
      },
    ],
  };
  const blockedSplit = executeStructuralCommand(withRelease, modelId, {
    type: "split-member",
    memberId: "m2",
    mode: { kind: "midpoint" },
  });
  assert.equal(blockedSplit.ok, false);
  assert.equal(blockedSplit.error, "non-transferable-property");

  // 20. Merge Nodes (centroid + degenerate block + conflicting support block)
  let mergeProj = executeStructuralCommand(project, modelId, {
    type: "create-node",
    id: "n5",
    label: "N5",
    position: [4.2, 0, 3],
  }).project;
  mergeProj = executeStructuralCommand(mergeProj, modelId, {
    type: "create-node",
    id: "n6",
    label: "N6",
    position: [8, 0, 3],
  }).project;
  mergeProj = executeStructuralCommand(mergeProj, modelId, {
    type: "create-member",
    id: "m4",
    label: "M4",
    startNodeId: "n5",
    endNodeId: "n6",
  }).project;

  const merged = executeStructuralCommand(mergeProj, modelId, {
    type: "merge-nodes",
    nodeIds: ["n3", "n5"],
    policy: { kind: "centroid" },
  });
  assert.equal(merged.ok, true);
  closeVec(structuralQuery(merged.project.models[0]).getNode("n3").position, [4.1, 0, 3]);
  assert.equal(structuralQuery(merged.project.models[0]).getMember("m4").startNodeId, "n3");

  // Merging endpoints of existing member m2 must block
  const degenMerge = executeStructuralCommand(project, modelId, {
    type: "merge-nodes",
    nodeIds: ["n3", "n4"],
    policy: { kind: "first" },
  });
  assert.equal(degenMerge.ok, false);
  assert.equal(degenMerge.error, "merge-creates-degenerate-member");

  // Conflicting supports on merged nodes must block
  const withSupports = {
    ...mergeProj,
    models: [
      {
        ...mergeProj.models[0],
        supports: [
          { id: "sup1", label: "S1", target: { kind: "node", id: "n3" }, conditions: { tz: { type: "fixed" } }, provenance: userProvenance },
          { id: "sup2", label: "S2", target: { kind: "node", id: "n5" }, conditions: { tx: { type: "fixed" } }, provenance: userProvenance },
        ],
      },
    ],
  };
  const conflictMerge = executeStructuralCommand(withSupports, modelId, {
    type: "merge-nodes",
    nodeIds: ["n3", "n5"],
    policy: { kind: "first" },
  });
  assert.equal(conflictMerge.ok, false);
  assert.equal(conflictMerge.error, "conflicting-boundary-condition");

  // 21. Delete policies: abort vs cascade-members, while protecting supports
  const delAbort = executeStructuralCommand(project, modelId, {
    type: "delete-entities",
    entityIds: ["n4"],
    dependencyPolicy: "abort",
  });
  assert.equal(delAbort.ok, false);
  assert.equal(delAbort.error, "has-dependencies");

  const delCascade = executeStructuralCommand(project, modelId, {
    type: "delete-entities",
    entityIds: ["n4"],
    dependencyPolicy: "cascade-members",
  });
  assert.equal(delCascade.ok, true);
  assert.equal(delCascade.project.models[0].nodes.length, 3);
  assert.equal(delCascade.project.models[0].members.length, 1);

  const delProtected = executeStructuralCommand(withSupports, modelId, {
    type: "delete-entities",
    entityIds: ["n3"],
    dependencyPolicy: "cascade-members",
  });
  assert.equal(delProtected.ok, false);
  assert.equal(delProtected.error, "has-dependencies");
});

// 22-23: Atomic Transactions & Full Reversible Undo/Redo
test("22-23. Atomic transaction rollback leaves zero orphan nodes and Undo/Redo restores exact IDs, coords, groups", () => {
  const { project, modelId } = makeFrame();

  // Failing transaction: step 1 creates node, step 2 creates degenerate member -> full rollback
  const failedTx = runStructuralTransaction(project, modelId, [
    { type: "create-node", id: "orphan-candidate", label: "ORPH", position: [10, 0, 0] },
    { type: "create-member", id: "bad-m", label: "BAD", startNodeId: "orphan-candidate", endNodeId: "orphan-candidate" },
  ]);
  assert.equal(failedTx.ok, false);
  assert.equal(project.models[0].nodes.some((n) => n.id === "orphan-candidate"), false);

  // Full Undo / Redo lifecycle + redo stack invalidation on new commit
  let current = project;
  let history = createStructuralHistory(50);

  const r1 = executeStructuralCommand(current, modelId, {
    type: "move-entities",
    entityIds: ["n3", "n4"],
    delta: [0, 0, 1],
  });
  assert.equal(r1.ok, true);
  current = r1.project;
  history = pushHistoryRecord(history, r1.record);

  const r2 = executeStructuralCommand(current, modelId, {
    type: "split-member",
    memberId: "m2",
    mode: { kind: "midpoint" },
  });
  assert.equal(r2.ok, true);
  current = r2.project;
  history = pushHistoryRecord(history, r2.record);

  assert.equal(canUndo(history), true);
  assert.equal(canRedo(history), false);

  const u1 = undoStructuralProject(current, history);
  current = u1.project;
  history = u1.history;
  assert.equal(current.models[0].members.length, 3);
  assert.equal(current.models[0].members.some((m) => m.id === "m2"), true);
  assert.equal(canRedo(history), true);

  const u2 = undoStructuralProject(current, history);
  current = u2.project;
  history = u2.history;
  closeVec(structuralQuery(current.models[0]).getNode("n3").position, [4, 0, 3]);

  const rd1 = redoStructuralProject(current, history);
  current = rd1.project;
  history = rd1.history;
  closeVec(structuralQuery(current.models[0]).getNode("n3").position, [4, 0, 4]);

  // New commit clears redo stack
  const r3 = executeStructuralCommand(current, modelId, {
    type: "rename-entity",
    id: "n1",
    label: "BASE-A",
  });
  history = pushHistoryRecord(history, r3.record);
  assert.equal(canRedo(history), false);
});

// 24: IFC-derived editing provenance + safe restore without mutating IFC source
test("24. Editing IFC-derived analytical entities preserves immutable IFC source, flags modification, and restores safely", async () => {
  const api = new runtime.IfcAPI();
  await api.Init();
  api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
  try {
    const raw = await readFile(new URL("../public/samples/aks-analytical-frame.ifc", import.meta.url), "utf8");
    const doc = extractIfc(api, runtime, new TextEncoder().encode(raw).buffer, defaultImportLimits).document;
    const ifcProject = structuralProjectFromIfc(
      { ...doc, index: indexIfc(doc) },
      { name: "aks-analytical-frame.ifc", sha256: "ifc-test", hasPhysical: true }
    );
    const model = ifcProject.models[0];
    const targetNode = model.nodes[2];
    const originalPos = [...targetNode.position];
    const originalRef = targetNode.provenance.references[0];

    // Edit IFC-derived node
    const edited = executeStructuralCommand(ifcProject, model.id, {
      type: "update-node",
      id: targetNode.id,
      position: [7.5, 0, 3.45],
    });
    assert.equal(edited.ok, true);
    const mod = isEntityModifiedFromIfc(edited.project.models[0], targetNode.id);
    assert.ok(mod);
    closeVec(mod.original.position, originalPos);
    // IFC source reference stays intact
    assert.deepEqual(edited.project.models[0].nodes[2].provenance.references[0], originalRef);
    assert.ok(structuralQuery(edited.project.models[0]).getDiagnostics().some((d) => d.code === "modified-from-ifc"));

    // Copy of IFC-derived entity MUST NOT copy IFC GlobalId
    const copied = executeStructuralCommand(edited.project, model.id, {
      type: "copy-entities",
      entityIds: [model.members[0].id],
      delta: [0, 3, 0],
    });
    assert.equal(copied.ok, true);
    const copiedMember = copied.project.models[0].members.find((m) => m.id === copied.createdIds[copied.createdIds.length - 1]);
    assert.equal(copiedMember.provenance.origin, "user");
    assert.equal(copiedMember.provenance.references, undefined);

    // Restore edited IFC node back to original imported coordinates
    const restored = executeStructuralCommand(edited.project, model.id, {
      type: "restore-ifc-entity",
      entityId: targetNode.id,
    });
    assert.equal(restored.ok, true);
    closeVec(structuralQuery(restored.project.models[0]).getNode(targetNode.id).position, originalPos);
    assert.equal(isEntityModifiedFromIfc(restored.project.models[0], targetNode.id), undefined);
  } finally {
    api.Dispose();
  }
});

// 25-27: Groups, Labels/Renumbering, Parametric Generators, Command Bar & Interaction State Machine
test("25-27. Groups, stable-ID renumbering, parametric generators (no fabricated props), command bar & interaction state", () => {
  let { project, modelId } = makeFrame();

  // 25. Groups distinct from mechanical connectivity
  const g1 = executeStructuralCommand(project, modelId, {
    type: "create-group",
    id: "grp-cols",
    label: "Columns",
    entityIds: ["m1", "m3"],
  });
  assert.equal(g1.ok, true);
  project = g1.project;
  assert.deepEqual(selectByGroup(project.models[0], "grp-cols"), ["m1", "m3"]);

  const visOff = executeStructuralCommand(project, modelId, {
    type: "set-group-visibility",
    groupId: "grp-cols",
    visible: false,
  });
  assert.equal(visOff.ok, true);
  assert.equal(visOff.project.models[0].groups[0].visible, false);

  // 26. Renumbering changes display labels while keeping internal IDs immutable
  const renum = executeStructuralCommand(project, modelId, {
    type: "renumber-entities",
    kind: "both",
    nodePrefix: "N",
    memberPrefix: "M",
    padWidth: 3,
  });
  assert.equal(renum.ok, true);
  assert.deepEqual(renum.project.models[0].nodes.map((n) => n.id), ["n1", "n2", "n3", "n4"]);
  assert.deepEqual(renum.project.models[0].nodes.map((n) => n.label), ["N001", "N002", "N003", "N004"]);

  // 27. Parametric Generators (non-mutating preview + real commit, zero fabricated supports/sections/materials)
  for (const spec of [
    { kind: "portal-frame", origin: [0, 0, 0], spansX: 2, spanLengthM: 5, stories: 2, storyHeightM: 3 },
    { kind: "spatial-frame", origin: [0, 0, 0], baysX: 2, bayLengthXM: 4, baysY: 1, bayLengthYM: 4, stories: 1, storyHeightM: 3 },
    { kind: "truss-simple", origin: [0, 0, 0], spanM: 12, heightM: 2, panels: 4 },
    { kind: "truss-warren", origin: [0, 0, 0], spanM: 12, heightM: 2, panels: 4 },
  ]) {
    const empty = newStructuralProject("Gen", "gen-" + spec.kind);
    const prev = previewGeneratedStructure(spec);
    assert.ok(prev.nodes.length > 0 && prev.members.length > 0);
    assert.equal(empty.models[0].nodes.length, 0); // preview did NOT mutate project
    const commit = executeStructuralCommand(empty, empty.models[0].id, { type: "generate-structure", spec });
    assert.equal(commit.ok, true);
    const gm = commit.project.models[0];
    assert.equal(gm.nodes.length, prev.nodes.length);
    assert.equal(gm.members.length, prev.members.length);
    assert.equal(gm.supports.length, 0);
    assert.equal(gm.sections.length, 0);
    assert.equal(gm.materials.length, 0);
    assert.equal(gm.loads.length, 0);
    assert.equal(structuralQuery(gm).getConnectedComponents().length, 1);
  }

  // Command bar aliases & Interaction state machine
  assert.equal(matchCommandInput("Node")?.id, "add-node");
  assert.equal(matchCommandInput("barra")?.id, "add-member");
  assert.equal(matchCommandInput("miroir")?.id, "mirror");
  assert.ok(suggestCommands("pol", "pt-BR").some((d) => d.id === "polyline"));

  let uiState = createInitialInteractionState();
  uiState = startToolInteraction(uiState, "generator", false);
  const preview = buildInteractionPreview(uiState, project.models[0], [], createPresetCPlane("world-xy"));
  assert.ok(preview && preview.ghostSegments.length > 0);
  uiState = cancelInteraction(uiState);
  assert.equal(uiState.phase, "Cancelled");
  assert.equal(buildInteractionPreview(uiState, project.models[0], [], createPresetCPlane("world-xy")), null);
});

// 28: Persistence (*.aks.json V0.2 -> V0.3), i18n 100% key parity, IncrementalSpatialIndex equivalence
test("28. Persistence round-trip (groups, CPlane, grid, IFC mods), PT/EN/FR i18n parity, and incremental index equivalence", () => {
  let { project, modelId } = makeFrame();
  project = executeStructuralCommand(project, modelId, {
    type: "create-group",
    id: "g-beams",
    label: "Beams",
    entityIds: ["m2"],
  }).project;
  const withModeling = {
    ...project,
    modeling: {
      cplane: offsetCPlane(createPresetCPlane("world-xz"), 2),
      grid: { ...defaultGridSettings, majorSpacingM: 2, minorSpacingM: 0.5 },
      polarIncrementDeg: 30,
    },
  };
  const json = serializeStructuralProject(withModeling);
  const restored = deserializeStructuralProject(json);
  assert.deepEqual(restored, withModeling);

  // Reject dangling group references
  const bad = JSON.parse(json);
  bad.models[0].groups[0].entityIds.push("non-existent-id");
  assert.throws(() => deserializeStructuralProject(JSON.stringify(bad)), /project-references/);

  // 100% PT-BR / EN / FR key parity in structuralCopy
  const collectKeys = (obj, prefix = "") => {
    const keys = [];
    for (const [k, v] of Object.entries(obj)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v)) keys.push(...collectKeys(v, p));
      else keys.push(p);
    }
    return keys.sort();
  };
  const ptKeys = collectKeys(structuralCopy["pt-BR"]);
  const enKeys = collectKeys(structuralCopy.en);
  const frKeys = collectKeys(structuralCopy.fr);
  assert.deepEqual(enKeys, ptKeys);
  assert.deepEqual(frKeys, ptKeys);
  for (const [code, tuple] of Object.entries(diagnosticCopy)) {
    assert.equal(tuple.length, 3, `diagnosticCopy.${code} must have PT, EN, FR`);
  }

  // Incremental index matches full rebuild after mutations
  const idx = new IncrementalStructuralIndex(project.models[0], project.toleranceM);
  const moved = executeStructuralCommand(project, modelId, {
    type: "move-entities",
    entityIds: ["n3"],
    delta: [0, 0, 2],
  });
  idx.applyChangeSet(moved.changeSet);
  const fullQ = structuralQuery(moved.project.models[0], moved.project.toleranceM);
  for (const m of moved.project.models[0].members) {
    close(idx.memberGeometries.get(m.id).lengthM, fullQ.getMemberLength(m.id));
  }
  assert.equal(idx.getIncidentMembers("n3").length, fullQ.getIncidentMembers("n3").length);
});
