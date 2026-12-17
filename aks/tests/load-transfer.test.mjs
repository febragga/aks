import assert from "node:assert/strict";
import test from "node:test";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { magnitude } from "../src/lib/aks/structural/geometry.ts";
import {
  defaultLoadTransferTolerances,
  evaluateModelLoadTransfer,
  femMeshLoadProjectorContract,
  LoadTransferEngine,
  verifyLoadConservation,
} from "../src/lib/aks/structural/load-transfer/index.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { makeSurfaceFrame } from "../src/lib/aks/structural/surfaces/geometry.ts";
import { applyProjectChangeSet } from "../src/lib/aks/structural/transactions.ts";
import { validateStructuralProject } from "../src/lib/aks/structural/validation/index.ts";

const close = (actual, expected, tol = 1e-6, msg) => {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ?? "value"}: expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`,
  );
};

/**
 * Helper to construct a clean planar slab panel supported by confirmed perimeter/internal beams.
 */
function buildSlabFixture({
  lx = 6,
  ly = 4,
  z = 0,
  offset = [0, 0, 0],
  rotZ = 0,
  tiltX = 0,
  edges = ["bottom", "top"], // "bottom" (y=0), "top" (y=ly), "left" (x=0), "right" (x=lx), "mid-y" (y=ly/2), "mid-x" (x=lx/2)
  reverseEdges = [],
  openings = [],
  thicknessM = 0.2,
  densityKgM3 = 2500,
  sectionFamily = "homogeneous-constant",
  layers,
  eccentricityM,
  outerOverride,
} = {}) {
  const project = newStructuralProject("Slab Fixture");
  const model = project.models[0];
  const [ox, oy, oz] = offset;
  const cZ = Math.cos(rotZ), sZ = Math.sin(rotZ);
  const cX = Math.cos(tiltX), sX = Math.sin(tiltX);
  const xAxis = [cZ, sZ, 0];
  const yBase = [-sZ, cZ, 0];
  const yAxis = [yBase[0] * cX, yBase[1] * cX, sX];
  const zAxis = [
    xAxis[1] * yAxis[2] - xAxis[2] * yAxis[1],
    xAxis[2] * yAxis[0] - xAxis[0] * yAxis[2],
    xAxis[0] * yAxis[1] - xAxis[1] * yAxis[0],
  ];
  const frame = makeSurfaceFrame([ox, oy, oz + z], xAxis, zAxis);
  const toWorld = ([u, v]) => [
    frame.origin[0] + frame.x[0] * u + frame.y[0] * v,
    frame.origin[1] + frame.x[1] * u + frame.y[1] * v,
    frame.origin[2] + frame.x[2] * u + frame.y[2] * v,
  ];

  const matId = "mat-c30";
  const secId = "sec-beam";
  const surfSecId = "ssec-slab";
  const caseG = { id: "lc-g", label: "G", category: "dead", provenance: userProvenance };
  const caseQ = { id: "lc-q", label: "Q", category: "live", provenance: userProvenance };

  const nodes = [];
  const members = [];
  const connections = [];
  const supports = [];
  const nodeMap = new Map();
  const ensureNode = (key, localPt) => {
    if (nodeMap.has(key)) return nodeMap.get(key);
    const id = `n-${key}`;
    const pos = toWorld(localPt);
    const shifted = eccentricityM ? [pos[0] + eccentricityM[0], pos[1] + eccentricityM[1], pos[2] + eccentricityM[2]] : pos;
    nodes.push({ id, label: key.toUpperCase(), position: shifted, provenance: userProvenance });
    supports.push({
      id: `sup-${key}`,
      label: `Sup ${key}`,
      target: { kind: "node", id },
      preset: "pinned",
      conditions: { tx: { type: "fixed" }, ty: { type: "fixed" }, tz: { type: "fixed" }, rx: { type: "free" }, ry: { type: "free" }, rz: { type: "free" } },
      provenance: userProvenance,
    });
    nodeMap.set(key, id);
    return id;
  };

  const edgeDefs = {
    bottom: [[0, 0], [lx, 0], "b0", "b1"],
    top: [[0, ly], [lx, ly], "t0", "t1"],
    left: [[0, 0], [0, ly], "b0", "t0"],
    right: [[lx, 0], [lx, ly], "b1", "t1"],
    "mid-y": [[0, ly / 2], [lx, ly / 2], "my0", "my1"],
    "mid-x": [[lx / 2, 0], [lx / 2, ly], "mx0", "mx1"],
  };

  for (const name of edges) {
    const [aLoc, bLoc, ka, kb] = edgeDefs[name];
    const rev = reverseEdges.includes(name);
    const nA = ensureNode(ka, aLoc);
    const nB = ensureNode(kb, bLoc);
    const mId = `m-${name}`;
    members.push({
      id: mId,
      label: `Beam ${name}`,
      startNodeId: rev ? nB : nA,
      endNodeId: rev ? nA : nB,
      type: "beam",
      sectionId: secId,
      materialId: matId,
      provenance: userProvenance,
    });
    connections.push({
      id: `conn-${name}`,
      label: `Conn ${name}`,
      target: { kind: "member", id: mId },
      domain: { kind: "line", start: aLoc, end: bLoc },
      memberInterval: rev ? [1, 0] : [0, 1],
      ...(eccentricityM ? { eccentricityM } : {}),
      continuity: "rigid",
      confirmation: "confirmed",
      provenance: userProvenance,
    });
  }

  const outer = outerOverride ?? [[0, 0], [lx, 0], [lx, ly], [0, ly]];
  const surface = {
    id: "s-1",
    label: "Slab S1",
    type: "planar",
    physicalKind: "slab",
    behavior: "plate",
    frame,
    outer,
    sectionId: surfSecId,
    reference: { kind: "middle" },
    openings: openings.map((loop, i) => ({
      id: `op-${i + 1}`,
      label: `Opening ${i + 1}`,
      kind: "through",
      loop,
      confirmation: "confirmed",
      provenance: userProvenance,
    })),
    connections,
    boundaries: [],
    confirmation: "confirmed",
    provenance: userProvenance,
  };

  const material = {
    id: matId,
    label: "Concrete C30",
    category: "concrete",
    constitutiveModel: "linear-isotropic",
    elastic: { ePa: 30e9, poisson: 0.2 },
    ...(densityKgM3 !== undefined && densityKgM3 !== null ? { densityKgM3 } : {}),
    provenance: userProvenance,
  };
  const memberSection = {
    id: secId,
    label: "Rect 200x400",
    category: "parametric",
    definition: { family: "rectangle", dimensionsM: { b: 0.2, h: 0.4 } },
    provenance: userProvenance,
  };
  const surfaceSection = {
    id: surfSecId,
    label: "Slab 200mm",
    family: sectionFamily,
    thicknessM,
    materialId: sectionFamily === "multilayer" ? undefined : matId,
    ...(layers ? { layers } : {}),
    constitutiveModel: "linear-elastic-isotropic",
    provenance: userProvenance,
  };

  return {
    ...project,
    models: [{
      ...model,
      nodes,
      members,
      surfaces: [surface],
      surfaceSections: [surfaceSection],
      sections: [memberSection],
      materials: [material],
      supports,
      loadCases: [caseG, caseQ],
      loads: [],
    }],
  };
}

function addLoad(project, load) {
  const m = project.models[0];
  return {
    ...project,
    models: [{
      ...m,
      loads: [...m.loads, { provenance: userProvenance, ...load }],
    }],
  };
}

// =============================================================================
// MANDATORY ENGINEERING BENCHMARK CASES A–F
// =============================================================================

test("Case A — One-way rectangular slab (4x6 m, 5 kN/m², two 6 m beams): exact 120 kN / 60 kN / 10 kN/m & equilibrium", () => {
  const base = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "top"] });
  const project = addLoad(base, {
    id: "ld-a",
    label: "Q 5kPa",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });

  const report = evaluateModelLoadTransfer(project);
  assert.equal(report.results.length, 1);
  const [res] = report.results;
  close(res.loadedAreaM2, 24, 1e-9, "loaded area");
  close(res.sourceResultant.forceN[2], -120_000, 1e-6, "total surface force Fz");
  assert.equal(res.conservation.status, "verified");
  assert.equal(res.conservation.forcePassed, true);
  assert.equal(res.conservation.momentPassed, true);
  assert.equal(res.conservation.areaPassed, true);
  assert.equal(res.conservation.overlapDetected, false);
  close(res.conservation.forceErrorNormN, 0, 1e-6);
  close(res.conservation.momentErrorNormNm, 0, 1e-6);

  const byMember = new Map();
  for (const eq of res.equivalentMemberLoads) {
    byMember.set(eq.receiverMemberId, (byMember.get(eq.receiverMemberId) ?? 0) + eq.resultant.forceN[2]);
    assert.equal(eq.distributionKind, "uniform");
    close(eq.startForceNPerM[2], -10_000, 1e-6, "uniform 10 kN/m start");
    close(eq.endForceNPerM[2], -10_000, 1e-6, "uniform 10 kN/m end");
  }
  close(byMember.get("m-bottom"), -60_000, 1e-6, "bottom beam 60 kN");
  close(byMember.get("m-top"), -60_000, 1e-6, "top beam 60 kN");
});

test("Case B — Square two-way slab (6x6 m, 5 kN/m², 4 perimeter beams, 45°): 180 kN total, 9 m² / 45 kN / 15 kN/m peak triangular", () => {
  const base = buildSlabFixture({ lx: 6, ly: 6, edges: ["bottom", "right", "top", "left"] });
  const project = addLoad(base, {
    id: "ld-b",
    label: "Q 5kPa",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "two-way-tributary" },
  });

  const report = evaluateModelLoadTransfer(project);
  const [res] = report.results;
  close(res.sourceResultant.forceN[2], -180_000, 1e-6, "total 180 kN");
  assert.equal(res.conservation.status, "verified");
  assert.equal(res.conservation.overlapDetected, false);
  assert.equal(res.tributaryRegions.length, 4);
  for (const reg of res.tributaryRegions) {
    close(reg.areaM2, 9, 1e-6, "tributary area 9 m²");
    assert.equal(reg.shapeKind, "triangle");
  }

  for (const mId of ["m-bottom", "m-right", "m-top", "m-left"]) {
    const segs = res.equivalentMemberLoads.filter((e) => e.receiverMemberId === mId);
    const totalF = segs.reduce((s, e) => s + e.resultant.forceN[2], 0);
    close(totalF, -45_000, 1e-5, `${mId} receives 45 kN`);
    const peak = Math.max(...segs.flatMap((e) => [Math.abs(e.startForceNPerM[2]), Math.abs(e.endForceNPerM[2])]));
    close(peak, 15_000, 1e-4, `${mId} triangular peak 15 kN/m`);
    assert.ok(segs.every((e) => e.distributionKind === "triangular"));
  }
});

test("Case C — Rectangular two-way slab (4x6 m, 5 kN/m², 4 perimeter beams, 45°): 120 kN, 20 kN short triangular, 40 kN long trapezoidal", () => {
  const base = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "right", "top", "left"] });
  const project = addLoad(base, {
    id: "ld-c",
    label: "Q 5kPa",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "two-way-tributary" },
  });

  const report = evaluateModelLoadTransfer(project);
  const [res] = report.results;
  close(res.sourceResultant.forceN[2], -120_000, 1e-6);
  assert.equal(res.conservation.status, "verified");

  const sumFor = (mId) => res.equivalentMemberLoads
    .filter((e) => e.receiverMemberId === mId)
    .reduce((s, e) => s + e.resultant.forceN[2], 0);

  close(sumFor("m-left"), -20_000, 1e-5, "short left beam 20 kN");
  close(sumFor("m-right"), -20_000, 1e-5, "short right beam 20 kN");
  close(sumFor("m-bottom"), -40_000, 1e-5, "long bottom beam 40 kN");
  close(sumFor("m-top"), -40_000, 1e-5, "long top beam 40 kN");

  const shortReg = res.tributaryRegions.find((r) => r.receiverMemberId === "m-left");
  const longReg = res.tributaryRegions.find((r) => r.receiverMemberId === "m-bottom");
  assert.equal(shortReg.shapeKind, "triangle");
  assert.equal(longReg.shapeKind, "trapezoid");
});

test("Case D — Slab with opening (6x6 m, 2x2 m central opening, 5 kN/m²): net area 32 m², 160 kN, zero load in opening", () => {
  const base = buildSlabFixture({
    lx: 6,
    ly: 6,
    edges: ["bottom", "right", "top", "left"],
    openings: [[[2, 2], [2, 4], [4, 4], [4, 2]]], // CW hole
  });
  const project = addLoad(base, {
    id: "ld-d",
    label: "Q 5kPa",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "two-way-tributary" },
  });

  const report = evaluateModelLoadTransfer(project);
  const [res] = report.results;
  close(res.surfaceGrossAreaM2, 36, 1e-8);
  close(res.surfaceNetAreaM2, 32, 1e-8);
  close(res.loadedAreaM2, 32, 1e-8);
  close(res.sourceResultant.forceN[2], -160_000, 1e-5);
  assert.equal(res.conservation.status, "verified");
  assert.ok(res.diagnostics.some((d) => d.code === "ltr-opening-partial-transfer"));
  for (const mId of ["m-bottom", "m-right", "m-top", "m-left"]) {
    const total = res.equivalentMemberLoads.filter((e) => e.receiverMemberId === mId).reduce((s, e) => s + e.resultant.forceN[2], 0);
    close(total, -40_000, 1e-5, `${mId} symmetric opening load 40 kN`);
  }
});

test("Case E — Concrete surface self-weight (t=0.20 m, ρ=2500 kg/m³, g=9.81 m/s²): 4.905 kN/m², inclined gravity & multilayer", () => {
  // 1. Flat slab self-weight
  const base = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "top"], thicknessM: 0.2, densityKgM3: 2500 });
  const project = addLoad(base, {
    id: "sw-e",
    label: "Self-Weight",
    caseId: "lc-g",
    target: { kind: "model", id: base.models[0].id },
    frame: "global",
    action: { type: "self-weight", accelerationMS2: [0, 0, -9.81], factor: 1, scope: { mode: "all-surfaces" } },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const report = evaluateModelLoadTransfer(project);
  const [res] = report.results;
  close(res.intensityDisplayNPerM2[2], -4905, 1e-6, "4.905 kN/m²");
  close(res.sourceResultant.forceN[2], -4905 * 24, 1e-4, "total SW force");
  assert.equal(res.conservation.status, "verified");

  // 2. Inclined roof slab: self-weight acts strictly along global Z gravity, NOT surface normal!
  const inclined = buildSlabFixture({ lx: 6, ly: 4, tiltX: Math.PI / 6, edges: ["bottom", "top"], thicknessM: 0.2, densityKgM3: 2500 });
  const incProj = addLoad(inclined, {
    id: "sw-inc",
    label: "Roof SW",
    caseId: "lc-g",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "self-weight", accelerationMS2: [0, 0, -9.81], factor: 1 },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const incRes = evaluateModelLoadTransfer(incProj).results[0];
  close(incRes.sourceResultant.forceN[0], 0, 1e-8);
  close(incRes.sourceResultant.forceN[1], 0, 1e-8);
  close(incRes.sourceResultant.forceN[2], -4905 * 24, 1e-4);
  assert.equal(incRes.conservation.status, "verified");

  // 3. Multilayer surface self-weight: 0.15m concrete (2500) + 0.05m screed (2500) = 0.20m -> 4905 N/m²
  const multi = buildSlabFixture({
    lx: 6,
    ly: 4,
    edges: ["bottom", "top"],
    sectionFamily: "multilayer",
    thicknessM: 0.2,
    layers: [
      { id: "lay-1", label: "Structural slab", thicknessM: 0.15, materialId: "mat-c30" },
      { id: "lay-2", label: "Topping", thicknessM: 0.05, materialId: "mat-c30" },
    ],
  });
  const multiProj = addLoad(multi, {
    id: "sw-multi",
    label: "Multilayer SW",
    caseId: "lc-g",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "self-weight", accelerationMS2: [0, 0, -9.81], factor: 1 },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const multiRes = evaluateModelLoadTransfer(multiProj).results[0];
  close(multiRes.intensityDisplayNPerM2[2], -4905, 1e-6);
  assert.equal(multiRes.conservation.status, "verified");
});

test("Case F — Regional loading (6x6 m slab, 2x3 m region, 8 kN/m²): 6 m², 48 kN, centered & eccentric centroids and moments", () => {
  // Centered region [2,4] x [1.5, 4.5] -> centroid (3, 3)
  const base = buildSlabFixture({ lx: 6, ly: 6, edges: ["bottom", "top"] });
  const centered = addLoad(base, {
    id: "ld-f-center",
    label: "Equipment Centered",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -8000], areaBasis: "actual-surface", regionLocal: [[2, 1.5], [4, 1.5], [4, 4.5], [2, 4.5]] },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rCenter = evaluateModelLoadTransfer(centered).results[0];
  close(rCenter.loadedAreaM2, 6, 1e-8);
  close(rCenter.sourceResultant.forceN[2], -48_000, 1e-5);
  close(rCenter.loadedCentroidLocal[0], 3, 1e-8);
  close(rCenter.loadedCentroidLocal[1], 3, 1e-8);
  close(rCenter.sourceResultant.momentNm[0], -144_000, 1e-4, "Mx = y * Fz = 3 * -48000");
  close(rCenter.sourceResultant.momentNm[1], 144_000, 1e-4, "My = -x * Fz = -3 * -48000");
  assert.equal(rCenter.conservation.status, "verified");

  // Eccentric region [0,2] x [0,3] -> centroid (1, 1.5); beam y=0 gets (6-1.5)/6 = 3/4 = 36 kN; beam y=6 gets 1/4 = 12 kN
  const eccentric = addLoad(base, {
    id: "ld-f-ecc",
    label: "Equipment Eccentric",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -8000], areaBasis: "actual-surface", regionLocal: [[0, 0], [2, 0], [2, 3], [0, 3]] },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rEcc = evaluateModelLoadTransfer(eccentric).results[0];
  close(rEcc.loadedAreaM2, 6, 1e-8);
  close(rEcc.loadedCentroidLocal[0], 1, 1e-8);
  close(rEcc.loadedCentroidLocal[1], 1.5, 1e-8);
  close(rEcc.sourceResultant.forceN[2], -48_000, 1e-5);
  close(rEcc.sourceResultant.momentNm[0], -72_000, 1e-4, "Mx = 1.5 * -48000");
  close(rEcc.sourceResultant.momentNm[1], 48_000, 1e-4, "My = -1 * -48000");
  assert.equal(rEcc.conservation.status, "verified");
  const fBot = rEcc.equivalentMemberLoads.filter((e) => e.receiverMemberId === "m-bottom").reduce((s, e) => s + e.resultant.forceN[2], 0);
  const fTop = rEcc.equivalentMemberLoads.filter((e) => e.receiverMemberId === "m-top").reduce((s, e) => s + e.resultant.forceN[2], 0);
  close(fBot, -36_000, 1e-4, "eccentric lever arm bottom 36 kN");
  close(fTop, -12_000, 1e-4, "eccentric lever arm top 12 kN");
});

// =============================================================================
// ADDITIONAL MANDATORY SCENARIOS (SECTION 8)
// =============================================================================

test("Inclined surfaces: actual-surface vs projected-horizontal, missing areaBasis error, vertical projected zero error", () => {
  const tilt = Math.PI / 3; // 60 deg -> cos(60°) = 0.5
  const base = buildSlabFixture({ lx: 6, ly: 4, tiltX: tilt, edges: ["bottom", "top"] });

  const actualProj = addLoad(base, {
    id: "ld-actual",
    label: "Roof Actual",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -2000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  close(evaluateModelLoadTransfer(actualProj).results[0].sourceResultant.forceN[2], -48_000, 1e-4);

  const projHoriz = addLoad(base, {
    id: "ld-proj",
    label: "Snow Projected",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -2000], areaBasis: "projected-horizontal" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rProj = evaluateModelLoadTransfer(projHoriz).results[0];
  close(rProj.sourceResultant.forceN[2], -24_000, 1e-4, "projected area = 24 * cos(60°) = 12 m² -> -24 kN");
  assert.equal(rProj.conservation.status, "verified");

  const missingBasis = addLoad(base, {
    id: "ld-missing",
    label: "Unqualified Roof",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -2000] },
  });
  const rMissing = evaluateModelLoadTransfer(missingBasis).results[0];
  assert.ok(rMissing.diagnostics.some((d) => d.code === "ltr-inclined-area-basis-missing"));

  const vertical = buildSlabFixture({ lx: 6, ly: 4, tiltX: Math.PI / 2, edges: ["bottom", "top"] });
  const vertProj = addLoad(vertical, {
    id: "ld-vert",
    label: "Vertical Projected",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -2000], areaBasis: "projected-horizontal" },
  });
  assert.ok(evaluateModelLoadTransfer(vertProj).results[0].diagnostics.some((d) => d.code === "ltr-vertical-projected-area-zero"));
});

test("Metamorphic invariance: reversed member orientation, rotated model, and large IFC coordinate translation (+500km)", () => {
  const revBase = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "right", "top", "left"], reverseEdges: ["bottom", "right"] });
  const revProj = addLoad(revBase, {
    id: "ld-rev",
    label: "Reversed Beams",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "two-way-tributary" },
  });
  const revRes = evaluateModelLoadTransfer(revProj).results[0];
  assert.equal(revRes.conservation.status, "verified");
  assert.ok(revRes.equivalentMemberLoads.every((e) => e.startPosition < e.endPosition && e.startPosition >= 0 && e.endPosition <= 1));

  // Rotated 37° + translated +500,000 m, -300,000 m, +120 m
  const bigBase = buildSlabFixture({
    lx: 6,
    ly: 4,
    rotZ: 0.64577,
    offset: [500_000, -300_000, 120],
    edges: ["bottom", "right", "top", "left"],
  });
  const bigProj = addLoad(bigBase, {
    id: "ld-big",
    label: "Large Coords Rotated",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "two-way-tributary" },
  });
  const bigRes = evaluateModelLoadTransfer(bigProj).results[0];
  assert.equal(bigRes.conservation.status, "verified");
  close(bigRes.sourceResultant.forceN[2], -120_000, 1e-5);
  close(bigRes.conservation.forceErrorNormN, 0, 1e-5);
  close(bigRes.conservation.momentErrorNormNm, 0, 1e-4);
});

test("Point loads & line loads (LTR-04 & LTR-05): direct on support, one-way line lever-arm, interior unresolved + FEM retained", () => {
  const base = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "top"], openings: [[[2, 1.5], [2, 2.5], [4, 2.5], [4, 1.5]]] });

  // Point directly on bottom beam (y=0, x=3) with strategy direct -> verified transfer
  const ptDirect = addLoad(base, {
    id: "pt-on-beam",
    label: "Column Point",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface-point", pointLocal: [3, 0], forceN: [0, 0, -25_000] },
    transfer: { strategy: "direct" },
  });
  const rPtDirect = evaluateModelLoadTransfer(ptDirect).results[0];
  assert.equal(rPtDirect.conservation.status, "verified");
  assert.equal(rPtDirect.equivalentMemberLoads.length, 1);
  close(rPtDirect.equivalentMemberLoads[0].pointForceN[2], -25_000, 1e-6);

  // Point in slab interior (x=1, y=1) with one-way -> NOT transferred arbitrarily to nearest beam; marked unresolved & FEM retained
  const ptInterior = addLoad(base, {
    id: "pt-interior",
    label: "Machine Point",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface-point", pointLocal: [1, 1], forceN: [0, 0, -15_000] },
    transfer: { strategy: "one-way" },
  });
  const rPtInt = evaluateModelLoadTransfer(ptInterior).results[0];
  assert.equal(rPtInt.equivalentMemberLoads.length, 0);
  assert.equal(rPtInt.conservation.status, "unassigned");
  assert.ok(rPtInt.diagnostics.some((d) => d.code === "ltr-point-transfer-unresolved"));
  assert.equal(rPtInt.femDescriptor.readiness.descriptorValid, true);

  // Point inside opening -> error
  const ptHole = addLoad(base, {
    id: "pt-hole",
    label: "Hole Point",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface-point", pointLocal: [3, 2], forceN: [0, 0, -10_000] },
  });
  assert.ok(evaluateModelLoadTransfer(ptHole).results[0].diagnostics.some((d) => d.code === "ltr-point-inside-opening"));

  // Line load parallel to supports clipped by opening (y=2 from x=0 to x=6 -> [0,2] and [4,6], 4m total * 3 kN/m = 12 kN)
  const lineSplit = addLoad(base, {
    id: "ln-wall",
    label: "Partition Wall",
    caseId: "lc-g",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface-line", startLocal: [0, 2], endLocal: [6, 2], forceNPerM: [0, 0, -3000] },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rLine = evaluateModelLoadTransfer(lineSplit).results[0];
  assert.equal(rLine.clippedLineSegmentsLocal.length, 2);
  close(rLine.sourceResultant.forceN[2], -12_000, 1e-5);
  assert.equal(rLine.conservation.status, "verified");
});

test("Variable linear pressure, unsupported variation, internal supports, missing supports, cantilever overhang, concave & malformed polygons", () => {
  // 1. Linear varying surface load p(y) = -2000 - 1000*y on 6x4 m (average -4000 Pa -> -96 kN)
  const base = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "top"] });
  const linVar = addLoad(base, {
    id: "ld-lin",
    label: "Hydrostatic-like",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: {
      type: "surface",
      pressurePa: [0, 0, -2000],
      areaBasis: "actual-surface",
      variation: { kind: "linear", referenceLocal: [0, 0], gradientXPaPerM: [0, 0, 0], gradientYPaPerM: [0, 0, -1000] },
    },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rLin = evaluateModelLoadTransfer(linVar).results[0];
  close(rLin.sourceResultant.forceN[2], -96_000, 1e-4);
  assert.equal(rLin.conservation.status, "verified");

  // 2. Unsupported nonlinear variation
  const unsupVar = addLoad(base, {
    id: "ld-nonlin",
    label: "Nonlinear",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -2000], areaBasis: "actual-surface", variation: { kind: "unsupported", description: "parabolic" } },
  });
  assert.ok(evaluateModelLoadTransfer(unsupVar).results[0].diagnostics.some((d) => d.code === "ltr-unsupported-variation"));

  // 3. Internal support (3 parallel beams at y=0, y=2, y=4 -> 2 spans of 2m each)
  const internal = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "mid-y", "top"] });
  const intProj = addLoad(internal, {
    id: "ld-int",
    label: "2-Bay Slab",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rInt = evaluateModelLoadTransfer(intProj).results[0];
  assert.equal(rInt.conservation.status, "verified");
  const fMid = rInt.equivalentMemberLoads.filter((e) => e.receiverMemberId === "m-mid-y").reduce((s, e) => s + e.resultant.forceN[2], 0);
  close(fMid, -60_000, 1e-4, "internal beam carries half of both bays = 60 kN");

  // 4. Missing supports
  const noSup = buildSlabFixture({ lx: 6, ly: 4, edges: [] });
  const noSupProj = addLoad(noSup, {
    id: "ld-nosup",
    label: "Unsupported",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rNoSup = evaluateModelLoadTransfer(noSupProj).results[0];
  assert.equal(rNoSup.conservation.status, "unsupported");
  assert.ok(rNoSup.diagnostics.some((d) => d.code === "ltr-no-supporting-members"));

  // 5. Unsupported cantilever overhang (supports at y=0 and y=2, slab extends to y=4 -> partial transfer + cantilever warning)
  const cant = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "mid-y"] });
  const cantProj = addLoad(cant, {
    id: "ld-cant",
    label: "Cantilever",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rCant = evaluateModelLoadTransfer(cantProj).results[0];
  assert.equal(rCant.conservation.status, "partially-transferred");
  assert.ok(rCant.diagnostics.some((d) => d.code === "ltr-unsupported-cantilever"));
  close(rCant.conservation.tributaryAreaM2, 12, 1e-6);
  close(rCant.conservation.unassignedAreaM2, 12, 1e-6);

  // 6. Concave L-shaped polygon rejected for 2-way 45° + malformed self-intersecting region rejected
  const concave = buildSlabFixture({
    lx: 6,
    ly: 6,
    edges: ["bottom", "left"],
    outerOverride: [[0, 0], [6, 0], [6, 3], [3, 3], [3, 6], [0, 6]],
  });
  const concProj = addLoad(concave, {
    id: "ld-conc",
    label: "Concave TwoWay",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "two-way-tributary" },
  });
  assert.ok(evaluateModelLoadTransfer(concProj).results[0].diagnostics.some((d) => d.code === "ltr-unsupported-two-way-geometry"));

  const malformed = addLoad(base, {
    id: "ld-bowtie",
    label: "Malformed Bowtie",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface", regionLocal: [[1, 1], [3, 3], [3, 1], [1, 3]] },
  });
  assert.ok(evaluateModelLoadTransfer(malformed).results[0].diagnostics.some((d) => d.code === "ltr-invalid-region"));
});

test("Overlapping independent regions, duplicate prevention, invalid density/thickness, unsupported IFC load, FEM exclusivity", () => {
  const base = buildSlabFixture({ lx: 6, ly: 6, edges: ["bottom", "top"] });

  // Overlapping intentional independent regions in different cases -> BOTH valid & superimposed!
  let proj = addLoad(base, {
    id: "ld-ov1",
    label: "Storage A",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -4000], areaBasis: "actual-surface", regionLocal: [[0, 0], [4, 0], [4, 4], [0, 4]] },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  proj = addLoad(proj, {
    id: "ld-ov2",
    label: "Finish B",
    caseId: "lc-g",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -2000], areaBasis: "actual-surface", regionLocal: [[2, 2], [6, 2], [6, 6], [2, 6]] },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rOv = evaluateModelLoadTransfer(proj);
  assert.equal(rOv.readiness.loadTransferReady, true);
  assert.equal(rOv.results.every((r) => r.conservation.status === "verified"), true);

  // Duplicate sourceActionId -> flagged by LTR-14!
  const dup = addLoad(proj, {
    id: "ld-dup-1",
    label: "Dup 1",
    caseId: "lc-q",
    sourceActionId: "ext-src-99",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -1000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const dup2 = addLoad(dup, {
    id: "ld-dup-2",
    label: "Dup 2",
    caseId: "lc-q",
    sourceActionId: "ext-src-99",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -1000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  assert.ok(evaluateModelLoadTransfer(dup2).diagnostics.some((d) => d.code === "ltr-duplicate-load-source"));

  // Invalid density & thickness for surface self-weight
  const badDensity = buildSlabFixture({ lx: 4, ly: 4, edges: ["bottom", "top"], densityKgM3: null });
  const badSw = addLoad(badDensity, {
    id: "sw-bad",
    label: "Bad SW",
    caseId: "lc-g",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "self-weight", accelerationMS2: [0, 0, -9.81] },
  });
  assert.ok(evaluateModelLoadTransfer(badSw).results[0].diagnostics.some((d) => d.code === "ltr-self-weight-invalid-density"));

  // Unsupported IFC load (missing siValue)
  const badIfc = addLoad(base, {
    id: "ld-ifc-bad",
    label: "IFC Unknown Unit",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -1000], areaBasis: "actual-surface" },
    declared: { pressure: { value: 100, unit: "psf" } },
  });
  assert.ok(evaluateModelLoadTransfer(badIfc).results[0].diagnostics.some((d) => d.code === "ltr-unsupported-ifc-surface-load"));

  // FEM & Member exclusivity: fem-surface strategy sets femDescriptor.activeForSolver=true & 0 member loads;
  // requesting member-equivalent on fem-surface raises exclusivity conflict!
  const femOnly = addLoad(base, {
    id: "ld-fem",
    label: "FEM Slab Load",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "fem-surface" },
  });
  const rFem = evaluateModelLoadTransfer(femOnly).results[0];
  assert.equal(rFem.equivalentMemberLoads.length, 0);
  assert.equal(rFem.femDescriptor.activeForSolver, true);
  assert.equal(rFem.femDescriptor.readiness.descriptorValid, true);
  assert.equal(rFem.femDescriptor.readiness.projectedToMesh, false);
  assert.equal(rFem.femDescriptor.readiness.incorporatedInSolver, false);
  assert.equal(femMeshLoadProjectorContract.projectDescriptor(rFem.femDescriptor, {
    surfaceId: "s-1",
    nodePositionsLocal: new Map(),
    elements: [],
  }).status, "pending-mesh-engine-v044");

  const conflict = addLoad(base, {
    id: "ld-conflict",
    label: "Exclusivity Conflict",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "fem-surface", activeRepresentation: "member-equivalent" },
  });
  assert.ok(evaluateModelLoadTransfer(conflict).diagnostics.some((d) => d.code === "ltr-fem-member-exclusivity-conflict"));
});

test("Conservation engine detects failed moment conservation despite exact force conservation (never rescales)", () => {
  // Force matches identically (-100 kN) but moment is off by 50 kN·m -> MUST fail conservation!
  const diags = [];
  const check = verifyLoadConservation({
    surfaceId: "s-1",
    loadId: "ld-mfail",
    referenceOrigin: [0, 0, 0],
    characteristicArmM: 4,
    sourceResultant: { forceN: [0, 0, -100_000], momentNm: [-200_000, 100_000, 0] },
    loadedAreaM2: 20,
    isAreaLoad: false,
    resolvedStrategy: "one-way",
    unsupported: false,
    tributaryRegions: [],
    equivalentMemberLoads: [{
      id: "eq-fake",
      sourceLoadId: "ld-mfail",
      sourceSurfaceId: "s-1",
      receiverMemberId: "m-1",
      transferMethod: "one-way",
      distributionKind: "uniform",
      frame: "global",
      spanBasis: "centerline",
      positionBasis: "relative",
      startPosition: 0,
      endPosition: 1,
      startPointGlobal: [0, 0, 0],
      endPointGlobal: [5, 0, 0],
      lengthM: 5,
      resultant: { forceN: [0, 0, -100_000], momentNm: [-150_000, 100_000, 0] }, // same F, wrong M!
      activeForSolver: true,
      readOnly: true,
      assumptions: [],
      provenance: userProvenance,
    }],
    policy: defaultLoadTransferTolerances,
    diagnostics: diags,
  });

  assert.equal(check.forcePassed, true);
  assert.equal(check.momentPassed, false);
  assert.equal(check.status, "failed-conservation");
  assert.ok(diags.some((d) => d.code === "ltr-conservation-moment-failed"));
});

test("Lifecycle: Command Bus authoring, Undo/Redo, incremental cache invalidation, deletion, serialization round-trip, cancellation & Validation Gate", () => {
  const base = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "top"] });
  const engine = new LoadTransferEngine();

  // 1. Author surface load via Command Bus
  const resCreate = executeStructuralCommand(base, base.models[0].id, {
    type: "create-load",
    value: {
      label: "Live Load 5kPa",
      caseId: "lc-q",
      target: { kind: "surface", id: "s-1" },
      frame: "global",
      action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
      transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
    },
  });
  assert.equal(resCreate.ok, true);
  const createdId = resCreate.createdIds[0];

  // 2. Repeated regeneration is deterministic & hits cache
  const r1 = engine.evaluate(resCreate.project);
  const r2 = engine.evaluate(resCreate.project);
  assert.equal(r1.stats.cacheMisses, 1);
  assert.equal(r2.stats.cacheHits, 1);
  assert.deepEqual(
    r1.equivalentMemberLoads.map((e) => e.id),
    r2.equivalentMemberLoads.map((e) => e.id),
  );
  assert.ok(r1.dependencyGraph.nodes.some((n) => n.kind === "surface" && n.entityId === "s-1"));
  assert.ok(r1.dependencyGraph.dependentsByEntity.get("s-1").includes(createdId));

  // 3. Serialization round-trip preserves transfer config and action
  const json = serializeStructuralProject(resCreate.project);
  const reloaded = deserializeStructuralProject(json);
  const rReload = engine.evaluate(reloaded);
  close(rReload.results[0].sourceResultant.forceN[2], -120_000, 1e-6);

  // 4. Edit source load intensity -> invalidates cache and regenerates cleanly
  const resEdit = executeStructuralCommand(resCreate.project, base.models[0].id, {
    type: "edit-load",
    id: createdId,
    value: {
      label: "Live Load 10kPa",
      caseId: "lc-q",
      target: { kind: "surface", id: "s-1" },
      frame: "global",
      action: { type: "surface", pressurePa: [0, 0, -10_000], areaBasis: "actual-surface" },
      transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
    },
  });
  assert.equal(resEdit.ok, true);
  const rEdit = engine.evaluate(resEdit.project);
  assert.equal(rEdit.stats.cacheMisses, 1);
  close(rEdit.results[0].sourceResultant.forceN[2], -240_000, 1e-5);

  // 5. Undo edit restores original -120 kN; Delete removes all derived loads cleanly
  const undone = applyProjectChangeSet(resEdit.project, resEdit.changeSet, "inverse");
  close(engine.evaluate(undone).results[0].sourceResultant.forceN[2], -120_000, 1e-5);

  const resDel = executeStructuralCommand(undone, base.models[0].id, { type: "delete-load", id: createdId });
  assert.equal(resDel.ok, true);
  const rDel = engine.evaluate(resDel.project);
  assert.equal(rDel.equivalentMemberLoads.length, 0);
  assert.equal(rDel.femDescriptors.length, 0);

  // 6. Cooperative cancellation via AbortController
  const ac = new AbortController();
  ac.abort();
  const rCancelled = engine.evaluate(resCreate.project, { signal: ac.signal });
  assert.equal(rCancelled.cancelled, true);

  // 7. Validation Engine & Readiness Gate integration (75 rules, solverReady ALWAYS false!)
  const valReport = validateStructuralProject(resCreate.project);
  assert.equal(valReport.counts.totalRules, 75);
  assert.equal(valReport.readiness.surfaceLoadsValid, true);
  assert.equal(valReport.readiness.loadTransferEvaluated, true);
  assert.equal(valReport.readiness.loadTransferConservationVerified, true);
  assert.equal(valReport.readiness.loadTransferResolved, true);
  assert.equal(valReport.readiness.loadProjectionDescriptorsValid, true);
  assert.equal(valReport.readiness.loadTransferReady, true);
  assert.equal(valReport.readiness.meshReady, false);
  assert.equal(valReport.readiness.numericalStabilityVerified, false);
  assert.equal(valReport.readiness.analysisReady, false);
  assert.equal(valReport.readiness.solverReady, false);

  // 8. Eccentricity generates equivalent moment and preserves exact 3D equilibrium
  const eccBase = buildSlabFixture({ lx: 6, ly: 4, edges: ["bottom", "top"], eccentricityM: [0, 0, -0.25] });
  const eccProj = addLoad(eccBase, {
    id: "ld-ecc-conn",
    label: "Lateral Eccentric",
    caseId: "lc-q",
    target: { kind: "surface", id: "s-1" },
    frame: "global",
    action: { type: "surface", pressurePa: [0, 1000, -5000], areaBasis: "actual-surface" },
    transfer: { strategy: "one-way", spanDirectionLocal: [0, 1] },
  });
  const rEccConn = evaluateModelLoadTransfer(eccProj).results[0];
  assert.equal(rEccConn.conservation.status, "verified");
  assert.ok(rEccConn.diagnostics.some((d) => d.code === "ltr-eccentricity-moment-generated"));
  assert.ok(rEccConn.equivalentMemberLoads.some((e) => e.startMomentNmPerM && magnitude(e.startMomentNmPerM) > 0));
});
