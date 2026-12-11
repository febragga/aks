import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { createStructuralHistory, pushHistoryRecord, redoStructuralProject, undoStructuralProject } from "../src/lib/aks/structural/history.ts";
import { supportConditions, releaseConditions } from "../src/lib/aks/structural/supports/conditions.ts";
import { rotatePointAroundAxis, add } from "../src/lib/aks/structural/geometry.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import {
  applyValidationFix,
  computeModelFingerprint,
  createDefaultValidationRegistry,
  filterValidationIssues,
  validateStructuralProject,
  ValidationEngine,
} from "../src/lib/aks/structural/validation/index.ts";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

function makeValidPortalProject() {
  const project = structuralExample("portal", "Portal V0.4", true, true);
  const model = project.models[0];
  const baseNodes = model.nodes.filter((n) => n.position[2] === 0);
  const supports = baseNodes.map((n, i) => ({
    id: `sup-${i + 1}`,
    label: `S${i + 1}`,
    provenance: userProvenance,
    target: { kind: "node", id: n.id },
    conditions: supportConditions("fixed"),
    preset: "fixed",
  }));
  const loadCase = { id: "lc-dead", label: "G", provenance: userProvenance, category: "dead" };
  const nodalLoad = {
    id: "ld-1",
    label: "F1",
    provenance: userProvenance,
    caseId: "lc-dead",
    target: { kind: "node", id: model.nodes[model.nodes.length - 1].id },
    frame: "global",
    action: { type: "point", forceN: [0, 0, -10_000] },
  };
  const combo = {
    id: "cmb-1",
    label: "1.4G",
    provenance: userProvenance,
    factors: [{ caseId: "lc-dead", factor: 1.4 }],
    method: "linear-superposition",
    limitState: "uls",
  };
  return {
    ...project,
    models: [{ ...model, supports, loadCases: [loadCase], loads: [nodalLoad], combinations: [combo] }],
  };
}

// ============================================================================
// 18.1 Geometry Tests (GEO-001 .. GEO-010)
// ============================================================================

test("18.1 Geometry: valid model passes mandatory checks; invalid coords, coincident nodes, zero/short/dup/overlap/crossing/frame/scale detected", () => {
  const valid = makeValidPortalProject();
  const validReport = validateStructuralProject(valid);
  assert.equal(validReport.counts.errors, 0);
  assert.equal(validReport.readiness.geometryValid, true);
  assert.equal(validReport.readiness.modelValid, true);
  assert.equal(validReport.readiness.solverReady, false);
  assert.equal(validReport.readiness.analysisReady, false);

  // GEO-001: NaN, Infinity, out-of-range
  const badCoord = newStructuralProject("BadCoords");
  const m0 = badCoord.models[0];
  badCoord.models = [{
    ...m0,
    nodes: [
      { id: "n1", label: "N1", provenance: userProvenance, position: [NaN, 0, 0] },
      { id: "n2", label: "N2", provenance: userProvenance, position: [Infinity, 0, 0] },
      { id: "n3", label: "N3", provenance: userProvenance, position: [2e7, 0, 0] },
    ],
  }];
  const rCoord = validateStructuralProject(badCoord);
  assert.equal(rCoord.issues.filter((i) => i.ruleId === "GEO-001").length, 3);
  assert.equal(rCoord.readiness.geometryValid, false);

  // GEO-002: coincident & near-tolerance nodes (never auto-merged)
  const coinc = newStructuralProject("Coincident");
  coinc.models = [{
    ...coinc.models[0],
    nodes: [
      { id: "n1", label: "N1", provenance: userProvenance, position: [0, 0, 0] },
      { id: "n2", label: "N2", provenance: userProvenance, position: [5e-5, 0, 0] },
      { id: "n3", label: "N3", provenance: userProvenance, position: [1, 0, 0] },
    ],
  }];
  const rCoinc = validateStructuralProject(coinc);
  const g002 = rCoinc.issues.filter((i) => i.ruleId === "GEO-002");
  assert.equal(g002.length, 1);
  assert.equal(g002[0].fix, undefined);
  assert.equal(g002[0].fixSafety, "engineering-decision");

  // GEO-003 (zero-length / self-loop), GEO-004 (short), GEO-005 (duplicate & inverted), GEO-006 (overlap), GEO-007 (unconnected crossing & T-junction), GEO-008 (local frame)
  const geomProj = newStructuralProject("GeomIssues");
  geomProj.models = [{
    ...geomProj.models[0],
    nodes: [
      { id: "n1", label: "N1", provenance: userProvenance, position: [0, 0, 0] },
      { id: "n2", label: "N2", provenance: userProvenance, position: [4, 0, 0] },
      { id: "n3", label: "N3", provenance: userProvenance, position: [0.02, 0, 0] }, // 20 mm -> short
      { id: "n4", label: "N4", provenance: userProvenance, position: [2, 0, 0] },    // on interior of n1-n2
      { id: "n5", label: "N5", provenance: userProvenance, position: [2, -2, 0] },
      { id: "n6", label: "N6", provenance: userProvenance, position: [2, 2, 0] },
      { id: "n7", label: "N7", provenance: userProvenance, position: [1, 0, 0] },
      { id: "n8", label: "N8", provenance: userProvenance, position: [3, 0, 0] },
    ],
    members: [
      { id: "m-zero", label: "M0", provenance: userProvenance, startNodeId: "n1", endNodeId: "n1", type: "beam" },
      { id: "m-short", label: "MS", provenance: userProvenance, startNodeId: "n1", endNodeId: "n3", type: "beam" },
      { id: "m-base", label: "M1", provenance: userProvenance, startNodeId: "n1", endNodeId: "n2", type: "beam" },
      { id: "m-dup", label: "M2", provenance: userProvenance, startNodeId: "n1", endNodeId: "n2", type: "beam" },
      { id: "m-inv", label: "M3", provenance: userProvenance, startNodeId: "n2", endNodeId: "n1", type: "beam" },
      { id: "m-over", label: "M4", provenance: userProvenance, startNodeId: "n7", endNodeId: "n8", type: "beam" },
      { id: "m-cross", label: "M5", provenance: userProvenance, startNodeId: "n5", endNodeId: "n6", type: "beam", rollRad: NaN },
    ],
  }];
  const rGeom = validateStructuralProject(geomProj);
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-003" && i.entityIds.includes("m-zero")));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-004" && i.entityIds.includes("m-short")));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-005" && i.entityIds.includes("m-dup") && i.fix?.safety === "safe-deterministic"));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-005" && i.entityIds.includes("m-inv") && i.messageKey === "issue.GEO-005.inverted"));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-006" && i.entityIds.includes("m-over")));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-007" && i.messageKey === "issue.GEO-007.crossing"));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-007" && i.messageKey === "issue.GEO-007.nodeOnMember" && i.entityIds.includes("n4")));
  assert.ok(rGeom.issues.some((i) => i.ruleId === "GEO-008" && i.entityIds.includes("m-cross")));

  // Connected intersection produces NO GEO-007
  const connected = newStructuralProject("ConnectedX");
  connected.models = [{
    ...connected.models[0],
    nodes: [
      { id: "c", label: "C", provenance: userProvenance, position: [0, 0, 0] },
      { id: "a", label: "A", provenance: userProvenance, position: [-2, 0, 0] },
      { id: "b", label: "B", provenance: userProvenance, position: [2, 0, 0] },
      { id: "d", label: "D", provenance: userProvenance, position: [0, -2, 0] },
      { id: "e", label: "E", provenance: userProvenance, position: [0, 2, 0] },
    ],
    members: [
      { id: "m1", label: "M1", provenance: userProvenance, startNodeId: "a", endNodeId: "c", type: "beam" },
      { id: "m2", label: "M2", provenance: userProvenance, startNodeId: "c", endNodeId: "b", type: "beam" },
      { id: "m3", label: "M3", provenance: userProvenance, startNodeId: "d", endNodeId: "c", type: "beam" },
      { id: "m4", label: "M4", provenance: userProvenance, startNodeId: "c", endNodeId: "e", type: "beam" },
    ],
  }];
  assert.equal(validateStructuralProject(connected).issues.filter((i) => i.ruleId === "GEO-007").length, 0);

  // GEO-010: scale consistency (mm imported as m)
  const huge = newStructuralProject("ScaleMismatch");
  huge.models = [{
    ...huge.models[0],
    nodes: [
      { id: "n1", label: "N1", provenance: userProvenance, position: [0, 0, 0] },
      { id: "n2", label: "N2", provenance: userProvenance, position: [6000, 0, 0] },
    ],
    members: [{ id: "m1", label: "M1", provenance: userProvenance, startNodeId: "n1", endNodeId: "n2", type: "beam" }],
  }];
  assert.ok(validateStructuralProject(huge).issues.some((i) => i.ruleId === "GEO-010" && i.messageKey === "issue.GEO-010.tooLarge"));
});

// ============================================================================
// 18.2 Section Tests (SEC-001 .. SEC-006)
// ============================================================================

test("18.2 Sections: parametric/DXF validity, inertia tensor positive-definiteness, axial-only tolerance, invalid rotation", () => {
  const proj = newStructuralProject("Sections");
  const m = proj.models[0];
  proj.models = [{
    ...m,
    nodes: [
      { id: "n1", label: "N1", provenance: userProvenance, position: [0, 0, 0] },
      { id: "n2", label: "N2", provenance: userProvenance, position: [4, 0, 0] },
      { id: "n3", label: "N3", provenance: userProvenance, position: [4, 0, 3] },
    ],
    sections: [
      { id: "sec-rect", label: "R200x400", category: "parametric", provenance: userProvenance, definition: { family: "rectangle", dimensionsM: { b: 0.2, h: 0.4 } } },
      { id: "sec-circ", label: "D300", category: "parametric", provenance: userProvenance, definition: { family: "circle", dimensionsM: { d: 0.3 } } },
      { id: "sec-ipe", label: "IPE200", category: "parametric", provenance: userProvenance, definition: { family: "i", dimensionsM: { h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085 } } },
      {
        id: "sec-dxf-ok",
        label: "DXF-OK",
        category: "custom",
        provenance: { origin: "cad" },
        geometry: { outer: [[[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]]], holes: [], toleranceM: 1e-6 },
      },
      {
        id: "sec-dxf-bowtie",
        label: "DXF-SelfInt",
        category: "custom",
        provenance: { origin: "cad" },
        geometry: { outer: [[[0, 0], [0.2, 0.2], [0.2, 0], [0, 0.2]]], holes: [], toleranceM: 1e-6 },
      },
      {
        id: "sec-dxf-badhole",
        label: "DXF-BadHole",
        category: "custom",
        provenance: { origin: "cad" },
        geometry: {
          outer: [[[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]]],
          holes: [[[0.5, 0.5], [0.6, 0.5], [0.6, 0.6], [0.5, 0.6]]],
          toleranceM: 1e-6,
        },
      },
      {
        id: "sec-bad-tensor",
        label: "BadTensor",
        category: "ifc",
        provenance: { origin: "ifc-declared" },
        properties: { areaM2: 0.01, iyM4: 1e-4, izM4: 1e-4, iyzM4: 1.5e-4 },
      },
      {
        id: "sec-bad-area",
        label: "BadArea",
        category: "ifc",
        provenance: { origin: "ifc-declared" },
        properties: { areaM2: -0.02, iyM4: 1e-4, izM4: 1e-4 },
      },
    ],
    members: [
      // Axial truss member with DXF section lacking J -> MUST NOT trigger torsion error or warning!
      { id: "m-truss", label: "T1", provenance: userProvenance, startNodeId: "n1", endNodeId: "n2", type: "truss", sectionId: "sec-dxf-ok" },
      // Frame member with non-finite section rotation -> SEC-005 with safe fix
      { id: "m-beam", label: "B1", provenance: userProvenance, startNodeId: "n2", endNodeId: "n3", type: "beam", sectionId: "sec-rect", sectionRotationRad: NaN },
    ],
  }];
  const report = validateStructuralProject(proj);
  assert.ok(report.issues.some((i) => i.ruleId === "SEC-001" && i.entityIds.includes("sec-dxf-bowtie")));
  assert.ok(report.issues.some((i) => i.ruleId === "SEC-001" && i.entityIds.includes("sec-dxf-badhole")));
  assert.ok(report.issues.some((i) => i.ruleId === "SEC-002" && i.entityIds.includes("sec-bad-tensor") && i.messageKey === "issue.SEC-002.tensor"));
  assert.ok(report.issues.some((i) => i.ruleId === "SEC-002" && i.entityIds.includes("sec-bad-area") && i.messageKey === "issue.SEC-002.area"));
  assert.equal(report.issues.filter((i) => i.ruleId === "SEC-004" && i.entityIds.includes("m-truss")).length, 0);
  assert.ok(report.issues.some((i) => i.ruleId === "SEC-005" && i.entityIds.includes("m-beam") && i.fix?.safety === "safe-deterministic"));
  // Valid sections produce zero errors
  for (const okId of ["sec-rect", "sec-circ", "sec-ipe", "sec-dxf-ok"]) {
    assert.equal(report.issues.filter((i) => i.severity === "error" && i.entityIds.includes(okId)).length, 0);
  }
});

// ============================================================================
// 18.3 Material Tests (MAT-001 .. MAT-006)
// ============================================================================

test("18.3 Materials: valid, invalid E/nu, inconsistent isotropic G (skipped for orthotropic), density mismatch, assumed provenance, unsupported model", () => {
  const proj = newStructuralProject("Materials");
  proj.models = [{
    ...proj.models[0],
    materials: [
      { id: "mat-ok", label: "Steel", provenance: userProvenance, category: "steel", constitutiveModel: "linear-isotropic", elastic: { ePa: 210e9, poisson: 0.3, gPa: 210e9 / 2.6 }, densityKgM3: 7850 },
      { id: "mat-bad-e", label: "BadE", provenance: userProvenance, category: "steel", constitutiveModel: "linear-isotropic", elastic: { ePa: -10, poisson: 0.3 } },
      { id: "mat-bad-nu", label: "BadNu", provenance: userProvenance, category: "steel", constitutiveModel: "linear-isotropic", elastic: { ePa: 200e9, poisson: 0.6 } },
      { id: "mat-bad-g", label: "BadG", provenance: userProvenance, category: "steel", constitutiveModel: "linear-isotropic", elastic: { ePa: 200e9, poisson: 0.3, gPa: 120e9 } },
      { id: "mat-ortho", label: "TimberOrtho", provenance: userProvenance, category: "timber", constitutiveModel: "linear-orthotropic", elastic: { ePa: 12e9, poisson: 0.3, gPa: 0.7e9 } },
      { id: "mat-dens", label: "BadDens", provenance: userProvenance, category: "concrete", constitutiveModel: "linear-isotropic", elastic: { ePa: 30e9, poisson: 0.2 }, densityKgM3: 2500, unitWeightNPerM3: 40_000 },
      { id: "mat-assumed", label: "AssumedMat", provenance: { origin: "assumed" }, category: "generic", constitutiveModel: "linear-isotropic", elastic: { ePa: 25e9, poisson: 0.2 } },
    ],
  }];
  const report = validateStructuralProject(proj);
  assert.equal(report.issues.filter((i) => i.severity === "error" && i.entityIds.includes("mat-ok")).length, 0);
  assert.ok(report.issues.some((i) => i.ruleId === "MAT-001" && i.entityIds.includes("mat-bad-e")));
  assert.ok(report.issues.some((i) => i.ruleId === "MAT-001" && i.entityIds.includes("mat-bad-nu")));
  assert.ok(report.issues.some((i) => i.ruleId === "MAT-002" && i.entityIds.includes("mat-bad-g")));
  // Orthotropic material must NOT trigger MAT-002 isotropic relation check!
  assert.equal(report.issues.filter((i) => i.ruleId === "MAT-002" && i.entityIds.includes("mat-ortho")).length, 0);
  assert.ok(report.issues.some((i) => i.ruleId === "MAT-003" && i.entityIds.includes("mat-ortho")));
  assert.ok(report.issues.some((i) => i.ruleId === "MAT-004" && i.entityIds.includes("mat-dens")));
  assert.ok(report.issues.some((i) => i.ruleId === "MAT-006" && i.entityIds.includes("mat-assumed")));
});

// ============================================================================
// 18.4 Boundary Tests (BND-001 .. BND-006 & REF-004)
// ============================================================================

test("18.4 Boundaries: orphan support/release, conflicting & duplicate supports, incompatible release, both-ends-free release", () => {
  const proj = makeValidPortalProject();
  const m = proj.models[0];
  const memberId = m.members[0].id;
  const nodeId = m.nodes[0].id;
  proj.models = [{
    ...m,
    members: [
      ...m.members,
      { id: "m-cable", label: "C1", provenance: userProvenance, startNodeId: m.nodes[0].id, endNodeId: m.nodes[1].id, type: "cable" },
    ],
    supports: [
      ...m.supports,
      // Exact duplicate of sup-1
      { ...m.supports[0], id: "sup-dup", label: "S1-dup" },
      // Orphan support
      { id: "sup-orphan", label: "S-orph", provenance: userProvenance, target: { kind: "node", id: "missing-node" }, conditions: supportConditions("pinned") },
      // Invalid spring stiffness
      { id: "sup-badspring", label: "S-bad", provenance: userProvenance, target: { kind: "node", id: nodeId }, conditions: { ...supportConditions("free"), tz: { type: "spring", stiffness: -5 } } },
    ],
    releases: [
      { id: "rel-1", label: "R1", provenance: userProvenance, memberId, end: "start", conditions: releaseConditions("axial-slider") },
      { id: "rel-2", label: "R2", provenance: userProvenance, memberId, end: "end", conditions: releaseConditions("axial-slider") },
      { id: "rel-cable", label: "RC", provenance: userProvenance, memberId: "m-cable", end: "start", conditions: releaseConditions("pinned-bending") },
      { id: "rel-orphan", label: "RO", provenance: userProvenance, memberId: "no-member", end: "start", conditions: releaseConditions("pinned-bending") },
    ],
  }];
  const report = validateStructuralProject(proj);
  assert.ok(report.issues.some((i) => i.ruleId === "REF-004" && i.entityIds.includes("sup-orphan")));
  assert.ok(report.issues.some((i) => i.ruleId === "REF-004" && i.entityIds.includes("rel-orphan")));
  assert.ok(report.issues.some((i) => i.ruleId === "BND-001" && i.entityIds.includes("sup-badspring")));
  assert.ok(report.issues.some((i) => i.ruleId === "BND-003" && i.entityIds.includes("sup-dup") && i.fix?.safety === "safe-deterministic"));
  assert.ok(report.issues.some((i) => i.ruleId === "BND-004" && i.entityIds.includes("rel-cable")));
  assert.ok(report.issues.some((i) => i.ruleId === "BND-005" && i.entityIds.includes(memberId) && i.messageKey === "issue.BND-005.bothEndsFree"));
});

// ============================================================================
// 18.5 Load Tests (LOD-001 .. LOD-008 & REF-005/006)
// ============================================================================

test("18.5 Loads: valid loads, negative combination factors allowed, invalid magnitudes/intervals/cases, thermal missing alpha, self-weight overlap", () => {
  const proj = makeValidPortalProject();
  const m = proj.models[0];
  const memberId = m.members[0].id;
  // Remove thermalExpansionPerK from material for thermal test
  const matNoAlpha = { ...m.materials[0], thermalExpansionPerK: undefined };
  proj.models = [{
    ...m,
    materials: [matNoAlpha],
    loads: [
      ...m.loads,
      { id: "ld-nan", label: "L-NaN", provenance: userProvenance, caseId: "lc-dead", target: { kind: "node", id: m.nodes[0].id }, frame: "global", action: { type: "point", forceN: [NaN, 0, 0] } },
      { id: "ld-interval", label: "L-Int", provenance: userProvenance, caseId: "lc-dead", target: { kind: "member", id: memberId }, frame: "global", action: { type: "line", forceNPerM: [0, 0, -5000], startPosition: 0.8, endPosition: 0.2, positionBasis: "relative" } },
      { id: "ld-orphan", label: "L-Orph", provenance: userProvenance, caseId: "missing-case", target: { kind: "node", id: "missing-node" }, frame: "global", action: { type: "point", forceN: [0, 0, -1000] } },
      { id: "ld-therm", label: "L-Th", provenance: userProvenance, caseId: "lc-dead", target: { kind: "member", id: memberId }, frame: "local", action: { type: "temperature", changeK: 20 } },
      { id: "ld-sw1", label: "SW1", provenance: userProvenance, caseId: "lc-dead", target: { kind: "model", id: m.id }, frame: "global", action: { type: "self-weight", accelerationMS2: [0, 0, -9.80665] } },
      { id: "ld-sw2", label: "SW2", provenance: userProvenance, caseId: "lc-dead", target: { kind: "model", id: m.id }, frame: "global", action: { type: "self-weight", accelerationMS2: [0, 0, -9.80665] } },
    ],
    combinations: [
      // Negative factor is explicitly LEGITIMATE!
      { id: "cmb-neg", label: "Reverse", provenance: userProvenance, factors: [{ caseId: "lc-dead", factor: -0.9 }], method: "linear-superposition" },
      // Duplicate case in combination -> LOD-008 with safe fix
      { id: "cmb-dup", label: "DupCombo", provenance: userProvenance, factors: [{ caseId: "lc-dead", factor: 1.4 }, { caseId: "lc-dead", factor: 1.4 }], method: "linear-superposition" },
      // Nonexistent case -> REF-006
      { id: "cmb-missing", label: "MissCombo", provenance: userProvenance, factors: [{ caseId: "no-case", factor: 1.0 }], method: "linear-superposition" },
    ],
  }];
  const report = validateStructuralProject(proj);
  assert.ok(report.issues.some((i) => i.ruleId === "LOD-001" && i.entityIds.includes("ld-nan")));
  assert.ok(report.issues.some((i) => i.ruleId === "LOD-002" && i.entityIds.includes("ld-interval")));
  assert.ok(report.issues.some((i) => i.ruleId === "REF-005" && i.entityIds.includes("ld-orphan")));
  assert.ok(report.issues.some((i) => i.ruleId === "LOD-005" && i.entityIds.includes("ld-therm")));
  assert.ok(report.issues.some((i) => i.ruleId === "LOD-004" && i.messageKey === "issue.LOD-004.overlapCase"));
  assert.equal(report.issues.filter((i) => i.entityIds.includes("cmb-neg") && i.severity === "error").length, 0);
  assert.ok(report.issues.some((i) => i.ruleId === "LOD-008" && i.entityIds.includes("cmb-dup") && i.fix?.safety === "safe-deterministic"));
  assert.ok(report.issues.some((i) => i.ruleId === "REF-006" && i.entityIds.includes("cmb-missing")));
});

// ============================================================================
// 18.6 Transactional Fix, Undo/Redo, Outdated Revision & Persistence Tests
// ============================================================================

test("18.6 Transactions: authorized safe fix, stale-revision rejection, Undo/Redo round-trip, save/reopen persistence", () => {
  const base = makeValidPortalProject();
  const m = base.models[0];
  const withDup = {
    ...base,
    models: [{
      ...m,
      members: [...m.members, { ...m.members[0], id: "m-dup-exact", label: "M-DUP" }],
    }],
  };

  const engine = new ValidationEngine();
  const beforeReport = engine.validate(withDup);
  const dupIssue = beforeReport.issues.find((i) => i.ruleId === "GEO-005" && i.fix?.safety === "safe-deterministic");
  assert.ok(dupIssue?.fix);

  // Apply authorized fix via Command Bus
  const fixedRes = applyValidationFix(withDup, dupIssue.fix);
  assert.equal(fixedRes.ok, true);
  assert.equal(engine.isReportUpToDate(fixedRes.execution.project, m.id, beforeReport), false);

  // Stale revision fix must be rejected!
  const staleRes = applyValidationFix(fixedRes.execution.project, dupIssue.fix);
  assert.equal(staleRes.ok, false);
  if (!staleRes.ok) assert.equal(staleRes.error, "stale-revision");

  // Revalidate -> duplicate error/warning gone
  const afterReport = engine.validate(fixedRes.execution.project);
  assert.equal(afterReport.issues.filter((i) => i.ruleId === "GEO-005").length, 0);

  // Undo & Redo preserve full integrity
  let hist = pushHistoryRecord(createStructuralHistory(20), fixedRes.execution.record);
  const undone = undoStructuralProject(fixedRes.execution.project, hist);
  assert.ok(undone.undone);
  assert.equal(undone.project.models[0].members.some((x) => x.id === "m-dup-exact"), true);
  hist = undone.history;
  const redone = redoStructuralProject(undone.project, hist);
  assert.ok(redone.redone);
  assert.equal(redone.project.models[0].members.some((x) => x.id === "m-dup-exact"), false);

  // Save & reopen persistence (*.aks.json schemaVersion 1)
  const serialized = serializeStructuralProject(redone.project);
  const reopened = deserializeStructuralProject(serialized);
  assert.equal(computeModelFingerprint(redone.project, redone.project.models[0]), computeModelFingerprint(reopened, reopened.models[0]));
  assert.deepEqual(
    engine.validate(reopened).issues.map((i) => i.id),
    afterReport.issues.map((i) => i.id),
  );
});

// ============================================================================
// 18.7 Validation Engine: Registry, 2D Extensibility, Filtering, Incremental, Readiness
// ============================================================================

test("18.7 Engine: modular registry (2D surface rule extension), deterministic IDs, filtering, incremental & not-applicable/inconclusive states", () => {
  const registry = createDefaultValidationRegistry();
  // Verify architectural preparation for 2D elements (V0.4.2) without refactoring
  registry.register({
    id: "SRF-TEST-2D",
    category: "geometry",
    titleKey: "test.2d",
    descriptionKey: "test.2d",
    scope: "entity",
    applicableEntities: ["surface"],
    applicableDimensions: ["2d"],
    defaultSeverity: "info",
    mandatory: false,
    dependencies: [],
    isApplicable: (ctx) => ctx.model.surfaces.length > 0,
    evaluate: () => ({ status: "passed", issues: [], checkedCount: 1 }),
  });

  const engine = new ValidationEngine(registry);
  const proj = makeValidPortalProject();
  const r1 = engine.validate(proj);
  const r2 = engine.validate(proj);
  assert.deepEqual(r1.issues.map((i) => i.id), r2.issues.map((i) => i.id));
  assert.equal(r1.ruleResults.find((r) => r.ruleId === "SRF-TEST-2D")?.status, "not-applicable");
  assert.equal(r1.readiness.solverReady, false);

  // Scoped rule execution explicitly marks excluded rules as not-executed (never passed!)
  const partial = engine.validate(proj, { scope: { categories: ["geometry"] } });
  assert.ok(partial.counts.notExecutedRules > 0);
  assert.equal(partial.state, "inconclusive");
  assert.equal(partial.readiness.modelValid, false);

  // Incremental entity validation merges cleanly with previous report
  const inc = engine.validate(proj, { scope: { entityIds: [proj.models[0].nodes[0].id] }, previousReport: r1 });
  assert.equal(inc.incremental, true);

  // Filtering
  const filtered = filterValidationIssues(r1.issues, { severities: ["error"] });
  assert.equal(filtered.length, 0);
});

// ============================================================================
// 18.8 IFC Corpus Compatibility Tests
// ============================================================================

test("18.8 IFC Corpus: synthetic IFC samples validate without false errors on manual elements and preserve GlobalIds", async () => {
  const runtime = await import("web-ifc");
  const { defaultImportLimits } = await import("../src/lib/akg/import.ts");
  const { extractIfc } = await import("../src/lib/geogen/importers/ifc/extract.ts");
  const { indexIfc } = await import("../src/lib/geogen/importers/ifc/index.ts");

  const api = new runtime.IfcAPI();
  await api.Init();
  api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
  try {
    for (const sampleName of ["aks-structural-frame.ifc", "aks-analytical-frame.ifc", "aks-physical-frame.ifc"]) {
      const bytes = readFileSync(path.join(appDir, "public/samples", sampleName));
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const doc = extractIfc(api, runtime, ab, defaultImportLimits).document;
      const project = structuralProjectFromIfc(
        { ...doc, index: indexIfc(doc) },
        {
          name: sampleName,
          sha256: `test-${sampleName}`,
          hasPhysical: doc.parts.length > 0,
        },
      );
      const report = validateStructuralProject(project);
      assert.equal(report.readiness.solverReady, false);
      assert.equal(report.ruleResults.filter((rule) => rule.status === "inconclusive" && !rule.ruleId.startsWith("SRF-")).length, 0);
      for (const surface of project.models.flatMap(({ surfaces }) => surfaces).filter(({ confirmation }) => confirmation === "proposed")) {
        assert.ok(report.issues.some((issue) => issue.ruleId === "SRF-IFC-001" && issue.entityIds.includes(surface.id)));
      }
      // All entities retain referential integrity
      assert.equal(report.issues.filter((i) => i.category === "integrity" && i.severity === "error").length, 0);
      // GlobalIds preserved in source references for analytical sample
      if (sampleName === "aks-analytical-frame.ifc") {
        assert.ok(project.models[0].members.length >= 2);
        assert.ok(project.models[0].members.every((mem) => mem.provenance.references.some((r) => Boolean(r.globalId))));
        // Adding a manual analytical member without IFC origin must NOT produce an IFC error
        const manualMember = {
          ...project.models[0].members[0],
          id: "manual-beam-1",
          label: "M-MAN",
          provenance: { origin: "manual-model", confidence: "high", references: [], notes: [] },
        };
        const withManual = {
          ...project,
          models: [{ ...project.models[0], members: [...project.models[0].members, manualMember] }],
        };
        const manualReport = validateStructuralProject(withManual);
        assert.equal(
          manualReport.issues.filter((i) => i.category === "ifc" && i.severity === "error" && i.entityIds.includes("manual-beam-1")).length,
          0,
        );
      }
    }
  } finally {
    api.Dispose();
  }
});

// ============================================================================
// 18.9 Metamorphic Invariance Tests
// ============================================================================

test("18.9 Metamorphic: rigid translation, global rotation, unit display change, and entity permutation preserve diagnostics", () => {
  const base = makeValidPortalProject();
  const baseReport = validateStructuralProject(base);

  // 1. Entity array permutation invariance (exact same fingerprint, issue IDs, and canonical ordering)
  const m = base.models[0];
  const permuted = {
    ...base,
    models: [{
      ...m,
      nodes: [...m.nodes].reverse(),
      members: [...m.members].reverse(),
      sections: [...m.sections].reverse(),
      materials: [...m.materials].reverse(),
      supports: [...m.supports].reverse(),
      loads: [...m.loads].reverse(),
    }],
  };
  const permReport = validateStructuralProject(permuted);
  assert.equal(permReport.modelFingerprint, baseReport.modelFingerprint);
  assert.deepEqual(permReport.issues.map((i) => i.id), baseReport.issues.map((i) => i.id));

  // 2. Display length unit conversion (m -> mm) preserves all diagnostics (SI internal!)
  const mmProj = { ...base, displayLength: "mm" };
  const mmReport = validateStructuralProject(mmProj);
  assert.deepEqual(mmReport.issues.map((i) => i.id), baseReport.issues.map((i) => i.id));

  // 3. Rigid 3D translation preserves all geometry/section/material/boundary diagnostics
  const delta = [125.5, -42.25, 18.75];
  const translated = {
    ...base,
    models: [{
      ...m,
      nodes: m.nodes.map((n) => ({ ...n, position: add(n.position, delta) })),
    }],
  };
  const transReport = validateStructuralProject(translated);
  assert.deepEqual(transReport.issues.map((i) => i.ruleId), baseReport.issues.map((i) => i.ruleId));

  // 4. Global consistent rotation around Z preserves all diagnostics
  const angle = Math.PI / 6;
  const rotated = {
    ...base,
    models: [{
      ...m,
      nodes: m.nodes.map((n) => ({ ...n, position: rotatePointAroundAxis(n.position, [0, 0, 0], [0, 0, 1], angle) })),
    }],
  };
  const rotReport = validateStructuralProject(rotated);
  assert.deepEqual(rotReport.issues.map((i) => i.ruleId), baseReport.issues.map((i) => i.ruleId));
});
