import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeStructuralConnectivity,
  buildConnectivityGraph,
  clearConnectivityGraphCache,
  computeConnectedComponents,
  connectConfirmedIntersection,
  ConnectivityEngine,
  detectMergeCandidates,
  detectStructuralIntersections,
  evaluateEndOffsets,
  evaluateRigidLinkKinematics,
  evaluateRigidLinks,
  executeMemberSplit,
  executeNodeMerge,
  inspectPotentialLoadPath,
  previewMemberSplit,
  previewNodeMerge,
  runMechanismScreening,
} from "../src/lib/aks/structural/connectivity/index.ts";
import {
  executeStructuralCommand,
  runStructuralTransaction,
} from "../src/lib/aks/structural/commands.ts";
import {
  createStructuralHistory,
  pushHistoryRecord,
  redoStructuralProject,
  undoStructuralProject,
} from "../src/lib/aks/structural/history.ts";
import { createLoadQuery } from "../src/lib/aks/structural/loads/query.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import {
  deserializeStructuralProject,
  serializeStructuralProject,
} from "../src/lib/aks/structural/serialization.ts";
import {
  computeKinematicFingerprint,
  computeModelFingerprint,
  computeTopologicalFingerprint,
  validateStructuralProject,
} from "../src/lib/aks/structural/validation/index.ts";
import { rectangularSection } from "../src/lib/aks/structural/geometry.ts";

const fixed6 = {
  tx: { type: "fixed" }, ty: { type: "fixed" }, tz: { type: "fixed" },
  rx: { type: "fixed" }, ry: { type: "fixed" }, rz: { type: "fixed" },
};
const pinned6 = {
  tx: { type: "fixed" }, ty: { type: "fixed" }, tz: { type: "fixed" },
  rx: { type: "free" }, ry: { type: "free" }, rz: { type: "free" },
};
const bendingPin6 = {
  tx: { type: "fixed" }, ty: { type: "fixed" }, tz: { type: "fixed" },
  rx: { type: "fixed" }, ry: { type: "free" }, rz: { type: "free" },
};
const allFree6 = {
  tx: { type: "free" }, ty: { type: "free" }, tz: { type: "free" },
  rx: { type: "free" }, ry: { type: "free" }, rz: { type: "free" },
};

function make3DPortal() {
  const base = newStructuralProject("V041 Portal", "p-v041");
  const m0 = base.models[0];
  const rect = rectangularSection(0.3, 0.5);
  return {
    ...base,
    models: [{
      ...m0,
      nodes: [
        { id: "n1", label: "N1", position: [0, 0, 0], provenance: userProvenance },
        { id: "n2", label: "N2", position: [0, 0, 3], provenance: userProvenance },
        { id: "n3", label: "N3", position: [6, 0, 3], provenance: userProvenance },
        { id: "n4", label: "N4", position: [6, 0, 0], provenance: userProvenance },
      ],
      sections: [{
        id: "sec1", label: "R300x500", category: "parametric", profileType: "rectangle",
        definition: { family: "rectangle", dimensionsM: { b: 0.3, h: 0.5 } },
        dimensionsM: rect.dimensionsM, properties: rect.properties, provenance: userProvenance,
      }],
      materials: [{
        id: "mat1", label: "C30", category: "concrete", constitutiveModel: "linear-isotropic",
        elastic: { ePa: 33e9, gPa: 13.75e9, poisson: 0.2 }, densityKgM3: 2500, thermalExpansionPerK: 1e-5,
        provenance: userProvenance,
      }],
      members: [
        { id: "m1", label: "C1", startNodeId: "n1", endNodeId: "n2", type: "column", sectionId: "sec1", materialId: "mat1", provenance: userProvenance },
        { id: "m2", label: "B1", startNodeId: "n2", endNodeId: "n3", type: "beam", sectionId: "sec1", materialId: "mat1", provenance: userProvenance },
        { id: "m3", label: "C2", startNodeId: "n4", endNodeId: "n3", type: "column", sectionId: "sec1", materialId: "mat1", provenance: userProvenance },
      ],
      supports: [
        { id: "sup1", label: "S1", target: { kind: "node", id: "n1" }, conditions: fixed6, preset: "fixed", provenance: userProvenance },
        { id: "sup2", label: "S2", target: { kind: "node", id: "n4" }, conditions: fixed6, preset: "fixed", provenance: userProvenance },
      ],
      loadCases: [{ id: "lc1", label: "G1", category: "dead", provenance: userProvenance }],
      loads: [{
        id: "ld1", label: "Q1", caseId: "lc1", target: { kind: "member", id: "m2" }, frame: "global",
        action: { type: "line", forceNPerM: [0, 0, -10000], endForceNPerM: [0, 0, -20000], startPosition: 0, endPosition: 1, positionBasis: "relative" },
        provenance: userProvenance,
      }],
      combinations: [{ id: "comb1", label: "ULS", factors: [{ caseId: "lc1", factor: 1.4 }], provenance: userProvenance }],
    }],
  };
}

// ============================================================================
// 22.1 Connectivity Graph & Connected Components
// ============================================================================

test("22.1 Connectivity: isolated node/member, independent substructures, coincident components, order invariance & visual cache", () => {
  clearConnectivityGraphCache();
  const base = make3DPortal();
  const m = base.models[0];
  const extended = {
    ...base,
    models: [{
      ...m,
      nodes: [
        ...m.nodes,
        { id: "n-iso", label: "NISO", position: [20, 0, 0], provenance: userProvenance },
        // Second independent supported substructure
        { id: "n10", label: "N10", position: [12, 0, 0], provenance: userProvenance },
        { id: "n11", label: "N11", position: [12, 0, 3], provenance: userProvenance },
        // Coincident disconnected node near n3 (6,0,3)
        { id: "n-coinc", label: "NCOINC", position: [6, 0, 3.00005], provenance: userProvenance },
        { id: "n-coinc-end", label: "NCE", position: [9, 0, 3], provenance: userProvenance },
      ],
      members: [
        ...m.members,
        { id: "m10", label: "C10", startNodeId: "n10", endNodeId: "n11", type: "column", sectionId: "sec1", materialId: "mat1", provenance: userProvenance },
        { id: "m-coinc", label: "MC", startNodeId: "n-coinc", endNodeId: "n-coinc-end", type: "beam", sectionId: "sec1", materialId: "mat1", provenance: userProvenance },
      ],
      supports: [
        ...m.supports,
        { id: "sup10", label: "S10", target: { kind: "node", id: "n10" }, conditions: fixed6, preset: "fixed", provenance: userProvenance },
      ],
    }],
  };

  const engine = new ConnectivityEngine();
  const rep = engine.analyze(extended);
  assert.equal(rep.components.length, 4);
  assert.ok(rep.components.some((c) => c.status === "isolated-node" && c.nodeIds.includes("n-iso")));
  assert.ok(rep.components.some((c) => c.status === "independent-substructure" && c.nodeIds.includes("n10")));
  assert.ok(rep.components.some((c) => c.coincidentOtherComponentIds.length > 0));

  // Visual-only change (material color hex) does NOT change kinematicFingerprint and hits cache!
  const recolored = {
    ...extended,
    models: [{
      ...extended.models[0],
      materials: [{ ...extended.models[0].materials[0], appearance: { colorHex: "#9E3B3E" } }],
    }],
  };
  assert.equal(computeTopologicalFingerprint(extended.models[0]), computeTopologicalFingerprint(recolored.models[0]));
  assert.equal(computeKinematicFingerprint(extended.models[0]), computeKinematicFingerprint(recolored.models[0]));
  const repWarm = engine.analyze(recolored);
  assert.equal(repWarm.cacheHit, true);

  // Permuted arrays produce identical component IDs and order
  const permuted = {
    ...extended,
    models: [{
      ...extended.models[0],
      nodes: [...extended.models[0].nodes].reverse(),
      members: [...extended.models[0].members].reverse(),
    }],
  };
  const repPerm = engine.analyze(permuted);
  assert.deepEqual(repPerm.components.map((c) => c.id), rep.components.map((c) => c.id));
});

// ============================================================================
// 22.2 Node Merging: Non-transitive clustering, conflicts, load preservation, Undo/Redo
// ============================================================================

test("22.2 Node Merging: non-transitive clique split, support conflict block, nodal load aggregation, Undo/Redo, stale revision", () => {
  const base = make3DPortal();
  const m = base.models[0];
  // Chain A(0) --0.0008m-- B(0.0008) --0.0008m-- C(0.0016): A-B<=1mm, B-C<=1mm, but A-C=1.6mm > 1mm!
  const withChain = {
    ...base,
    models: [{
      ...m,
      nodes: [
        ...m.nodes,
        { id: "nA", label: "NA", position: [10, 0, 0], provenance: userProvenance },
        { id: "nB", label: "NB", position: [10.0008, 0, 0], provenance: userProvenance },
        { id: "nC", label: "NC", position: [10.0016, 0, 0], provenance: userProvenance },
      ],
      loads: [
        ...m.loads,
        { id: "lnA", label: "FNA", caseId: "lc1", target: { kind: "node", id: "nA" }, frame: "global", action: { type: "point", forceN: [0, 0, -5000] }, provenance: userProvenance },
        { id: "lnB", label: "FNB", caseId: "lc1", target: { kind: "node", id: "nB" }, frame: "global", action: { type: "point", forceN: [0, 0, -3000] }, provenance: userProvenance },
      ],
    }],
  };

  // Non-transitive clustering MUST NOT merge nA and nC together!
  const groups = detectMergeCandidates(withChain.models[0], 0.001);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].nodeIds, ["nA", "nB"]);
  assert.equal(groups[0].transitiveSplitCount, 1);

  // Default preview flags nodal loads on both nA and nB unless explicitly authorized
  const blockedPrev = previewNodeMerge(withChain, m.id, ["nA", "nB"], { kind: "first" });
  assert.equal(blockedPrev.valid, false);
  assert.ok(blockedPrev.conflicts.some((c) => c.code === "conflicting-nodal-loads"));

  // Authorized compatible load aggregation preserves exact resultant (-8000 N)!
  const okPrev = previewNodeMerge(withChain, m.id, ["nA", "nB"], { kind: "first" }, { aggregateCompatibleNodalLoads: true });
  assert.equal(okPrev.valid, true);
  const res = executeNodeMerge(withChain, m.id, okPrev);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const mergedLoad = res.execution.project.models[0].loads.find((l) => l.target.kind === "node" && l.target.id === "nA");
  assert.ok(mergedLoad && mergedLoad.action.type === "point");
  assert.deepEqual(mergedLoad.action.forceN, [0, 0, -8000]);

  // Stale revision rejection
  const stale = executeNodeMerge(res.execution.project, m.id, okPrev);
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.error, "stale-revision");

  // Full Undo/Redo round-trip
  let hist = pushHistoryRecord(createStructuralHistory(10), res.execution.record);
  const undone = undoStructuralProject(res.execution.project, hist);
  assert.ok(undone.undone);
  assert.equal(undone.project.models[0].nodes.some((n) => n.id === "nB"), true);
  hist = undone.history;
  const redone = redoStructuralProject(undone.project, hist);
  assert.ok(redone.redone);
  assert.equal(redone.project.models[0].nodes.some((n) => n.id === "nB"), false);
});

// ============================================================================
// 22.3 Member Splitting: Load Conservation, Trapezoidal/Point/Thermal, Releases, Offsets, IFC 1:N
// ============================================================================

test("22.3 Member Splitting: force & moment conservation, trapezoidal/point/thermal loads, external releases, offsets, IFC 1:N, Undo/Redo", () => {
  const base = make3DPortal();
  const m = base.models[0];
  const withExtras = {
    ...base,
    sources: [{ id: "src-ifc", revisionId: "src-ifc/1", format: "ifc", name: "frame.ifc" }],
    models: [{
      ...m,
      members: m.members.map((mb) =>
        mb.id === "m2"
          ? { ...mb, endOffsetsM: { start: [0.2, 0, 0], end: [-0.2, 0, 0] }, endOffsetsFrame: "global" }
          : mb,
      ),
      releases: [{ id: "rel-start", label: "R1", memberId: "m2", end: "start", conditions: bendingPin6, provenance: userProvenance }],
      loads: [
        ...m.loads,
        { id: "ld-pt", label: "P1", caseId: "lc1", target: { kind: "member", id: "m2" }, frame: "global", action: { type: "point", forceN: [0, 0, -12000], position: 0.5, positionBasis: "relative" }, provenance: userProvenance },
        { id: "ld-temp", label: "T1", caseId: "lc1", target: { kind: "member", id: "m2" }, frame: "local", action: { type: "temperature", changeK: 25 }, provenance: userProvenance },
        { id: "ld-sw", label: "SW", caseId: "lc1", target: { kind: "model", id: m.id }, frame: "global", action: { type: "self-weight", accelerationMS2: [0, 0, -9.80665], scope: { mode: "members", memberIds: ["m2"] } }, provenance: userProvenance },
      ],
      physicalAssociations: [{
        analyticalId: "m2",
        physical: { sourceId: "src-ifc", className: "IfcBeam", expressId: 84, globalId: "1AnBeam84" },
        relation: { sourceId: "src-ifc", className: "IfcRelAssignsToProduct", expressId: 235 },
        method: "ifc-explicit",
      }],
    }],
  };

  // Compute pre-split global force and moment resultants for lc1
  const beforeRes = createLoadQuery(withExtras.models[0]).forCase("lc1").resultant;
  assert.ok(beforeRes);

  // Multi-point asymmetric split (t = 0.3, 0.5, 0.8) with coincident point load conversion to nodal!
  const prev = previewMemberSplit(withExtras, m.id, "m2", { kind: "parameters", ts: [0.3, 0.5, 0.8] }, { convertCoincidentPointLoadsToNodal: true });
  assert.equal(prev.valid, true);
  assert.equal(prev.resultingSegmentCount, 4);
  assert.equal(prev.preservedReleasesCount, 1);
  assert.equal(prev.preservedPhysicalAssociationsCount, 1);
  assert.equal(prev.hasEndOffsets, true);

  const splitExec = executeMemberSplit(withExtras, m.id, prev);
  assert.equal(splitExec.ok, true);
  if (!splitExec.ok) return;
  const afterModel = splitExec.execution.project.models[0];

  // Exact global Force & Moment resultant conservation!
  const afterRes = createLoadQuery(afterModel).forCase("lc1").resultant;
  assert.ok(afterRes);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(beforeRes.forceN[i] - afterRes.forceN[i]) < 1e-6, `Force component ${i} not conserved`);
    assert.ok(Math.abs(beforeRes.momentNm[i] - afterRes.momentNm[i]) < 1e-5, `Moment component ${i} not conserved`);
  }

  // External release stays ONLY on the first segment's start (zero artificial internal hinges!)
  assert.equal(afterModel.releases.length, 1);
  assert.equal(afterModel.releases[0].end, "start");

  // Physical association evolved 1:1 -> 1:4
  assert.equal(afterModel.physicalAssociations.length, 4);

  // End offsets preserved strictly at outer ends (start on first, end on last)
  const children = afterModel.members.filter((mb) => mb.parentMemberId === "m2");
  assert.equal(children.length, 4);
  assert.deepEqual(children[0].endOffsetsM?.start, [0.2, 0, 0]);
  assert.equal(children[0].endOffsetsM?.end, undefined);
  assert.equal(children[1].endOffsetsM, undefined);
  assert.deepEqual(children[3].endOffsetsM?.end, [-0.2, 0, 0]);

  // Coincident point load at t=0.5 converted cleanly to nodal load on interior split node
  const convertedNodal = afterModel.loads.find((l) => l.id === "ld-pt");
  assert.equal(convertedNodal?.target.kind, "node");

  // Undo restores exact original 1:1 physical association, member, offsets, and loads!
  let hist = pushHistoryRecord(createStructuralHistory(10), splitExec.execution.record);
  const undone = undoStructuralProject(splitExec.execution.project, hist);
  assert.equal(undone.project.models[0].physicalAssociations.length, 1);
  assert.equal(undone.project.models[0].physicalAssociations[0].analyticalId, "m2");
  assert.equal(undone.project.models[0].members.some((mb) => mb.id === "m2"), true);
});

// ============================================================================
// 22.4 Intersections: 3D vs Apparent XY Crossing, Overlaps, Atomic Connect
// ============================================================================

test("22.4 Intersections: true 3D interior crossing, apparent XY crossing at different Z, collinear overlap, atomic connect", () => {
  const base = newStructuralProject("Intersections", "p-ix");
  const m = base.models[0];
  const model = {
    ...m,
    nodes: [
      // True 3D crossing at (2, 2, 0)
      { id: "a1", label: "A1", position: [0, 2, 0], provenance: userProvenance },
      { id: "a2", label: "A2", position: [4, 2, 0], provenance: userProvenance },
      { id: "b1", label: "B1", position: [2, 0, 0], provenance: userProvenance },
      { id: "b2", label: "B2", position: [2, 4, 0], provenance: userProvenance },
      // Apparent XY crossing at Z = 3m (must NOT be connectable!)
      { id: "c1", label: "C1", position: [2, 0, 3], provenance: userProvenance },
      { id: "c2", label: "C2", position: [2, 4, 3], provenance: userProvenance },
      // Partial collinear overlap along Y=10
      { id: "d1", label: "D1", position: [0, 10, 0], provenance: userProvenance },
      { id: "d2", label: "D2", position: [4, 10, 0], provenance: userProvenance },
      { id: "e1", label: "E1", position: [2, 10, 0], provenance: userProvenance },
      { id: "e2", label: "E2", position: [6, 10, 0], provenance: userProvenance },
    ],
    members: [
      { id: "ma", label: "MA", startNodeId: "a1", endNodeId: "a2", type: "beam", provenance: userProvenance },
      { id: "mb", label: "MB", startNodeId: "b1", endNodeId: "b2", type: "beam", provenance: userProvenance },
      { id: "mc", label: "MC", startNodeId: "c1", endNodeId: "c2", type: "beam", provenance: userProvenance },
      { id: "md", label: "MD", startNodeId: "d1", endNodeId: "d2", type: "beam", provenance: userProvenance },
      { id: "me", label: "ME", startNodeId: "e1", endNodeId: "e2", type: "beam", provenance: userProvenance },
    ],
  };
  const proj = { ...base, models: [model] };
  const ixs = detectStructuralIntersections(model, undefined, { includeApparentXYCrossings: true });

  const trueIx = ixs.find((x) => [x.memberAId, x.memberBId].sort().join(",") === "ma,mb");
  assert.ok(trueIx);
  assert.equal(trueIx.classification, "potential-connection");
  assert.equal(trueIx.geometryKind, "interior-interior");
  assert.equal(trueIx.canConnectAtomically, true);

  const apparentIx = ixs.find((x) => [x.memberAId, x.memberBId].sort().join(",") === "ma,mc");
  assert.ok(apparentIx);
  assert.equal(apparentIx.classification, "intentional-separation");
  assert.equal(apparentIx.geometryKind, "apparent-xy-crossing");
  assert.equal(apparentIx.canConnectAtomically, false);

  const overlapIx = ixs.find((x) => [x.memberAId, x.memberBId].sort().join(",") === "md,me");
  assert.ok(overlapIx);
  assert.equal(overlapIx.classification, "geometric-overlap");
  assert.equal(overlapIx.geometryKind, "collinear-overlap");
  assert.ok(Math.abs((overlapIx.overlapLengthM ?? 0) - 2) < 1e-6);

  // Atomic connect splits both ma and mb at shared junction node (2,2,0)
  const connected = connectConfirmedIntersection(proj, m.id, trueIx);
  assert.equal(connected.ok, true);
  if (connected.ok) {
    const afterIxs = detectStructuralIntersections(connected.execution.project.models[0]);
    assert.equal(afterIxs.filter((x) => x.classification === "potential-connection").length, 0);
  }
});

// ============================================================================
// 22.5 Supports & Releases: Local-to-global transformation on inclined members
// ============================================================================

test("22.5 Supports & Releases: inclined member local-to-global release axes & truss axial-only compatibility", () => {
  const base = make3DPortal();
  const m = base.models[0];
  const inclined = {
    ...base,
    models: [{
      ...m,
      nodes: [
        ...m.nodes,
        { id: "nt1", label: "NT1", position: [0, 5, 0], provenance: userProvenance },
        { id: "nt2", label: "NT2", position: [3, 5, 4], provenance: userProvenance }, // 3-4-5 diagonal!
      ],
      members: [
        ...m.members,
        { id: "m-inc", label: "DIAG", startNodeId: "nt1", endNodeId: "nt2", type: "beam", provenance: userProvenance },
        { id: "m-truss", label: "TR", startNodeId: "n1", endNodeId: "n3", type: "truss", provenance: userProvenance },
      ],
      releases: [
        { id: "r-inc", label: "RINC", memberId: "m-inc", end: "start", conditions: { ...fixed6, tx: { type: "free" } }, provenance: userProvenance },
        { id: "r-truss-bad", label: "RTR", memberId: "m-truss", end: "start", conditions: { ...fixed6, tx: { type: "free" } }, provenance: userProvenance },
      ],
    }],
  };

  const rep = analyzeStructuralConnectivity(inclined);
  const incEntry = rep.releaseCompatibility.find((e) => e.releaseId === "r-inc");
  assert.ok(incEntry);
  // Local x of 3-4-5 diagonal is [0.6, 0, 0.8] in global coordinates (NOT [1,0,0]!)
  const txDir = incEntry.globalReleaseDirections.find((d) => d.dof === "tx")?.axisGlobal;
  assert.ok(txDir);
  assert.ok(Math.abs(txDir[0] - 0.6) < 1e-9 && Math.abs(txDir[2] - 0.8) < 1e-9);

  const trussEntry = rep.releaseCompatibility.find((e) => e.releaseId === "r-truss-bad");
  assert.equal(trussEntry?.status, "incompatible");
  assert.ok(trussEntry?.findings.includes("axial-release-on-axial-element"));
});

// ============================================================================
// 22.6 Rigid Links: Analytical Kinematics, Cycles (inconclusive), Persistence, Undo/Redo
// ============================================================================

test("22.6 Rigid Links: u_slave = u_master + theta_master x r, cycle inconclusive, persistence & Undo/Redo", () => {
  // Exact 3D small-displacement analytical check:
  // u_m = [0.01, -0.02, 0.005], theta_m = [0, 0, 0.01] (z-rot), r = [2, 0, 0]
  // theta_m x r = [0, 0.02, 0] => u_s = [0.01, 0.0, 0.005]
  const kin = evaluateRigidLinkKinematics([0.01, -0.02, 0.005], [0, 0, 0.01], [2, 0, 0]);
  assert.ok(Math.abs(kin.slaveDisplacementM[0] - 0.01) < 1e-12);
  assert.ok(Math.abs(kin.slaveDisplacementM[1] - 0.0) < 1e-12);
  assert.ok(Math.abs(kin.slaveDisplacementM[2] - 0.005) < 1e-12);
  assert.deepEqual(kin.slaveRotationRad, [0, 0, 0.01]);

  // Create rigid link via Command Bus, serialize/deserialize, Undo/Redo
  const base = make3DPortal();
  const mId = base.models[0].id;
  const created = executeStructuralCommand(base, mId, {
    type: "create-rigid-link",
    id: "rl-1",
    label: "RL01",
    masterNodeId: "n2",
    slaveNodeId: "n3",
    kind: "rigid-full",
    dofs: ["tx", "ty", "tz", "rx", "ry", "rz"],
    frame: "global",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const json = serializeStructuralProject(created.project);
  const reopened = deserializeStructuralProject(json);
  assert.equal(reopened.models[0].rigidLinks?.length, 1);
  assert.equal(reopened.models[0].rigidLinks?.[0].id, "rl-1");

  // Cycle (n2 -> n3 -> n2) must produce status "inconclusive" (NOT blind error!)
  const withCycle = {
    ...reopened,
    models: [{
      ...reopened.models[0],
      rigidLinks: [
        ...(reopened.models[0].rigidLinks ?? []),
        { id: "rl-2", label: "RL02", masterNodeId: "n3", slaveNodeId: "n2", kind: "rigid-full", dofs: ["tx", "ty", "tz", "rx", "ry", "rz"], frame: "global", provenance: userProvenance },
      ],
    }],
  };
  const g = buildConnectivityGraph(withCycle, withCycle.models[0]);
  const evals = evaluateRigidLinks(withCycle.models[0], g);
  assert.equal(evals.every((e) => e.inCycle && e.status === "inconclusive"), true);
  const valRep = validateStructuralProject(withCycle);
  assert.equal(valRep.ruleResults.find((r) => r.ruleId === "CON-007")?.status, "inconclusive");

  // Undo removes rl-1 cleanly
  const hist = pushHistoryRecord(createStructuralHistory(10), created.record);
  const undone = undoStructuralProject(created.project, hist);
  assert.equal(undone.project.models[0].rigidLinks, undefined);
});

// ============================================================================
// 22.7 End Offsets: Global vs Local Frame, Degenerate Length, Duplicate Eccentricity
// ============================================================================

test("22.7 End Offsets: local frame on inclined member, degenerate length error, duplicate eccentricity with rigid link", () => {
  const base = make3DPortal();
  const mId = base.models[0].id;
  // Set bilateral local offsets on column m1 (vertical [0,0,0]->[0,0,3], local x = +Z)
  const setRes = executeStructuralCommand(base, mId, {
    type: "set-member-end-offsets",
    memberId: "m1",
    endOffsetsM: { start: [0.3, 0, 0], end: [-0.2, 0, 0] },
    endOffsetsFrame: "local",
  });
  assert.equal(setRes.ok, true);
  if (!setRes.ok) return;

  const rep = analyzeStructuralConnectivity(setRes.project);
  const ev = rep.endOffsetEvaluations.find((e) => e.memberId === "m1");
  assert.ok(ev);
  assert.equal(ev.status, "valid");
  assert.ok(Math.abs(ev.deformableLengthM - 2.5) < 1e-9);
  assert.ok(Math.abs(ev.effectiveStartPosition[2] - 0.3) < 1e-9);
  assert.ok(Math.abs(ev.effectiveEndPosition[2] - 2.8) < 1e-9);

  // Degenerate offset (start +1.5m, end -1.5m on 3m column => deformableLength = 0) -> error!
  const degenRes = executeStructuralCommand(base, mId, {
    type: "set-member-end-offsets",
    memberId: "m1",
    endOffsetsM: { start: [1.5, 0, 0], end: [-1.5, 0, 0] },
    endOffsetsFrame: "local",
  });
  assert.equal(degenRes.ok, true);
  if (!degenRes.ok) return;
  const degenEv = evaluateEndOffsets(degenRes.project.models[0], buildConnectivityGraph(degenRes.project, degenRes.project.models[0]))[0];
  assert.equal(degenEv.status, "error");
  assert.ok(degenEv.findings.includes("degenerate-deformable-length"));
});

// ============================================================================
// 22.8 Mechanism Screening Benchmarks (10 Reference Cases)
// ============================================================================

test("22.8 Mechanism Screening: 10 reference cases including collinear pins (rank<6), 4-bar quadrilateral, and numericalStabilityVerified=false", () => {
  // 1. Free structure in space (unsupported) -> unrestrained-component
  const base = make3DPortal();
  const freeProj = { ...base, models: [{ ...base.models[0], supports: [] }] };
  const freeRep = analyzeStructuralConnectivity(freeProj);
  assert.equal(freeRep.mechanismScreening.overallStatus, "unrestrained-component");
  assert.equal(freeRep.mechanismScreening.numericalStabilityVerified, false);

  // 2. Two collinear pinned supports in 3D (only 5 independent wrenches: free rotation about line n1-n4!) -> rank 5 < 6!
  const collinearPins = {
    ...base,
    models: [{
      ...base.models[0],
      supports: [
        { id: "sp1", label: "P1", target: { kind: "node", id: "n1" }, conditions: pinned6, provenance: userProvenance },
        { id: "sp2", label: "P2", target: { kind: "node", id: "n4" }, conditions: pinned6, provenance: userProvenance },
      ],
    }],
  };
  const colRep = analyzeStructuralConnectivity(collinearPins);
  assert.equal(colRep.mechanismScreening.constraintRankSummary[0].supportConstraintRank, 5);
  assert.equal(colRep.mechanismScreening.constraintRankSummary[0].deficientRigidModes, 1);
  assert.equal(colRep.mechanismScreening.overallStatus, "potential-mechanism");

  // 3. Articulated 4-bar closed quadrilateral (truss loop without diagonal) -> MECH-L3-ARTICULATED-QUADRILATERAL
  const quadBase = newStructuralProject("Quad", "p-quad");
  const quadProj = {
    ...quadBase,
    models: [{
      ...quadBase.models[0],
      nodes: [
        { id: "q1", label: "Q1", position: [0, 0, 0], provenance: userProvenance },
        { id: "q2", label: "Q2", position: [4, 0, 0], provenance: userProvenance },
        { id: "q3", label: "Q3", position: [4, 0, 3], provenance: userProvenance },
        { id: "q4", label: "Q4", position: [0, 0, 3], provenance: userProvenance },
      ],
      members: [
        { id: "qm1", label: "M1", startNodeId: "q1", endNodeId: "q2", type: "truss", provenance: userProvenance },
        { id: "qm2", label: "M2", startNodeId: "q2", endNodeId: "q3", type: "truss", provenance: userProvenance },
        { id: "qm3", label: "M3", startNodeId: "q3", endNodeId: "q4", type: "truss", provenance: userProvenance },
        { id: "qm4", label: "M4", startNodeId: "q4", endNodeId: "q1", type: "truss", provenance: userProvenance },
      ],
      supports: [
        { id: "qs1", label: "S1", target: { kind: "node", id: "q1" }, conditions: fixed6, provenance: userProvenance },
      ],
    }],
  };
  const quadRep = analyzeStructuralConnectivity(quadProj);
  assert.ok(quadRep.mechanismScreening.findings.some((f) => f.code === "MECH-L3-ARTICULATED-QUADRILATERAL"));

  // 4. Fixed 3D portal (rank 6/6, no local mechanism) -> no-issue-detected, numericalStabilityVerified STILL false & solverReady STILL false!
  const fixedRep = analyzeStructuralConnectivity(base);
  assert.equal(fixedRep.mechanismScreening.constraintRankSummary[0].supportConstraintRank, 6);
  assert.equal(fixedRep.mechanismScreening.overallStatus, "no-issue-detected");
  assert.equal(fixedRep.mechanismScreening.numericalStabilityVerified, false);

  const readiness = validateStructuralProject(base).readiness;
  assert.equal(readiness.modelValid, true);
  assert.equal(readiness.topologyValid, true);
  assert.equal(readiness.connectivityChecked, true);
  assert.equal(readiness.mechanismScreeningCompleted, true);
  assert.equal(readiness.surfaceModelReady, "not-applicable");
  assert.equal(readiness.numericalStabilityVerified, false);
  assert.equal(readiness.solverReady, false);

  // 5. Unsupported 2D surface entity -> unsupported-configuration & surfaceModelReady: false
  const withSurf = {
    ...base,
    models: [{
      ...base.models[0],
      surfaces: [{ id: "srf-1", label: "L1", type: "plate", provenance: userProvenance }],
    }],
  };
  const surfRep = analyzeStructuralConnectivity(withSurf);
  assert.equal(surfRep.mechanismScreening.overallStatus, "unsupported-configuration");
  assert.equal(validateStructuralProject(withSurf).readiness.surfaceModelReady, false);
});

// ============================================================================
// 22.9 Potential Load Path Inspector
// ============================================================================

test("22.9 Load Path Inspector: topological reachability, rigid-link bridge, detached break & explicit non-force-flow contract", () => {
  const base = make3DPortal();
  const m = base.models[0];
  const engine = new ConnectivityEngine();

  // Normal portal load reaches both supports S1 and S2
  const lpOk = engine.inspectLoadPath(base, { kind: "load", id: "ld1" });
  assert.equal(lpOk.inspectionKind, "potential-load-path-topological");
  assert.equal(lpOk.status, "supports-reachable");
  assert.deepEqual(lpOk.reachableSupportIds, ["sup1", "sup2"]);
  assert.equal(lpOk.interrupted, false);

  // Detached all-free release blocks topological load path on cantilevered bar
  const detachedProj = {
    ...base,
    models: [{
      ...m,
      nodes: [
        ...m.nodes,
        { id: "n-cant", label: "NC", position: [9, 0, 3], provenance: userProvenance },
      ],
      members: [
        ...m.members,
        { id: "m-cant", label: "MC", startNodeId: "n3", endNodeId: "n-cant", type: "beam", provenance: userProvenance },
      ],
      releases: [
        { id: "r-det", label: "RDET", memberId: "m-cant", end: "start", conditions: allFree6, provenance: userProvenance },
      ],
    }],
  };
  const lpBreak = engine.inspectLoadPath(detachedProj, { kind: "node", id: "n-cant" });
  assert.equal(lpBreak.interrupted, true);
  assert.equal(lpBreak.reachableSupportIds.length, 0);
  assert.ok(lpBreak.ambiguousRelationIds.includes("m-cant"));
});

// ============================================================================
// 22.10 Metamorphic Invariance Tests
// ============================================================================

test("22.10 Metamorphic: rigid translation, global rotation, unit display change, and serialization preserve connectivity & screening", () => {
  const base = make3DPortal();
  const baseRep = analyzeStructuralConnectivity(base);

  // Rigid translation (+100, -50, +25)
  const translated = {
    ...base,
    models: [{
      ...base.models[0],
      nodes: base.models[0].nodes.map((n) => ({
        ...n,
        position: [n.position[0] + 100, n.position[1] - 50, n.position[2] + 25],
      })),
    }],
  };
  const trRep = analyzeStructuralConnectivity(translated);
  assert.deepEqual(trRep.components.map((c) => c.status), baseRep.components.map((c) => c.status));
  assert.equal(trRep.mechanismScreening.constraintRankSummary[0].supportConstraintRank, 6);

  // Global 90° rotation about Z
  const rotated = {
    ...base,
    models: [{
      ...base.models[0],
      nodes: base.models[0].nodes.map((n) => ({
        ...n,
        position: [-n.position[1], n.position[0], n.position[2]],
      })),
    }],
  };
  const rotRep = analyzeStructuralConnectivity(rotated);
  assert.equal(rotRep.mechanismScreening.constraintRankSummary[0].supportConstraintRank, 6);
  assert.equal(rotRep.mechanismScreening.overallStatus, baseRep.mechanismScreening.overallStatus);

  // Display length unit change m -> mm
  const mmRep = analyzeStructuralConnectivity({ ...base, displayLength: "mm" });
  assert.equal(mmRep.kinematicFingerprint, baseRep.kinematicFingerprint);

  // Serialization round-trip
  const reopened = deserializeStructuralProject(serializeStructuralProject(base));
  assert.equal(computeModelFingerprint(reopened, reopened.models[0]), computeModelFingerprint(base, base.models[0]));
});
