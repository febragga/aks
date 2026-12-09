import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after } from "node:test";
import * as runtime from "web-ifc";
import { createIfcFixture, ifcBytes } from "../scripts/ifc-fixture.mjs";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { evaluateMaterial } from "../src/lib/aks/structural/materials/engine.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";

const api = new runtime.IfcAPI();
await api.Init();
api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
after(() => api.Dispose());
const add = (source, extra) => source.replace(/ENDSEC;\s*END-ISO-10303-21;/, extra + "\nENDSEC;\nEND-ISO-10303-21;");
const sample = await readFile(new URL("../public/samples/aks-analytical-frame.ifc", import.meta.url), "utf8");
function parse(source) {
  const bytes = ifcBytes(source);
  const doc = extractIfc(api, runtime, bytes, defaultImportLimits).document;
  const index = indexIfc(doc);
  const project = structuralProjectFromIfc({ ...doc, index }, { name: "Synthetic IFC", sha256: "material-fixture", hasPhysical: true });
  assert.equal(new TextDecoder().decode(bytes), source);
  const native = serializeStructuralProject(project);
  assert.equal(serializeStructuralProject(deserializeStructuralProject(native)), native);
  return { doc, index, model: project.models[0] };
}
const materialsByExpressId = (model) => new Map(model.materials.map((item) => [item.provenance.references[0].expressId, item]));

test("IFC4 materials preserve explicit stress units, ratios, provenance and unsupported composition", () => {
  const { model } = parse(add(sample, `
#301=IFCSIUNIT(*,.PRESSUREUNIT.,.MEGA.,.PASCAL.);
#302=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(33000.),#301);
#303=IFCPROPERTYSINGLEVALUE('PoissonRatio',$,IFCRATIOMEASURE(0.2),$);
#304=IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,(#302,#303,#311),#30);
#305=IFCPROPERTYSINGLEVALUE('CompressiveStrength',$,IFCPRESSUREMEASURE(30.),#301);
#306=IFCMATERIALPROPERTIES('Pset_MaterialConcrete',$,(#305),#30);
#308=IFCSIUNIT(*,.THERMODYNAMICTEMPERATUREUNIT.,$,.KELVIN.);
#309=IFCDERIVEDUNITELEMENT(#308,-1);
#310=IFCDERIVEDUNIT((#309),.THERMALEXPANSIONCOEFFICIENTUNIT.,$);
#311=IFCPROPERTYSINGLEVALUE('ThermalExpansionCoefficient',$,IFCTHERMALEXPANSIONCOEFFICIENTMEASURE(0.00001),#310);
#312=IFCDERIVEDUNITELEMENT(#10,1);
#313=IFCDERIVEDUNITELEMENT(#6,-3);
#314=IFCDERIVEDUNIT((#312,#313),.MASSDENSITYUNIT.,$);
#315=IFCPROPERTYSINGLEVALUE('MassDensity',$,IFCMASSDENSITYMEASURE(2500.),#314);
#316=IFCMATERIALPROPERTIES('Pset_MaterialCommon',$,(#315),#30);
`));
  const mats = materialsByExpressId(model), concrete = mats.get(30);
  assert.equal(concrete.elastic.ePa, 33e9);
  assert.equal(concrete.elastic.poisson, .2);
  assert.equal(concrete.strength.compressionPa, 30e6);
  assert.equal(concrete.thermalExpansionPerK, 1e-5);
  assert.equal(concrete.densityKgM3, 2500);
  assert.equal(evaluateMaterial(concrete).analysis.gPa, 13.75e9);
  assert.deepEqual(concrete.propertySources.ePa.original, { value: 33000, unit: "MPa" });
  const profileSet = mats.get(37);
  assert.equal(profileSet.composition.root.className, "IfcMaterialProfileSet");
  assert.ok(profileSet.composition.records.some(({ reference }) => reference.expressId === 36));
  assert.equal(evaluateMaterial(profileSet).analysis.ePa, undefined);
  assert.equal(model.members[0].materialId, concrete.id);
  assert.equal(mats.get(31).elastic.ePa, undefined);
});

test("IFC property unit conflicts retain every declaration and block inference from redundant values", () => {
  const { model } = parse(add(sample, `
#301=IFCSIUNIT(*,.PRESSUREUNIT.,.MEGA.,.PASCAL.);
#302=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(200000.),#301);
#303=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(210000.),#301);
#304=IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,(#302),#31);
#305=IFCMATERIALPROPERTIES('Second source',$,(#303),#31);
#306=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(33000.),$);
#307=IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,(#306),#30);
`));
  const mats = materialsByExpressId(model);
  assert.deepEqual(mats.get(31).importConflicts, ["ePa"]);
  assert.deepEqual(Object.values(mats.get(31).declared).map(({ value }) => value).sort(), [200000, 210000]);
  assert.equal(mats.get(31).elastic.ePa, undefined);
  assert.equal(mats.get(30).elastic.ePa, undefined);
  assert.equal(Object.values(mats.get(30).declared)[0].siValue, undefined);
  assert.ok(model.importDiagnostics.some(({ code }) => code === "ambiguous-property"));
});

test("IFC2x3 extracts direct mechanical, steel, concrete, density and extended properties", () => {
  const source = createIfcFixture({ schema: "IFC2X3" }).replace("IFCUNITASSIGNMENT((#10))", "IFCUNITASSIGNMENT((#10,#301,#303))");
  const { model, doc } = parse(add(source, `
#301=IFCSIUNIT(*,.PRESSUREUNIT.,.MEGA.,.PASCAL.);
#302=IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.);
#303=IFCDERIVEDUNIT((#304,#305),.MASSDENSITYUNIT.,$);
#304=IFCDERIVEDUNITELEMENT(#302,1);
#305=IFCDERIVEDUNITELEMENT(#10,-3);
#310=IFCMATERIAL('Test steel');
#311=IFCMECHANICALSTEELMATERIALPROPERTIES(#310,$,200000.,76923.07692307692,0.3,$,250.,400.,$,$,$,$,$);
#312=IFCGENERALMATERIALPROPERTIES(#310,$,$,7850.);
#313=IFCMATERIAL('Test concrete');
#314=IFCMECHANICALCONCRETEMATERIALPROPERTIES(#313,$,33000.,$,0.2,$,30.,$,$,$);
#315=IFCPROPERTYSINGLEVALUE('TensileStrength',$,IFCPRESSUREMEASURE(3.),#301);
#316=IFCEXTENDEDMATERIALPROPERTIES(#313,(#315),$,'Tension evidence');
`));
  assert.equal(doc.units.PRESSUREUNIT?.label, "MPa");
  const mats = materialsByExpressId(model);
  assert.equal(mats.get(310).elastic.ePa, 200e9);
  assert.equal(mats.get(310).densityKgM3, 7850);
  assert.equal(mats.get(310).strength.yieldPa, 250e6);
  assert.equal(mats.get(310).strength.ultimatePa, 400e6);
  assert.equal(mats.get(313).strength.compressionPa, 30e6);
  assert.equal(mats.get(313).strength.tensionPa, 3e6);
  assert.equal(evaluateMaterial(mats.get(310)).readiness.linearIsotropicElastic, true);
});

test("type and occurrence material conflict follows IFC precedence and retains both relations", () => {
  const { model, index } = parse(add(sample, `
#301=IFCSIUNIT(*,.PRESSUREUNIT.,.MEGA.,.PASCAL.);
#302=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(33000.),#301);
#303=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(210000.),#301);
#304=IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,(#302),#30);
#305=IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,(#303),#31);
#310=IFCBEAMTYPE('0000000000000000000310',$,'Analytical type',$,$,$,$,$,$,.BEAM.);
#311=IFCRELDEFINESBYTYPE('0000000000000000000311',$,$,$,(#225),#310);
#312=IFCRELASSOCIATESMATERIAL('0000000000000000000312',$,$,$,(#310),#31);
`));
  const assigned = index.materialAssignment(225);
  assert.deepEqual(assigned.effective.map(({ expressId }) => expressId), [37]);
  assert.deepEqual(assigned.overridden.map(({ expressId }) => expressId), [31]);
  const column = model.members[0];
  const mats = materialsByExpressId(model);
  assert.equal(column.materialId, mats.get(30).id);
  assert.equal(mats.get(30).elastic.ePa, 33e9);
  assert.equal(mats.get(31).elastic.ePa, 210e9);
  assert.deepEqual(column.ifcMaterialAssociations.map(({ expressId }) => expressId), [234, 312]);
  assert.ok(model.importDiagnostics.some(({ evidence }) => evidence?.includes("occurrence-material-overrides-type")));
});

test("IFC category, suggested names and confirmed isotropic models remain distinct", () => {
  const legacy = createIfcFixture({ schema: "IFC2X3" }).replace("IFCUNITASSIGNMENT((#10))", "IFCUNITASSIGNMENT((#10,#301))");
  const { model } = parse(add(legacy, `
#301=IFCSIUNIT(*,.PRESSUREUNIT.,.MEGA.,.PASCAL.);
#310=IFCMATERIAL('A36 Steel');
#311=IFCMECHANICALMATERIALPROPERTIES(#310,$,200000.,$,0.3,$);
`));
  const unknown = materialsByExpressId(model).get(310);
  assert.equal(unknown.category, "generic");
  assert.equal(unknown.suggestedCategory, "steel");
  assert.equal(unknown.elastic.ePa, 200e9);
  assert.ok(evaluateMaterial(unknown).issues.some(({ code }) => code === "unconfirmed-constitutive-model"));
  assert.equal(evaluateMaterial({ ...unknown, constitutiveModel: "linear-isotropic", idealizationSource: "user-confirmed" }).analysis.ePa, 200e9);

  const data = add(sample, `
#301=IFCSIUNIT(*,.PRESSUREUNIT.,.MEGA.,.PASCAL.);
#302=IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(33000.),#301);
#303=IFCPROPERTYSINGLEVALUE('PoissonRatio',$,IFCRATIOMEASURE(0.2),$);
#304=IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,(#302,#303),#30);
`);
  for (const [label, expected, supported] of [["Structural Steel", "steel", true], ["Concreto Armado", "concrete", true],
    ["Béton armé", "concrete", true], ["Aço Estrutural", "steel", true], ["Madeira", "timber", false], ["Maçonnerie", "masonry", false]]) {
    const { model: parsed } = parse(data.replace("$,'Concrete')", `$,'${label}')`));
    const imported = materialsByExpressId(parsed).get(30);
    assert.equal(imported.category, expected);
    assert.equal(evaluateMaterial(imported).readiness.linearIsotropicElastic, supported);
  }
  const memberWithoutMaterial = parse(data.replace(/^#234=.*\r?\n/m, "")).model;
  assert.ok(memberWithoutMaterial.importDiagnostics.some(({ code, severity }) =>
    code === "physical-material-without-analytical-assignment" && severity === "info"));
  assert.equal(memberWithoutMaterial.members[0].materialId, undefined);
});
