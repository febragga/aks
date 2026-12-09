import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as runtime from "web-ifc";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { createLoadQuery } from "../src/lib/aks/structural/loads/query.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";

const api = new runtime.IfcAPI();
await api.Init();
api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
after(() => api.Dispose());
const original = await readFile(new URL("../public/samples/aks-analytical-frame.ifc", import.meta.url), "utf8");
const rootCase = "#240=IFCSTRUCTURALLOADCASE('1AkCa00000000000000001',#5,'G',$,$,.LOAD_CASE.,.PERMANENT_G.,.NOTDEFINED.,1.,$,(0.,0.,-1.));";
const keys = "#241=IFCDERIVEDUNITELEMENT(#9,1);\n#242=IFCDERIVEDUNITELEMENT(#6,-1);\n#243=IFCDERIVEDUNIT((#241,#242),.LINEARFORCEUNIT.,$);\n#244=IFCSIUNIT(*,.THERMODYNAMICTEMPERATUREUNIT.,$,.DEGREE_CELSIUS.);";
const distribution = (q0 = "0.,0.,-4000.", q1 = "0.,0.,-10000.", metric = "TRUE_LENGTH") => [
  "#245=IFCSTRUCTURALLOADLINEARFORCE('a'," + q0 + ",$,$,$);",
  "#246=IFCSTRUCTURALLOADLINEARFORCE('b'," + q1 + ",$,$,$);",
  "#247=IFCSTRUCTURALLOADCONFIGURATION('trapezoid',(#245,#246),((1.),(5.)));",
  "#248=IFCSTRUCTURALCURVEACTION('1AkCu00000000000000001',#5,'Trap',$,$,#45,$,#247,.GLOBAL_COORDS.,.F.,." + metric + ".,.LINEAR.);",
  "#249=IFCRELCONNECTSSTRUCTURALACTIVITY('1AkRe00000000000000001',#5,$,$,#226,#248);",
  "#250=IFCRELASSIGNSTOGROUP('1AkGr00000000000000001',#5,$,$,(#248),$,#240);",
].join("\n");
const thermal = [
  "#251=IFCSTRUCTURALLOADTEMPERATURE('thermal',25.,5.,-4.);",
  "#252=IFCSTRUCTURALCURVEACTION('1AkCu00000000000000002',#5,'Thermal',$,$,#45,$,#251,.LOCAL_COORDS.,.F.,.TRUE_LENGTH.,.CONST.);",
  "#253=IFCRELCONNECTSSTRUCTURALACTIVITY('1AkRe00000000000000002',#5,$,$,#226,#252);",
  "#254=IFCRELASSIGNSTOGROUP('1AkGr00000000000000002',#5,$,$,(#252),$,#240);",
].join("\n");
const combination = [
  "#255=IFCSTRUCTURALLOADGROUP('1AkCo00000000000000001',#5,'Design',$,$,.LOAD_COMBINATION.,.NOTDEFINED.,.NOTDEFINED.,$,'ULS');",
  "#256=IFCRELASSIGNSTOGROUPBYFACTOR('1AkGr00000000000000003',#5,$,$,(#240),$,#255,1.2);",
].join("\n");
function assemble(body, { schema = "IFC4", modified = original, assigned = "#240,#255", units = "#243,#244" } = {}) {
  return modified.replace("('IFC4')", "('" + schema + "')")
    .replace(".LOADING_3D.,$,$,$,#45", ".LOADING_3D.,$,(" + assigned + "),$,#45")
    .replace("IFCUNITASSIGNMENT((#6,#7,#8,#9,#10))", "IFCUNITASSIGNMENT((#6,#7,#8,#9,#10," + units + "))")
    .replace("ENDSEC;\nEND-ISO-10303-21;", [rootCase, keys, body, "ENDSEC;\nEND-ISO-10303-21;"].join("\n"));
}
function read(source) {
  const doc = extractIfc(api, runtime, new TextEncoder().encode(source).buffer, defaultImportLimits).document;
  const project = structuralProjectFromIfc({ ...doc, index: indexIfc(doc) },
    { name: "Synthetic load fixture", sha256: "loads-fixture", hasPhysical: doc.parts.length > 0 });
  return { doc, project, model: project.models[0] };
}

test("synthetic IFC4 and IFC4.3 configuration, thermal intervals, self-weight declarations and factors", () => {
  for (const schema of ["IFC4", "IFC4X3_ADD2"]) {
    const { doc, model, project } = read(assemble([distribution(), thermal, combination].join("\n"), { schema }));
    assert.match(doc.schema, new RegExp("^" + schema));
    assert.equal(model.loadCases.length, 1);
    assert.equal(model.combinations[0]?.factors[0]?.factor, 1.2);
    assert.equal(model.combinations[0]?.factors[0]?.reference.expressId, 256);
    const loads = Object.fromEntries(model.loads.map((item) => [item.action.type, item]));
    assert.deepEqual(loads["self-weight"]?.action.accelerationMS2, [0, 0, -9.80665]);
    assert.equal(loads.temperature?.action.changeK, 25);
    assert.equal(loads.temperature?.action.deltaZ, -4);
    assert.equal(loads.line?.action.startPosition, 1);
    assert.equal(loads.line?.action.endPosition, 5);
    assert.deepEqual(loads.line?.action.endForceNPerM, [0, 0, -10000]);
    const q = createLoadQuery(model);
    const { resultant } = q.forLoad(loads.line)[0];
    assert.equal(resultant.forceN[2], -28000);
    assert.equal(resultant.momentNm[1], 92000);
    assert.ok(model.retained.some(({ attributes }) => attributes.Locations?.[0] === "[1]"));
    assert.equal(deserializeStructuralProject(serializeStructuralProject(project)).models[0].loads.length, 3);
  }
});

test("IFC actions with unknown components, missing units, or ambiguous projection retain the original record", () => {
  const point = [
    "#257=IFCSTRUCTURALLOADSINGLEFORCE('Force',$,$,-45000.,$,$,$);",
    "#258=IFCSTRUCTURALPOINTACTION('1AkPa00000000000000001',#5,'Point',$,$,#45,$,#257,.GLOBAL_COORDS.,.F.);",
    "#259=IFCRELCONNECTSSTRUCTURALACTIVITY('1AkRe00000000000000004',#5,$,$,#223,#258);",
    "#260=IFCRELASSIGNSTOGROUP('1AkGr00000000000000004',#5,$,$,(#258),$,#240);",
  ].join("\n");
  const { model } = read(assemble([point, distribution("0.,0.,-4000.", "1.,0.,-10000.", "PROJECTED_LENGTH"), thermal].join("\n"),
    { assigned: "#240", units: "#243" }));
  assert.deepEqual(model.loads.map((load) => load.action.type), ["self-weight"]);
  assert.ok(model.importDiagnostics.some(({ code }) => code === "partial-conditions"));
  assert.ok(model.importDiagnostics.some(({ code }) => code === "missing-load-units"));
  assert.ok(model.importDiagnostics.some(({ code }) => code === "ambiguous-projected-load"));
  assert.equal(model.retained.find(({ attributes }) => attributes.ForceZ === -45000).attributes.ForceX, null);
  assert.equal(model.loadCases[0].unavailableActions.length, 3);
  assert.equal(createLoadQuery(model).forCase(model.loadCases[0].id).complete, false);
});

test("true IFC2x3 input recognizes LOAD_CASE group and numeric legacy boundary evidence", () => {
  const selected = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 25, 43, 44, 45,
    200, 201, 202, 203, 204, 205, 206, 207, ...Array.from({ length: 22 }, (_, i) => 210 + i)]);
  const legacy = original.split("\n").filter((line) => !line.startsWith("#") || selected.has(Number(/^#(\d+)/.exec(line)?.[1])))
    .join("\n").replace("('IFC4')", "('IFC2X3')")
    .replace(".LOADING_3D.,$,$,$,#45", ".LOADING_3D.,$,(#240),$")
    .replaceAll(/^(#22[2-4]=.*),\$\);$/gm, "$1);")
    .replaceAll(/^(#22[56]=.*),#1[34]\);$/gm, "$1);")
    .replaceAll(/IFCBOOLEAN\(\.T\.\)/g, "-1.")
    .replace("ENDSEC;\nEND-ISO-10303-21;", [
      "#240=IFCSTRUCTURALLOADGROUP('1AkCa00000000000000001',#5,'Legacy case',$,$,.LOAD_CASE.,.PERMANENT_G.,.NOTDEFINED.,0.5,$);",
      "#241=IFCDERIVEDUNITELEMENT(#9,1);",
      "#242=IFCDERIVEDUNITELEMENT(#6,-1);",
      "#243=IFCDERIVEDUNIT((#241,#242),.LINEARFORCEUNIT.,$);",
      "#244=IFCSTRUCTURALLOADLINEARFORCE('Legacy load',0.,0.,-4000.,$,$,$);",
      "#245=IFCSTRUCTURALLINEARACTION('1AkCu00000000000000001',#5,'Legacy action',$,$,#45,$,#244,.GLOBAL_COORDS.,.F.,$,.TRUE_LENGTH.);",
      "#246=IFCRELCONNECTSSTRUCTURALACTIVITY('1AkRe00000000000000001',#5,$,$,#226,#245);",
      "#247=IFCRELASSIGNSTOGROUP('1AkGr00000000000000001',#5,$,$,(#245),$,#240);",
      "#255=IFCSTRUCTURALLOADGROUP('1AkCo00000000000000001',#5,'Legacy combination',$,$,.LOAD_COMBINATION.,.NOTDEFINED.,.NOTDEFINED.,$,$);",
      "#256=IFCRELASSIGNSTOGROUP('1AkGr00000000000000002',#5,$,$,(#240),$,#255);",
      "ENDSEC;\nEND-ISO-10303-21;",
    ].join("\n"))
    .replace("IFCUNITASSIGNMENT((#6,#7,#8,#9,#10))", "IFCUNITASSIGNMENT((#6,#7,#8,#9,#10,#243))")
    .replace(".LOADING_3D.,$,(#240),$", ".LOADING_3D.,$,(#240,#255),$");
  const { model, doc } = read(legacy);
  assert.match(doc.schema, /^IFC2X3/);
  assert.equal(model.loadCases[0]?.label, "Legacy case");
  assert.equal(model.supports[0]?.conditions.tx.type, "fixed");
  const query = createLoadQuery(model);
  assert.equal(query.forCase(model.loadCases[0].id).resultant.forceN[2], -24000);
  assert.equal(query.forCombination(model.combinations[0]).resultant.forceN[2], -12000);
});

test("IFC release uses omitted member-local frame; projected force and cyclic groups stay explicit", () => {
  const modified = original.replace("#226,#223,$,$,$,$", "#226,#223,#270,$,$,$");
  const body = [distribution("0.,0.,-4000.", "0.,0.,-10000.", "PROJECTED_LENGTH"),
    "#270=IFCBOUNDARYNODECONDITION('Release',IFCBOOLEAN(.T.),IFCBOOLEAN(.T.),IFCBOOLEAN(.T.),IFCBOOLEAN(.T.),IFCBOOLEAN(.F.),$);",
    "#255=IFCSTRUCTURALLOADGROUP('1AkCo00000000000000001',#5,'Root',$,$,.LOAD_COMBINATION.,.NOTDEFINED.,.NOTDEFINED.,1.,$);",
    "#256=IFCRELASSIGNSTOGROUPBYFACTOR('1AkGr00000000000000003',#5,$,$,(#257),$,#255,1.2);",
    "#257=IFCSTRUCTURALLOADGROUP('1AkCo00000000000000002',#5,'Intermediary',$,$,.LOAD_GROUP.,.NOTDEFINED.,.NOTDEFINED.,1.,$);",
    "#258=IFCRELASSIGNSTOGROUPBYFACTOR('1AkGr00000000000000004',#5,$,$,(#255),$,#257,1.);",
  ].join("\n");
  const { model } = read(assemble(body, { modified }));
  assert.equal(model.releases.length, 1);
  assert.equal(model.releases[0].conditions.ry.type, "free");
  assert.equal(model.releases[0].conditions.rz.type, "unknown");
  assert.equal(model.combinations.length, 0);
  assert.ok(model.importDiagnostics.some(({ evidence }) => evidence?.includes("combination-factors")));
  assert.deepEqual(model.loads.find(({ action }) => action.type === "line").action.lengthMetric,
    { kind: "projected", projectionAxis: "global-z" });
});

test("omitted modern load-case coefficient preserves the declaration and marks the case incomplete", () => {
  const source = assemble(distribution(), { assigned: "#240" }).replace(".PERMANENT_G.,.NOTDEFINED.,1.,$,(0.", ".PERMANENT_G.,.NOTDEFINED.,$,$,(0.");
  const { model } = read(source);
  assert.equal(model.loads.find(({ action }) => action.type === "line"), undefined);
  assert.equal(model.loadCases[0].unavailableActions[0].expressId, 248);
  assert.equal(createLoadQuery(model).forCase(model.loadCases[0].id).complete, false);
});
