import assert from "node:assert/strict";
import test from "node:test";
import { executeStructuralCommand, runStructuralTransaction } from "../src/lib/aks/structural/commands.ts";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { materialCatalog } from "../src/lib/aks/structural/materials/catalog.ts";
import { evaluateMaterial, sampleStressStrainCurve } from "../src/lib/aks/structural/materials/engine.ts";
import { copyMaterial, deserializeMaterialLibrary, materialCanBeAuthored, searchMaterials,
  serializeMaterialLibrary } from "../src/lib/aks/structural/materials/library.ts";
import { evaluateMemberStiffness } from "../src/lib/aks/structural/materials/member.ts";
import { convertMaterialValue } from "../src/lib/aks/structural/materials/units.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { evaluateSection } from "../src/lib/aks/structural/sections/engine.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { applyProjectChangeSet } from "../src/lib/aks/structural/transactions.ts";
import { structuralMaterialColor } from "../src/features/viewer/scene/physical-sections-layer.ts";

const material = { id: "steel-reference", label: "Aço sintético", provenance: { origin: "user" }, category: "steel",
  constitutiveModel: "linear-isotropic", elastic: { ePa: 200e9, poisson: 0.3 }, densityKgM3: 7850 };
const close = (actual, expected, tolerance = 1e-12) =>
  assert.ok(typeof actual === "number" && Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `${actual} differs from ${expected}`);
const evaluate = (elastic) => evaluateMaterial({ ...material, elastic });
const member = { type: "beam" };
function section(family, dimensionsM) {
  return evaluateSection({ id: family, label: family, category: "parametric", provenance: material.provenance,
    definition: { family, dimensionsM } });
}

test("independent E–ν, E–G, G–ν and K–G fixtures recover stable isotropic constants", () => {
  const g = 1000e9 / 13, k = 500e9 / 3;
  for (const pair of [{ ePa: 200e9, poisson: .3 }, { ePa: 200e9, gPa: g }, { gPa: g, poisson: .3 },
    { bulkPa: k, gPa: g }, { ePa: 200e9, bulkPa: k }, { bulkPa: k, poisson: .3 }]) {
    const result = evaluate(pair);
    assert.equal(result.status, "valid");
    close(result.analysis.ePa, 200e9);
    close(result.analysis.gPa, 76_923_076_923.076923);
    close(result.analysis.bulkPa, 166_666_666_666.66667);
    close(result.analysis.poisson, .3);
    close(result.lambdaPa, 115_384_615_384.61538);
  }
  const auxetic = evaluate({ ePa: 10e9, poisson: -.2 });
  close(auxetic.analysis.gPa, 6.25e9);
  close(auxetic.analysis.bulkPa, 2_380_952_380.952381);
  assert.ok(auxetic.lambdaPa < 0);
  assert.equal(evaluate({ ePa: 10e9, poisson: .495 }).status, "valid");
  assert.equal(evaluate({ ePa: 10e9, poisson: .5 - Number.EPSILON }).status, "invalid");
  assert.equal(evaluate({ ePa: 9e9, bulkPa: 1e9 }).status, "invalid");
  close(evaluate({ ePa: 299_999_999_400, gPa: 100e9 }).analysis.bulkPa, 16_666_666_633_333_333_333, 1e-12);
});

test("redundant declared values survive; rounded inputs and unresolved conflicts have distinct behavior", () => {
  const rounded = evaluate({ ...material.elastic, gPa: 77e9 });
  assert.equal(rounded.declared.gPa, 77e9);
  assert.equal(rounded.issues[0].severity, "info");
  assert.ok(rounded.readiness.linearIsotropicElastic);
  close(rounded.analysis.gPa, 1000e9 / 13);
  for (const [gPa, severity] of [[78.5e9, "warning"], [95e9, "error"]]) {
    const result = evaluate({ ...material.elastic, gPa });
    assert.equal(result.declared.gPa, gPa);
    assert.equal(result.issues[0].severity, severity);
    assert.equal(result.analysis.gPa, undefined);
    assert.equal(result.readiness.linearIsotropicElastic, false);
    assert.equal(result.status, severity === "warning" ? "inconsistent" : "invalid");
  }
  assert.equal(evaluate({ ...material.elastic, bulkPa: 250e9 }).status, "invalid");
  assert.equal(evaluateMaterial({ ...material, importConflicts: ["gPa"] }).analysis.ePa, undefined);
});

test("singular inputs, NaN, Infinity, loss of representability and impossible strengths are diagnosed", () => {
  for (const poisson of [-1.001, -1, .5, .9, NaN, Infinity]) assert.equal(evaluate({ ePa: 10e9, poisson }).status, "invalid");
  for (const ePa of [-1, 0, NaN, Infinity, Number.MIN_VALUE]) assert.equal(evaluate({ ePa, poisson: .3 }).status, "invalid");
  assert.equal(evaluate({ ePa: Number.MAX_VALUE, poisson: .499 }).status, "invalid");
  assert.equal(evaluate({ ePa: 300e9, gPa: 100e9 }).status, "invalid");
  assert.equal(evaluate({ gPa: Number.MAX_VALUE / 4, bulkPa: Number.MAX_VALUE / 3 }).status, "valid");
  assert.equal(evaluateMaterial({ ...material, densityKgM3: -1 }).status, "invalid");
  assert.equal(evaluateMaterial({ ...material, strength: { yieldPa: 350e6, ultimatePa: 300e6 } }).status, "invalid");
});

test("input/display dimensions round-trip, and gravity and density remain independent of elasticity", () => {
  assert.equal(convertMaterialValue("ePa", 200, "GPa", "Pa"), 200_000_000_000);
  assert.equal(convertMaterialValue("gPa", 77_000, "MPa", "GPa"), 77);
  assert.equal(convertMaterialValue("ePa", 210e9, "Pa", "MPa"), 210_000);
  assert.equal(convertMaterialValue("unitWeightNPerM3", 25, "kN/m³", "N/m³"), 25_000);
  assert.equal(convertMaterialValue("densityKgM3", 7.85, "g/cm³", "kg/m³"), 7850);
  close(convertMaterialValue("thermalExpansionPerK", 12, "µm/(m·K)", "1/K"), 12e-6);
  assert.equal(convertMaterialValue("poisson", .3, "MPa", "1"), null);
  assert.equal(convertMaterialValue("ePa", Number.MAX_VALUE, "GPa", "Pa"), null);
  assert.equal(convertMaterialValue("ePa", Number.MIN_VALUE, "Pa", "GPa"), null);
  close(convertMaterialValue("ePa", 1, "ksi", "Pa"), 6_894_757.293168);
  assert.equal(convertMaterialValue("densityKgM3", 2.5, "t/m³", "kg/m³"), 2500);
  assert.equal(convertMaterialValue("thermalExpansionPerK", .00001, "1/°C", "1/K"), .00001);
  close(evaluateMaterial(material).analysis.unitWeightNPerM3, 76_982.2025);
  close(evaluateMaterial(material, 10).analysis.unitWeightNPerM3, 78_500);
  const weightOnly = { ...material, densityKgM3: undefined, unitWeightNPerM3: 24_516.625 };
  close(evaluateMaterial(weightOnly).analysis.densityKgM3, 2500);
  assert.equal(evaluateMaterial(weightOnly, 0).readiness.selfWeight, false);
  assert.equal(evaluateMaterial({ ...material, densityKgM3: 0 }).analysis.unitWeightNPerM3, 0);
  const rounded = evaluateMaterial({ ...material, densityKgM3: 2500, unitWeightNPerM3: 25e3 });
  assert.equal(rounded.declared.unitWeightNPerM3, 25_000);
  close(rounded.analysis.unitWeightNPerM3, 24_516.625);
  assert.equal(evaluateMaterial({ ...material, densityKgM3: 2500, unitWeightNPerM3: 30e3 }).readiness.selfWeight, false);
});

test("constitutive validity controls the elastic chart; incomplete and unsupported inputs retain evidence", () => {
  const points = sampleStressStrainCurve(evaluateMaterial(material));
  assert.deepEqual(points, [{ strain: -.002, stressPa: -400e6 }, { strain: 0, stressPa: 0 }, { strain: .002, stressPa: 400e6 }]);
  const timber = { ...material, category: "timber", constitutiveModel: "linear-orthotropic" };
  assert.equal(evaluateMaterial(timber).status, "unsupported");
  assert.equal(sampleStressStrainCurve(evaluateMaterial(timber)), null);
  assert.ok(evaluateMaterial({ ...timber, constitutiveModel: "linear-isotropic" }).issues.some(({ code }) => code === "material-idealization"));
  assert.equal(evaluate({ ePa: 30e9 }).analysis.gPa, undefined);
  assert.equal(evaluateMaterial({ ...material, constitutiveModel: undefined }).readiness.solverSupportedModel, false);
});

test("centroidal mechanics match a rectangular oracle, rotated inertia, and gravity with no implicit loads", () => {
  const rectangular = section("rectangle", { b: .1, h: .2 });
  const result = evaluateMemberStiffness(rectangular, evaluateMaterial(material), member, 3);
  close(result.eaN, 4e9);
  close(result.eiyNm2, 40e6 / 3);
  close(result.eizNm2, 10e6 / 3);
  close(result.eiyzNm2, 0);
  close(result.massKgPerM, 157);
  close(result.massKg, 471);
  close(result.weightN, 4618.93215);
  assert.ok(result.gjNm2 > 0);
  assert.equal(result.gayN, null);
  assert.equal(result.gazN, null);
  const rotated = evaluateMemberStiffness(rectangular, evaluateMaterial(material), { ...member, sectionRotationRad: Math.PI / 4 });
  close(rotated.eiyNm2, 25e6 / 3);
  close(rotated.eizNm2, 25e6 / 3);
  close(rotated.eiyzNm2, -5e6);
  assert.equal(rotated.massKg, null);
});

test("metal profile, hollow section and asymmetric CAD polygon match independent area and inertia oracles", () => {
  const profile = section("i", { b: .15, h: .3, tw: .008, tf: .012 });
  const hollow = section("rhs", { b: .1, h: .2, t: .005 });
  const values = evaluateMaterial(material);
  close(evaluateMemberStiffness(profile, values, member).eaN, 1_161_600_000);
  close(evaluateMemberStiffness(hollow, values, member).eaN, 580_000_000);
  const polygon = evaluateSection({ id: "custom", label: "DXF", category: "custom", provenance: { origin: "cad" },
    geometry: { outer: [[[20, 40], [20.2, 40], [20, 40.4]]], holes: [], toleranceM: 1e-8, referenceOriginM: [0, 0] } });
  const result = evaluateMemberStiffness(polygon, values, member);
  close(result.eaN, 8e9);
  close(result.eiyNm2, 200e9 * .2 * .4 ** 3 / 36);
  close(result.eiyzNm2, -200e9 * .2 ** 2 * .4 ** 2 / 72);
  assert.equal(result.gjNm2, null);
  close(evaluateMemberStiffness(polygon, values, { ...member, sectionReflected: true }).eiyzNm2, -result.eiyzNm2);
  assert.equal(evaluateMemberStiffness(profile, evaluateMaterial({ ...material, elastic: undefined }), member).eaN, null);
});

test("shared definitions, replacement, stale revision, deletion protection, rollback and byte-exact undo", () => {
  const project = structuralExample("portal", "Portal", true);
  const model = project.models[0], ids = model.members.map(({ id }) => id);
  const run = (before, ...commands) => runStructuralTransaction(before, model.id, commands);
  const failed = run(project, { type: "create-material", material }, { type: "assign-material", memberIds: [...ids, "missing"], materialId: material.id });
  assert.equal(failed.error, "missing-entity");
  assert.deepEqual(project.models[0].materials, []);
  const created = run(project, { type: "create-material", material }, { type: "assign-material", memberIds: ids, materialId: material.id });
  assert.equal(created.ok, true);
  assert.equal(created.project.models[0].materials.length, 1);
  assert.equal(created.project.models[0].loads.length, 0);
  const read = (p) => structuralQuery(p.models[0]);
  const first = read(created.project).getMemberStiffness(ids[0]).eaN;
  const updated = run(created.project, { type: "update-material", id: material.id, expectedRevision: 1,
    material: { ...material, elastic: { ePa: 100e9, poisson: .3 } } });
  assert.equal(read(updated.project).getMaterialMembers(material.id).length, ids.length);
  close(read(updated.project).getMemberStiffness(ids[0]).eaN, first / 2);
  assert.equal(run(updated.project, { type: "update-material", id: material.id, expectedRevision: 1, material }).error, "stale-material");
  assert.equal(run(updated.project, { type: "delete-material", id: material.id }).error, "has-dependencies");
  const duplicate = run(updated.project, { type: "duplicate-material", id: material.id, newId: "backup", label: "Backup" });
  const deleted = run(duplicate.project, { type: "delete-material", id: material.id, replacementId: "backup" });
  assert.ok(deleted.project.models[0].members.every(({ materialId }) => materialId === "backup"));
  const restored = applyProjectChangeSet(deleted.project, deleted.changeSet, "inverse");
  assert.equal(serializeStructuralProject(restored), serializeStructuralProject(duplicate.project));
  assert.equal(serializeStructuralProject(applyProjectChangeSet(restored, deleted.changeSet)), serializeStructuralProject(deleted.project));
  const replaced = run(updated.project, { type: "replace-material-definition", id: material.id, expectedRevision: 2, material });
  close(read(replaced.project).getMemberStiffness(ids[0]).eaN, first);
  assert.deepEqual(read(replaced.project).getMaterialMembers(material.id).map(({ id }) => id), ids);
});

test("IFC assignments restore without modifying evidence and protect original definition IDs", () => {
  const project = structuralExample("portal", "Portal", true, true);
  const base = project.models[0], originalId = base.materials[0].id;
  const member = { ...base.members[0], provenance: { origin: "ifc-declared" } };
  const original = { ...project, models: [{ ...base, members: [member, ...base.members.slice(1)] }] };
  const run = (p, command) => executeStructuralCommand(p, base.id, command);
  const replacement = run(original, { type: "create-material", material });
  const assigned = run(replacement.project, { type: "assign-material", memberIds: [member.id], materialId: material.id });
  assert.equal(assigned.project.models[0].modifications[0].original.materialAssignment.materialId, originalId);
  assert.equal(run(assigned.project, { type: "delete-material", id: originalId, replacementId: material.id }).error, "has-dependencies");
  const restored = run(assigned.project, { type: "restore-imported-material", memberIds: [member.id] });
  assert.equal(restored.project.models[0].members[0].materialId, originalId);
  assert.equal(restored.project.models[0].modifications, undefined);
});

test("native persistence validates old and V0.3.3 data, portable provenance and catalog identity", () => {
  const project = structuralExample("beam", "Native example", true, true);
  const native = serializeStructuralProject(project);
  assert.equal(serializeStructuralProject(deserializeStructuralProject(native)), native);
  const legacy = structuralExample("beam", "Legacy", true);
  assert.deepEqual(deserializeStructuralProject(serializeStructuralProject(legacy)), JSON.parse(JSON.stringify(legacy)));
  const malformed = native.replace('"materialId": "aks-example-beam/manual/material-reference"', '"materialId": "orphan"');
  assert.throws(() => deserializeStructuralProject(malformed), /project-references/);
  for (const [field, value] of [["category", "generic"], ["constitutiveModel", "linear-isotropic"]]) {
    assert.throws(() => deserializeStructuralProject(native.replace(`"${field}": "${value}"`, `"${field}": "invalid-enum"`)), /project-schema/);
  }
  const library = serializeMaterialLibrary(materialCatalog);
  assert.equal(serializeMaterialLibrary(deserializeMaterialLibrary(library)), library);
  assert.throws(() => deserializeMaterialLibrary(library.replace('"units": "SI"', '"units": "US"')), /invalid-material-library/);
  assert.throws(() => serializeMaterialLibrary([material, material]), /invalid-material-library/);
  assert.ok(materialCatalog.every((item) => item.catalog.license && materialCanBeAuthored(item)));
  assert.equal(searchMaterials([material], "aco sint", "steel").length, 1);
  const original = { ...material, imported: true, provenance: { origin: "ifc-declared", references: [{ sourceId: "IFC", className: "IfcMaterial", expressId: 4 }] },
    declared: { Modulus: { value: 200, unit: "GPa", reference: { sourceId: "IFC", className: "IfcPropertySingleValue", expressId: 5 } } } };
  const copy = copyMaterial(original, "portable");
  assert.equal(copy.provenance.references, undefined);
  assert.deepEqual(copy.declared, original.declared);
  assert.equal(copy.imported, undefined);
  assert.doesNotThrow(() => serializeMaterialLibrary([copy]));
});

test("placement, reflection and occurrence rotation agree with integration of transformed triangles", () => {
  const evaluation = evaluateMaterial(material);
  const base = { id: "p", label: "profile", category: "catalog", provenance: material.provenance,
    definition: { family: "i", dimensionsM: { b: .15, h: .30, tw: .008, tf: .012 } },
    properties: { shearAreaYM2: .003, shearAreaZM2: .005 } };
  const at = (p) => evaluateSection({ ...base, placement: { originM: [2, -3], rotationRad: p } });
  const at90 = evaluateMemberStiffness(at(Math.PI / 2), evaluation, member);
  const occurrence90 = evaluateMemberStiffness(at(0), evaluation, { ...member, sectionRotationRad: Math.PI / 2 });
  assert.deepEqual(at90, occurrence90);
  assert.ok(Object.is(at90.eiyzNm2, 0));
  assert.ok(Object.is(evaluateMemberStiffness(at(0), evaluation, member).eiyzNm2, 0));
  close(at90.gayN, evaluation.analysis.gPa * .005);
  close(at90.gazN, evaluation.analysis.gPa * .003);
  const a = Math.PI / 6, b = Math.PI / 4;
  const triangle = [[0, 0], [.23, .002], [.02, .41]];
  const transformed = triangle.map(([y, z]) => {
    const u = -(y * Math.cos(a) - z * Math.sin(a) + .1), v = y * Math.sin(a) + z * Math.cos(a) - .2;
    return [u * Math.cos(b) - v * Math.sin(b), u * Math.sin(b) + v * Math.cos(b)];
  });
  const center = [0, 1].map((axis) => transformed.reduce((sum, p) => sum + p[axis], 0) / 3);
  const centered = transformed.map(([y, z]) => [y - center[0], z - center[1]]);
  const area = (.23 * .41 - .002 * .02) / 2;
  // Exact second moments over a triangle from its three edge midpoints.
  const samples = centered.map((p, i) => p.map((v, axis) => (v + centered[(i + 1) % 3][axis]) / 2));
  const expected = (f) => area * samples.reduce((sum, [y, z]) => sum + f(y, z), 0) / 3 * material.elastic.ePa;
  const custom = evaluateSection({ ...base, category: "custom", definition: undefined,
    geometry: { outer: [triangle], holes: [], toleranceM: 1e-8 }, placement: { originM: [.1, -.2], rotationRad: a } });
  const result = evaluateMemberStiffness(custom, evaluation, { ...member, sectionReflected: true, sectionRotationRad: b });
  close(result.eiyNm2, expected((_, z) => z*z));
  close(result.eizNm2, expected((y) => y*y));
  close(result.eiyzNm2, expected((y, z) => y*z));
  assert.equal(result.gayN, null);
  const tiny = evaluateMemberStiffness(at(0), evaluation, { ...member, sectionRotationRad: 1e-14 });
  assert.notEqual(tiny.eiyzNm2, 0);
});

test("material colors respect explicit appearance in either theme", () => {
  for (const dark of [false, true]) {
    assert.equal(structuralMaterialColor({ ...material, appearance: { colorHex: "#123456" } }, dark), "#123456");
    assert.equal(structuralMaterialColor({ ...material, appearance: { colorHex: "invalid" } }, dark), structuralMaterialColor(material, dark));
  }
  assert.equal(evaluateMaterial(materialCatalog.find(({ id }) => id === "catalog/timber-c20")).status, "unsupported");
  assert.equal(evaluateMaterial(materialCatalog.find(({ id }) => id === "catalog/masonry")).readiness.linearIsotropicElastic, false);
});
