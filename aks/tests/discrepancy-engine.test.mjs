import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import * as runtime from "web-ifc";
import { inspectDiscrepancies } from "../src/lib/aks/structural/discrepancies.ts";
import { loadExample } from "../src/lib/aks/structural/loads/examples.ts";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { ifcDiscrepancyInput } from "../src/features/viewer/scene/ifc-discrepancy-input.ts";

test("declared axis, SI material properties and missing evidence produce distinct diagnoses", () => {
  const seed = loadExample("combined", "Discrepancies").models[0];
  const member = { ...seed.members[0], endOffsetsM: { start: [.25, 0, 0] } };
  const section = seed.sections.find((item) => item.id === member.sectionId);
  const material = seed.materials.find((item) => item.id === member.materialId);
  const reference = { sourceId: "ifc-A", expressId: 17, className: "IfcBeam" };
  const ref = (analyticalId, physical) => ({ analyticalId, physical, method: "ifc-explicit", relation: { ...physical, expressId: 50 } });
  const model = { ...seed, members: [member, { ...member, id: "blocked", endOffsetsM: { start: [0, .5, 0] } }],
    nodes: [{ ...seed.nodes[0], id: member.startNodeId, position: [0, 0, 0] }, { ...seed.nodes[1], id: member.endNodeId, position: [3, 0, 0] }],
    physicalAssociations: [ref(member.id, reference), ref(member.id, { ...reference, expressId: 100 })] };
  const evidence = [{ id: "ifcMesh", reference, axis: [[0, .25, 0], [3, .5, 0]],
    material: { ...material, id: "different-id", densityKgM3: 2400 }, materialDeclared: true,
    section: section?.definition ? { definition: { ...section.definition, dimensionsM: Object.fromEntries(Object.entries(section.definition.dimensionsM).map(([key, value]) => [key, value * 1.5])) } } : undefined },
  { id: "orph", reference: { ...reference, expressId: 18 } }];
  const items = inspectDiscrepancies(model, evidence, .001);
  const category = (name) => items.find((item) => item.category === name);
  assert.equal(category("end-offset-present").value, .25);
  assert.equal(category("end-offset-present").status, "observation");
  assert.equal(category("eccentricity-blocked").status, "proven-divergence");
  assert.equal(category("geometric-axis-deviation").value, .5);
  assert.equal(category("orientation-mismatch").status, "proven-divergence");
  assert.equal(category("material-divergence").status, "proven-divergence");
  assert.equal(category("section-missing-or-divergent").status, "proven-divergence");
  assert.equal(category("incomplete-ifc-reference").status, "not-evaluated");
  assert.equal(category("analytical-without-physical").status, "absence");
  assert.equal(category("physical-without-analytical").physicalId, "orph");
  const noAxis = inspectDiscrepancies(model, [{ ...evidence[0], axis: undefined }], .001);
  assert.equal(noAxis.find((item) => item.category === "geometric-axis-deviation").status, "not-evaluated");
});

test("IFC discrepancy fixture has an explicit physical axis in SI and separately declared material", async () => {
  const api = new runtime.IfcAPI();
  await api.Init();
  api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
  try {
    const bytes = await readFile(new URL("../examples/dual-view/material-axis-mismatch.ifc", import.meta.url));
    const doc = extractIfc(api, runtime, Uint8Array.from(bytes).buffer, defaultImportLimits).document;
    const index = indexIfc(doc);
    const project = structuralProjectFromIfc({ ...doc, index }, { name: "Fixture", sha256: "dual-view-fixture", hasPhysical: true });
    const expressToComponent = new Map(doc.parts.map(([id]) => [id, String(id)]));
    const physical = ifcDiscrepancyInput({ ...doc, index, expressToComponent }, project.sources[0].id, project.toleranceM);
    const model = project.models.find((item) => item.members.length === 2);
    const results = inspectDiscrepancies(model, physical, project.toleranceM);
    assert.deepEqual(physical.find(({ id }) => id === "84").axis, [[0, .2, 3.45], [6, .2, 3.45]]);
    assert.equal(results.find((item) => item.physicalId === "84" && item.category === "material-divergence").status, "proven-divergence");
    const axis = results.find((item) => item.physicalId === "84" && item.category === "geometric-axis-deviation");
    assert.equal(axis.status, "proven-divergence");
    assert.ok(Math.abs(axis.value - .2) < 1e-12);
  } finally { api.Dispose(); }
});
