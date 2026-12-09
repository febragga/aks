import test from "node:test";
import assert from "node:assert/strict";
import { newStructuralProject, userProvenance as provenance } from "../src/lib/aks/structural/model.ts";
import { createLoadQuery } from "../src/lib/aks/structural/loads/query.ts";
import { fromGlobal, toGlobal, validLoadFrame } from "../src/lib/aks/structural/loads/coordinates.ts";
import { convertActionUnit } from "../src/lib/aks/structural/loads/units.ts";
import { sumResultants } from "../src/lib/aks/structural/loads/resultants.ts";
import { executeStructuralCommand, runStructuralTransaction } from "../src/lib/aks/structural/commands.ts";
import { applyModelChangeSet, invertChangeSet } from "../src/lib/aks/structural/transactions.ts";
import { supportConditions, releaseConditions, releaseWarnings, validConditions } from "../src/lib/aks/structural/supports/conditions.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { loadExample, loadExampleIds } from "../src/lib/aks/structural/loads/examples.ts";

const named = (id) => ({ id, label: id, provenance });
const modelCase = named("G");
const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, actual + " ≠ " + expected);
const vec = (actual, expected, tolerance) => expected.forEach((value, i) => close(actual[i], value, tolerance));
const target = { kind: "member", id: "member" };
const force = (z) => [0, 0, z];
const line = (start, end) => ({ type: "line", forceNPerM: force(start), endForceNPerM: end === undefined ? undefined : force(end) });
const point = (z, position = 2) => ({ type: "point", forceN: force(z), position });
const load = (action, options) => ({ ...named("L"), caseId: "G", target, frame: "global", action, ...options });
function fixture(length, { direction = [1, 0, 0], actions = [], member = {} } = {}) {
  const project = newStructuralProject("Fixture", "fixture");
  const base = project.models[0];
  const model = { ...base, nodes: [{ ...named("a"), position: [0, 0, 0] }, { ...named("b"), position: direction.map((v) => v * length) }],
    members: [{ ...named("member"), type: "beam", startNodeId: "a", endNodeId: "b", materialId: "material", sectionId: "section",
      referenceZ: [0, 0, 1], ...member }],
    materials: [{ ...named("material"), densityKgM3: 7850, thermalExpansionPerK: 12e-6 }],
    sections: [{ ...named("section"), category: "parametric", definition: { family: "rectangle", dimensionsM: { b: .1, h: .2 } } }],
    loadCases: [modelCase, named("Q")], loads: actions };
  return { project: { ...project, models: [model] }, model };
}
const evalOne = (length, action, options) => {
  const entry = load(action, options?.load);
  const { model } = fixture(length, options);
  return createLoadQuery(model).forLoad(entry)[0];
};

test("01 independent weight fixture and regeneration after density, area and length edits", () => {
  const { model } = fixture(3);
  const action = load({ type: "self-weight", accelerationMS2: [0, 0, -9.80665], scope: { mode: "all-members" } },
    { target: { kind: "model", id: model.id } });
  const q = (model) => createLoadQuery(model).forLoad(action)[0].selfWeight;
  const weight = q(model);
  close(weight.massKgPerM, 157);
  close(weight.massKg, 471);
  close(weight.intensityNPerM[2], -1539.64405);
  close(weight.forceN[2], -4618.93215);
  const modified = { ...model,
    sections: [{ ...model.sections[0], revision: 2, definition: { family: "rectangle", dimensionsM: { b: .2, h: .2 } } }],
    materials: [{ ...model.materials[0], densityKgM3: 3925, revision: 2 }],
    nodes: [model.nodes[0], { ...model.nodes[1], position: [6, 0, 0] }] };
  assert.equal(q(modified).id, weight.id);
  assert.equal(q(modified).sectionRevision, 2);
  assert.equal(q(modified).materialRevision, 2);
  close(q(modified).forceN[2], 2 * weight.forceN[2]);
});

test("02–04 uniform, triangular and trapezoidal actions equal independent scalar area and first moments", () => {
  for (const [length, a, b, result, moment, center] of [
    [6, -10000, -10000, -60000, 180000, 3],
    [6, 0, -12000, -36000, 144000, 4],
    [4, -4000, -10000, -28000, 64000, 16 / 7],
  ]) {
    const { resultant } = evalOne(length, line(a, b));
    vec(resultant.forceN, [0, 0, result]);
    vec(resultant.momentNm, [0, moment, 0]);
    close(-resultant.momentNm[1] / resultant.forceN[2], center);
  }
});

test("05 true and projected lengths, arbitrary projection axis, sign, span and interval", () => {
  for (const [angle, expected] of [[0, 1], [30, Math.sqrt(3) / 2], [45, Math.SQRT1_2], [60, 0.5], [90, 0]]) {
    const theta = angle * Math.PI / 180;
    const direction = angle === 90 ? [0, 0, 1] : [Math.cos(theta), 0, Math.sin(theta)];
    const projected = { ...line(-10000), lengthMetric: { kind: "projected", projectionAxis: "global-z" } };
    const value = evalOne(6, projected, { direction });
    close(value.resultant.forceN[2], -60000 * expected);
    if (angle === 90) assert.equal(value.diagnostics[0].code, "load-zero-projection");
    close(evalOne(6, line(-10000), { direction }).resultant.forceN[2], -60000);
  }
  const projected = { ...line(10000), startPosition: .25, endPosition: .75,
    lengthMetric: { kind: "projected", projectionAxis: [1, 1, 0] } };
  const cut = evalOne(6, projected, { member: { endOffsetsM: { start: [1, 0, 0], end: [-1, 0, 0] } } });
  close(cut.resultant.forceN[2], 20000 / Math.SQRT2);
  assert.equal(evalOne(6, { ...projected, momentNmPerM: [1, 0, 0] }).diagnostics[0].code, "load-projection");
  assert.equal(evalOne(6, projected, { member: { endOffsetsM: { start: [1, 1, 0] } } }).diagnostics[0].code, "load-span");
  assert.equal(evalOne(6, projected, { member: { endOffsetsM: { start: [-1, 0, 0] } } }).diagnostics[0].code, "load-span");
});

test("06 free expansion and occurrence-oriented face temperature changes have no mechanical resultant", () => {
  const { thermal, resultant } = evalOne(6, { type: "temperature", changeK: 30 });
  close(thermal.strain, .00036);
  close(thermal.freeExpansionM, .00216);
  assert.equal(resultant, undefined);
  const dual = evalOne(6, { type: "temperature", changeK: 30, deltaY: 10, deltaZ: 30, gradientBasis: "face-delta-k" },
    { member: { sectionRotationRad: Math.PI / 2 }, load: { frame: "local" } }).thermal;
  close(dual.curvatureZPerM, -12e-6 * 10 / .2);
  close(dual.curvatureYPerM, 12e-6 * 30 / .1);
  const explicit = evalOne(6, { type: "temperature", changeK: -4, deltaY: 10, deltaZ: 30, gradientBasis: "gradient-k-per-m" },
    { load: { frame: "local" } }).thermal;
  close(explicit.curvatureZPerM, -12e-5);
  close(explicit.curvatureYPerM, 36e-5);
});

test("07 linear combinations preserve negative and zero factors, cancellation, and incomplete entries", () => {
  const actions = [load(point(-10000)), load(point(-6000), { ...named("LQ"), caseId: "Q" })];
  const { model } = fixture(6, { actions });
  const query = createLoadQuery(model);
  const combo = (a, b) => ({ ...named("C"), factors: [{ caseId: "G", factor: a }, { caseId: "Q", factor: b }] });
  close(query.forCombination(combo(1.2, 1.6)).resultant.forceN[2], -21600);
  close(query.forCombination(combo(-.6, 1)).resultant.forceN[2], 0);
  assert.equal(query.forCombination(combo(0, 1)).entries.length, 1);
  assert.equal(query.forCombination({ ...named("empty"), factors: [] }).complete, false);
  assert.equal(query.forCombination({ ...named("orphan"), factors: [{ caseId: "X", factor: 2 }] }).complete, false);
});

test("08 eccentric force plus applied couple, pure moment, and signed distributed force couple", () => {
  const p = evalOne(6, point(-5000)).resultant;
  vec(p.forceN, [0, 0, -5000]);
  vec(p.momentNm, [0, 10000, 0]);
  vec(evalOne(6, { type: "point", position: 2, momentNm: [1, 2, 3] }).resultant.momentNm, [1, 2, 3]);
  const couple = evalOne(6, { ...line(100, -100), momentNmPerM: [50, 0, 0], endMomentNmPerM: [150, 0, 0] }).resultant;
  vec(couple.forceN, [0, 0, 0]);
  vec(couple.momentNm, [600, 600, 0]);
  const result = { forceN: [1, 0, 0], momentNm: [0, 0, 0] };
  vec(sumResultants([[result, 1e16], [result, 1], [result, -1e16]]).forceN, [1, 0, 0]);
});

test("frame transforms, structural rotation, and polar vs axial reflection", () => {
  const basis = { origin: [12, 20, 30], x: [0, 1, 0], y: [-1, 0, 0], z: [0, 0, 1], basis: "declared" };
  assert.ok(validLoadFrame(basis));
  assert.equal(validLoadFrame({ ...basis, x: [0, -1, 0] }), false);
  assert.equal(validLoadFrame({ ...basis, origin: [NaN, 0, 0] }), false);
  vec(fromGlobal(basis, toGlobal(basis, [1, 2, 3])), [1, 2, 3]);
  const local = load({ type: "point", forceN: [1, 2, 3], momentNm: [4, 5, 6], position: .5, positionBasis: "relative" }, { frame: "local" });
  const global = load({ type: "point", forceN: [1, 2, 3], momentNm: [4, 5, 6], position: 0 }, named("global"));
  const { project, model } = fixture(4, { actions: [local, global] });
  const run = (command) => {
    const res = executeStructuralCommand(project, model.id, { entityIds: ["member"], ...command });
    assert.ok(res.ok, res.error);
    const updated = res.project.models[0];
    const q = createLoadQuery(updated);
    return updated.loads.map((item) => q.forLoad(item)[0].graphic);
  };
  const rotated = run({ type: "rotate-entities", center: [0, 0, 0], axis: [0, 0, 1], angleRad: Math.PI / 2 });
  vec(rotated[0].force, [-2, 1, 3]);
  vec(rotated[1].force, [1, 2, 3]);
  const mirrored = run({ type: "mirror-entities", planeOrigin: [0, 0, 0], planeNormal: [1, 0, 0], keepOriginal: false });
  for (const item of mirrored) {
    vec(item.force, [-1, 2, 3]);
    vec(item.moment, [4, -5, -6]);
  }
});

test("validation retains out-of-span actions after geometry changes and rejects nonfinite input and overflow", () => {
  assert.equal(evalOne(2, point(-1, 2.01)).diagnostics[0].code, "load-position");
  assert.equal(evalOne(2, point(-1, NaN)).diagnostics[0].code, "load-position");
  assert.equal(evalOne(2, point(Infinity)).diagnostics[0].code, "load-value");
  assert.equal(evalOne(4, line(Number.MAX_VALUE)).diagnostics[0].code, "load-value");
  assert.equal(evalOne(6, point(-1), { member: { referenceZ: [1, 0, 0] }, load: { frame: "local" } }).diagnostics[0].code, "load-frame");
  const actions = [load(point(-1, 4)), load({ ...point(-1, 0.5), positionBasis: "relative" }, named("relative"))];
  const { project, model } = fixture(6, { actions });
  const changed = executeStructuralCommand(project, model.id, { type: "move-entities", entityIds: ["b"], delta: [-3, 0, 0] });
  assert.ok(changed.ok);
  const updated = changed.project.models[0];
  const query = createLoadQuery(updated);
  assert.equal(query.forLoad(updated.loads[0])[0].diagnostics[0].code, "load-position");
  vec(query.forLoad(updated.loads[1])[0].graphic.point, [1.5, 0, 0]);
  close(convertActionUnit("force", 1, "kgf"), 9.80665);
  close(convertActionUnit("moment", 3, "kN·m"), 3000);
  close(convertActionUnit("temperatureChange", 25, "°C"), 25);
  assert.throws(() => convertActionUnit("lineMoment", 1, "N"));
});

test("support and release batches are atomic, have independent conditions and undo in original order", () => {
  const { project, model } = fixture(4);
  const support = (id, conditions = supportConditions("pinned")) => ({ label: "S", target: { kind: "node", id }, conditions });
  const malformed = { ...supportConditions("pinned"), tz: { type: "spring", stiffness: 0 } };
  assert.ok(!validConditions(malformed) && !validConditions({ ...malformed, tz: { type: "spring", stiffness: Infinity } }));
  assert.ok(!executeStructuralCommand(project, model.id, { type: "set-support", values: [support("a"), support("b", malformed)] }).ok);
  const releases = ["start", "end"].map((end) => ({ label: "R", memberId: "member", end, conditions: releaseConditions("pinned-bending") }));
  const step = runStructuralTransaction(project, model.id, [{ type: "set-support", values: [support("a"), support("b")] },
    { type: "set-member-release", values: releases }]);
  assert.ok(step.ok, step.error);
  const updated = step.project.models[0];
  assert.equal(updated.supports.length, 2);
  assert.equal(updated.supports[0].conditions.tx.type, "fixed");
  assert.deepEqual(releaseWarnings(updated.releases), ["ry", "rz"]);
  assert.deepEqual(applyModelChangeSet(updated, invertChangeSet(step.changeSet)), model);
  assert.deepEqual(applyModelChangeSet(model, step.changeSet), updated);
});

test("split conserves exact statics, chooses one owner at the cut and moves external releases", () => {
  const actions = [load({ ...line(-1000, -7000), startPosition: .2, endPosition: .9 }),
    load({ ...point(-500, .5), positionBasis: "relative" }, named("L2"))];
  const { project, model } = fixture(6, { actions });
  const withReleases = { ...model, releases: ["start", "end"].map((end) => ({ ...named("R" + end), end,
    memberId: "member", conditions: releaseConditions("pinned-ry") })) };
  const prior = createLoadQuery(withReleases).forCase("G").resultant;
  const res = executeStructuralCommand({ ...project, models: [withReleases] }, model.id,
    { type: "split-member", memberId: "member", mode: { kind: "midpoint" } });
  assert.ok(res.ok, res.error);
  const next = res.project.models[0];
  const after = createLoadQuery(next).forCase("G").resultant;
  vec(after.forceN, prior.forceN); vec(after.momentNm, prior.momentNm);
  assert.equal(next.loads.length, 3);
  assert.equal(next.loads.filter(({ sourceActionId }) => sourceActionId === "L").length, 2);
  const onCut = next.loads.find(({ id }) => id === "L2");
  assert.equal(onCut.target.id, next.members[1].id);
  assert.equal(onCut.action.position, 0);
  assert.deepEqual(next.releases.map(({ memberId }) => memberId), next.members.map(({ id }) => id));
  assert.deepEqual(applyModelChangeSet(next, invertChangeSet(res.changeSet)), withReleases);
});

test("self-weight overlap protection, scoped dependencies and native persistence", () => {
  const { project, model } = fixture(3);
  const weight = (caseId, accelerationMS2 = force(-9.80665)) => ({ label: "Gravity", caseId, frame: "global",
    target: { kind: "model", id: model.id }, action: { type: "self-weight", accelerationMS2, scope: { mode: "members", memberIds: ["member"] } } });
  const created = executeStructuralCommand(project, model.id, { type: "create-self-weight", value: weight("G") });
  assert.ok(created.ok);
  const rejected = executeStructuralCommand(created.project, model.id, { type: "create-self-weight", value: weight("G") });
  assert.equal(rejected.error, "conflicting-boundary-condition");
  assert.equal(executeStructuralCommand(created.project, model.id, { type: "delete-member", id: "member" }).error, "has-dependencies");
  const other = executeStructuralCommand(created.project, model.id, { type: "create-self-weight", value: weight("Q", [1, 0, 0]) });
  assert.ok(other.ok);
  const restored = deserializeStructuralProject(serializeStructuralProject(other.project));
  const query = createLoadQuery(restored.models[0]);
  const summary = query.forCombination({ ...named("C"), factors: [{ caseId: "G", factor: 1 }, { caseId: "Q", factor: 1 }] });
  vec(summary.resultant.forceN, [471, 0, -4618.93215]);
  assert.equal(summary.diagnostics[0].code, "load-overlapping-weight");
  assert.equal(query.forCombination({ ...named("C"), factors: [{ caseId: "G", factor: 1 }, { caseId: "Q", factor: 0 }] }).diagnostics.length, 0);
});

test("all 12 native examples reopen and retain actions without derived snapshots", () => {
  for (const id of loadExampleIds) {
    const serialized = serializeStructuralProject(loadExample(id, id));
    assert.ok(!serialized.includes("derived:sw:"));
    const { models: [model] } = deserializeStructuralProject(serialized);
    assert.ok(model.nodes.length > 1 && model.supports.length > 0 && model.loads.length > 0);
    const query = createLoadQuery(model);
    for (const entry of model.loadCases) assert.equal(query.forCase(entry.id).complete, id !== "incomplete", id);
  }
});

test("protected case dependencies, batch reassignment, ordering and schema validation", () => {
  const actions = [load(point(-100)), load(point(-300, 3), named("L2"))];
  const { project, model } = fixture(6, { actions });
  assert.equal(executeStructuralCommand(project, model.id, { type: "delete-load-case", id: "G" }).error, "has-dependencies");
  const moved = runStructuralTransaction(project, model.id, [
    { type: "reassign-load-case", ids: ["L", "L2"], caseId: "Q" },
    { type: "order-load-cases", ids: ["Q", "G"] },
  ]);
  assert.ok(moved.ok);
  const current = moved.project.models[0];
  assert.deepEqual(current.loadCases.map(({ id }) => id), ["Q", "G"]);
  assert.deepEqual(current.loads.map(({ caseId }) => caseId), ["Q", "Q"]);
  assert.deepEqual(applyModelChangeSet(current, invertChangeSet(moved.changeSet)), model);
  const badCase = (factors) => executeStructuralCommand(project, model.id, { type: "create-load-combination", value: { label: "C", factors } });
  for (const factors of [[], [{ caseId: "absent", factor: 1 }], [{ caseId: "G", factor: Infinity }],
    [{ caseId: "G", factor: 0 }, { caseId: "G", factor: -1 }]]) assert.equal(badCase(factors).error, "invalid-parameters");
  const serialized = serializeStructuralProject(moved.project);
  assert.throws(() => deserializeStructuralProject(serialized.replace('"type": "point"', '"type": "unknown"')), /project-schema/);
  assert.throws(() => deserializeStructuralProject(serialized.replace('"caseId": "Q"', '"caseId": "absent"')), /project-references/);
  assert.throws(() => deserializeStructuralProject(serialized.replace('"type": "point"', '"type": "point", "extra": true')), /project-schema/);
});

test("Phase C regressions: upright example referenceZ, zero-density self-weight, near-parallel projection, and anisotropic thermal guard", () => {
  const beam = loadExample("simple-beam", "Upright beam").models[0];
  assert.deepEqual(beam.members[0].referenceZ, [0, 0, 1]);
  const { model: baseModel } = fixture(3);
  const swAction = load({ type: "self-weight", accelerationMS2: force(-9.80665), scope: { mode: "all-members" } }, { target: { kind: "model", id: baseModel.id } });
  const zeroRho = { ...baseModel, materials: [{ ...baseModel.materials[0], densityKgM3: 0 }], loads: [swAction] };
  const zeroRhoEv = createLoadQuery(zeroRho).forLoad(swAction)[0];
  assert.equal(zeroRhoEv.diagnostics.length, 0);
  assert.equal(zeroRhoEv.selfWeight?.massKg, 0);
  vec(zeroRhoEv.resultant?.forceN, [0, 0, 0]);
  const zeroGAction = load({ type: "self-weight", accelerationMS2: [0, 0, 0], scope: { mode: "all-members" } }, { target: { kind: "model", id: baseModel.id } });
  assert.equal(createLoadQuery({ ...baseModel, loads: [zeroGAction] }).forLoad(zeroGAction)[0].diagnostics[0]?.code, "load-value");
  const nearPar = evalOne(6, { ...line(-10000), lengthMetric: { kind: "projected", projectionAxis: [1, 1e-10, 0] } });
  assert.equal(nearPar.diagnostics[0]?.code, "load-zero-projection");
  vec(nearPar.resultant?.forceN, [0, 0, 0]);
  const timberModel = { ...baseModel, materials: [{ ...baseModel.materials[0], category: "timber", constitutiveModel: "linear-orthotropic", thermalExpansionPerK: 5e-6 }] };
  const timberEv = createLoadQuery(timberModel).forLoad(load({ type: "temperature", changeK: 30 }))[0];
  assert.equal(timberEv.thermal, undefined);
  assert.equal(timberEv.diagnostics[0]?.code, "load-thermal-material");
});
