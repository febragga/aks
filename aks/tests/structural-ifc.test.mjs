import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as runtime from "web-ifc";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { buildAnalyticalDataInventory } from "../src/lib/aks/analytical-inventory.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { evaluateSection } from "../src/lib/aks/structural/sections/engine.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { buildIfcScene } from "../src/lib/geogen/importers/ifc/scene.ts";

const api = new runtime.IfcAPI();
await api.Init();
api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
after(() => api.Dispose());
const sample = (name) => readFile(new URL("../public/samples/aks-" + name + "-frame.ifc", import.meta.url), "utf8");
const analytical = await sample("analytical");
const extract = (source) => extractIfc(api, runtime, new TextEncoder().encode(source).buffer, defaultImportLimits).document;
const adapt = (doc, hash = "reference") => structuralProjectFromIfc({ ...doc, index: indexIfc(doc) },
  { name: "Reference IFC", sha256: hash, hasPhysical: doc.parts.length > 0 });

test("explicit IFC4 reference topology, supports, material/profile and many-to-many physical links", async () => {
  const doc = extract(analytical.replace("ENDSEC;\nEND-ISO-10303-21;", `
#235=IFCRELASSIGNSTOPRODUCT('1AnPh30000000000000003',#5,$,$,(#225,#226),$,#88);
ENDSEC;
END-ISO-10303-21;`));
  assert.ok(doc.structuralResources.some(({ className }) => className === "IfcVertexPoint"));
  assert.ok(doc.parts.length >= 10);
  assert.ok(doc.parts.every(([id]) => id < 200));
  const project = adapt(doc);
  const [model] = project.models;
  const query = structuralQuery(model);
  assert.deepEqual(model.nodes.map(({ position }) => position), [[0, 0, 0], [0, 0, 3.45], [6, 0, 3.45]]);
  const [column, beam] = model.members;
  assert.equal(query.getMemberLength(column.id), 3.45);
  assert.equal(query.getMemberLength(beam.id), 6);
  assert.equal(query.getMemberFrame(column.id).basis, "declared");
  assert.deepEqual(query.getMemberFrame(column.id).z.map((value) => value + 0), [1, 0, 0]);
  assert.equal(query.getMemberFrame(beam.id).basis, "declared");
  assert.equal(column.endNodeId, beam.startNodeId);
  assert.equal(query.getConnectedComponents().length, 1);
  assert.equal(model.connections.length, 4);
  assert.deepEqual(Object.values(model.supports[0].conditions).map(({ type }) => type), Array(6).fill("fixed"));
  assert.equal(query.getMemberSection(column.id).dimensionsM.XDim, 0.4);
  assert.equal(query.getMemberSection(column.id).properties.areaM2, undefined);
  assert.equal(query.getMemberMaterial(column.id).elastic.ePa, undefined);
  assert.deepEqual(query.getPhysicalAssociations(beam.id).map(({ physical }) => physical.expressId), [84, 88]);
  assert.equal(query.getAnalyticalAssociations(project.sources[0].id, 88).length, 2);
  assert.equal(query.getSourceReferences(beam.id)[0].globalId, "1AnM200000000000000002");
  const native = serializeStructuralProject(project);
  assert.equal(serializeStructuralProject(deserializeStructuralProject(native)), native);
  assert.equal(adapt(doc).models[0].members[1].id, beam.id);
  assert.notEqual(adapt(doc, "other-source").models[0].members[1].id, beam.id);
  const scene = await buildIfcScene(doc, "Reference IFC", "reference");
  try {
    assert.ok(scene.ifc.expressToComponent.has(84));
    assert.ok(!scene.objectByComponentId.has(scene.ifc.expressToComponent.get(226)));
    const inventory = buildAnalyticalDataInventory({ index: scene.ifc.index, scope: scene.data.scope, schema: scene.ifc.schema });
    assert.equal(inventory.status, "structured-analytical");
    assert.equal(inventory.solverReady, false);
  } finally { scene.dispose(); }
});

test("physical-only and partial legacy samples preserve evidence without fabricating nodes", async () => {
  const physical = extract(await sample("physical"));
  assert.equal(physical.structuralResources, undefined);
  const [empty] = adapt(physical).models;
  assert.deepEqual(empty.members, []);
  assert.deepEqual(empty.nodes, []);
  assert.equal(empty.importDiagnostics[0].code, "physical-only");
  const partial = extract(await sample("structural"));
  const model = adapt(partial).models[0];
  assert.deepEqual(model.members, []);
  assert.deepEqual(model.nodes, []);
  assert.equal(model.importDiagnostics.filter(({ code }) => code === "unsupported-representation").length, 4);
  assert.ok(model.retained.some(({ attributes }) => attributes.AppliedLoad === "#151"));
  assert.ok(model.retained.some(({ provenance }) => provenance.references[0].className === "IfcStructuralLoadSingleForce"));
});

test("IFC profile evaluation retains explicit assignment, positions, and original geometry", () => {
  const source = analytical.replace("ENDSEC;\nEND-ISO-10303-21;", `
#236=IFCRELASSOCIATESMATERIAL('1AnMt20000000000000002',#5,$,$,(#226),#39);
ENDSEC;
END-ISO-10303-21;`);
  const doc = extract(source);
  const physicalParts = JSON.stringify(doc.parts);
  const project = adapt(doc);
  const model = project.models[0];
  const query = structuralQuery(model);
  const column = query.getMemberSection(model.members[0].id);
  const beam = query.getMemberSection(model.members[1].id);
  assert.deepEqual(column.placement, { originM: [0, 0], rotationRad: 0 });
  assert.ok(Math.abs(evaluateSection(column).calculated.area.value - .16) < 1e-15);
  assert.equal(beam.profileType, "IfcIShapeProfileDef");
  assert.equal(beam.definition.dimensionsM.r, .015);
  assert.equal(evaluateSection(beam).calculated.area.method, "arc-chords");
  assert.equal(evaluateSection(beam).declared.area.value, null);
  assert.equal(JSON.stringify(doc.parts), physicalParts);
  assert.equal(deserializeStructuralProject(serializeStructuralProject(project)).models[0].members[1].sectionId, beam.id);
});

test("nested rotated placement and millimetres resolve to SI and transform the declared local Z", () => {
  const source = analytical
    .replace("#6=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);", "#6=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);")
    .replace("#201=IFCCARTESIANPOINT((0.,0.,3.45));", "#201=IFCCARTESIANPOINT((0.,0.,3450.));")
    .replace("#202=IFCCARTESIANPOINT((6.,0.,3.45));", "#202=IFCCARTESIANPOINT((6000.,0.,3450.));")
    .replaceAll(/(#22[1-6]=.*)(#45)(,|\);)/g, "$1#242$3")
    .replace("ENDSEC;\nEND-ISO-10303-21;", `
#240=IFCCARTESIANPOINT((10000.,20000.,0.));
#241=IFCAXIS2PLACEMENT3D(#240,#13,#71);
#242=IFCLOCALPLACEMENT(#25,#241);
ENDSEC;
END-ISO-10303-21;`);
  const [model] = adapt(extract(source)).models;
  assert.deepEqual(model.nodes.map(({ position }) => position), [[10, 20, 0], [10, 20, 3.45], [10, 26, 3.45]]);
  const query = structuralQuery(model);
  assert.deepEqual(query.getMemberFrame(model.members[0].id).z, [0, 1, 0]);
  assert.equal(query.getMemberLength(model.members[1].id), 6);
});

test("straight oriented edges preserve direction while complex edges and broken relations stay inspectable", () => {
  const source = analytical
    .replace("#206=IFCEDGE(#203,#204);", "#206=IFCEDGECURVE(#203,#204,#240,.T.);")
    .replace("#207=IFCEDGE(#204,#205);", "#207=IFCEDGECURVE(#204,#205,#242,.T.);")
    .replace("'Edge',(#206)", "'Edge',(#241)")
    .replace("#225,#222,$", "#225,$,$")
    .replace("ENDSEC;\nEND-ISO-10303-21;", `
#240=IFCPOLYLINE((#200,#201));
#241=IFCORIENTEDEDGE(*,*,#206,.F.);
#242=IFCPOLYLINE((#201,#200,#202));
ENDSEC;
END-ISO-10303-21;`);
  const project = adapt(extract(source));
  const [model] = project.models;
  assert.equal(model.members.length, 1);
  assert.equal(model.members[0].startNodeId, model.nodes[1].id);
  assert.equal(model.members[0].endNodeId, model.nodes[0].id);
  assert.ok(model.importDiagnostics.some(({ code }) => code === "unsupported-representation"));
  assert.ok(model.importDiagnostics.some(({ code }) => code === "unresolved-connection"));
  assert.ok(model.retained.some(({ attributes }) => Array.isArray(attributes.Points) && attributes.Points.length === 3));
  assert.doesNotThrow(() => serializeStructuralProject(project));
});

test("separate model groups and unassigned items never connect through coincident coordinates", () => {
  const doc = extract(analytical.replace("(#222,#223,#224,#225,#226),$,#221", "(#222,#223,#225),$,#221")
    .replace("ENDSEC;\nEND-ISO-10303-21;", `
#240=IFCSTRUCTURALANALYSISMODEL('1AnMd00000000000000002',#5,'Separate frame',$,$,.LOADING_3D.,$,$,$,#45);
#241=IFCRELASSIGNSTOGROUP('1AnGr10000000000000002',#5,$,$,(#226),$,#240);
ENDSEC;
END-ISO-10303-21;`));
  const project = adapt(doc);
  assert.deepEqual(project.models.map(({ members }) => members.length), [1, 1, 0]);
  assert.deepEqual(project.models.map(({ nodes }) => nodes.length), [2, 2, 1]);
  assert.notEqual(project.models[0].members[0].endNodeId, project.models[1].members[0].startNodeId);
  assert.ok(project.models[2].importDiagnostics.some(({ code }) => code === "unassigned-items"));
  assert.doesNotThrow(() => serializeStructuralProject(project));
});

test("IFC4.3 experimental subset retains the reference geometry", () => {
  const doc = extract(analytical.replace("('IFC4')", "('IFC4X3_ADD2')"));
  assert.equal(doc.sourceSchema, "IFC4X3_ADD2");
  assert.equal(adapt(doc).models[0].members.length, 2);
});

test("IFC2x3 reader handles legacy boundary stiffness conventions and derives the absent member Axis", () => {
  const header = analytical.slice(0, analytical.indexOf("#20=")).replace("('IFC4')", "('IFC2X3')");
  const topology = analytical.slice(analytical.indexOf("#200="), analytical.indexOf("#220="));
  const source = header + "#45=IFCLOCALPLACEMENT(#19,#15);\n" + topology + `
#220=IFCBOUNDARYNODECONDITION('Legacy support',-1.,0.,34000.,$,-1.,0.);
#221=IFCSTRUCTURALANALYSISMODEL('1AnMd00000000000000001',#5,'Legacy reference',$,$,.LOADING_3D.,$,$,$);
#222=IFCSTRUCTURALPOINTCONNECTION('1AnN100000000000000001',#5,'Legacy N1',$,$,#45,#215,#220);
#223=IFCSTRUCTURALPOINTCONNECTION('1AnN200000000000000002',#5,'Legacy N2',$,$,#45,#216,$);
#225=IFCSTRUCTURALCURVEMEMBER('1AnM100000000000000001',#5,'Legacy M1',$,$,#45,#218,.RIGID_JOINED_MEMBER.);
#231=IFCRELASSIGNSTOGROUP('1AnGr10000000000000001',#5,$,$,(#222,#223,#225),$,#221);
ENDSEC;
END-ISO-10303-21;`;
  const doc = extract(source);
  assert.equal(doc.sourceSchema, "IFC2X3");
  const [model] = adapt(doc).models;
  const conditions = model.supports[0].conditions;
  assert.equal(conditions.tx.type, "fixed");
  assert.equal(conditions.ty.type, "free");
  assert.equal(conditions.tz.type, "unknown"); // the stiffness unit is absent
  assert.equal(conditions.rx.type, "unknown");
  assert.equal(structuralQuery(model).getMemberFrame(model.members[0].id).basis, "derived");
});

test("global IFC point forces require a declared node, relationship, case and explicit units", () => {
  const source = analytical
    .replace(".LOADING_3D.,$,$,$,#45", ".LOADING_3D.,$,(#240),$,#45")
    .replace("ENDSEC;\nEND-ISO-10303-21;", `
#240=IFCSTRUCTURALLOADCASE('1AnLC00000000000000001',#5,'Declared case',$,$,.LOAD_CASE.,.PERMANENT_G.,.NOTDEFINED.,1.,$,$);
#241=IFCSTRUCTURALLOADSINGLEFORCE('Force',0.,0.,-45000.,$,$,$);
#242=IFCSTRUCTURALPOINTACTION('1AnAc10000000000000001',#5,'Point action',$,$,#45,$,#241,.GLOBAL_COORDS.,.F.);
#243=IFCRELCONNECTSSTRUCTURALACTIVITY('1AnRa10000000000000001',#5,$,$,#223,#242);
#244=IFCRELASSIGNSTOGROUP('1AnLg10000000000000001',#5,$,$,(#242),$,#240);
ENDSEC;
END-ISO-10303-21;`);
  const project = adapt(extract(source));
  const [model] = project.models;
  assert.equal(model.loads.length, 1);
  assert.equal(model.loads[0].caseId, model.loadCases[0].id);
  assert.equal(model.loads[0].target.id, model.nodes[1].id);
  assert.deepEqual(model.loads[0].action.forceN, [0, 0, -45000]);
  assert.equal(model.loads[0].action.momentNm, undefined);
  assert.doesNotThrow(() => serializeStructuralProject(project));
  const local = adapt(extract(source.replace(".GLOBAL_COORDS.", ".LOCAL_COORDS.")));
  assert.equal(local.models[0].loads.length, 0);
  assert.ok(local.models[0].retained.some(({ attributes }) => attributes.GlobalOrLocal === "LOCAL_COORDS"));
});

test("surface polygon reference contours retain bounds and frame without becoming members or a finite element mesh", () => {
  const source = analytical
    .replace("(#222,#223,#224,#225,#226),$,#221", "(#222,#223,#224,#225,#226,#245),$,#221")
    .replace("ENDSEC;\nEND-ISO-10303-21;", `
#240=IFCPOLYLOOP((#200,#201,#202));
#241=IFCFACEOUTERBOUND(#240,.T.);
#242=IFCFACE((#241));
#243=IFCTOPOLOGYREPRESENTATION(#17,'Reference','Face',(#242));
#244=IFCPRODUCTDEFINITIONSHAPE($,$,(#243));
#245=IFCSTRUCTURALSURFACEMEMBER('1AnSf10000000000000001',#5,'Reference face',$,$,#45,#244,.SHELL.,$);
ENDSEC;
END-ISO-10303-21;`);
  const [model] = adapt(extract(source)).models;
  assert.equal(model.members.length, 2);
  const surface = model.surfaces.find(({ label }) => label === "Reference face");
  assert.equal(surface.type, "planar");
  assert.equal(surface.behavior, "shell");
  assert.equal(surface.confirmation, "confirmed");
  assert.deepEqual(surface.frame.origin, [0, 0, 0]);
  assert.equal(surface.outer.length, 3);
  assert.equal(surface.sectionId, undefined);
  assert.ok(!model.importDiagnostics.some(({ entityId, code }) => entityId === surface.id && code === "unsupported-record"));
});
