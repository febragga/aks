import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { sectionPrism } from "../src/features/viewer/scene/section-prism.ts";
import { executeStructuralCommand, runStructuralTransaction } from "../src/lib/aks/structural/commands.ts";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { createStructuralHistory, pushHistoryRecord, redoStructuralProject, undoStructuralProject } from "../src/lib/aks/structural/history.ts";
import { deserializeStructuralProject, isSectionDocument, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { buildCustomSectionFromDxf, dxfInventory, reconstructDxfSection } from "../src/lib/aks/structural/sections/dxf-import.ts";
import { dxfLimits, inspectDxf } from "../src/lib/aks/structural/sections/dxf-parser.ts";
import { evaluateSection, rotateSectionInertia } from "../src/lib/aks/structural/sections/engine.ts";
import { arc, circle, demos, drawing, legacyPolyline, line, outline, polyline, record, rectangle } from "../scripts/dxf-fixtures.mjs";

const utf8 = (content) => new TextEncoder().encode(content);
const parse = (text, name = "fixture.dxf") => {
  const parsed = inspectDxf(utf8(text), name);
  assert.ok(parsed.ok, JSON.stringify(parsed));
  return parsed.value;
};
function result(text, options = {}) {
  const document = parse(text);
  return reconstructDxfSection(document, { unit: "mm", layers: document.layers, ...options });
}
const codes = (output) => output.diagnostics.map(({ code }) => code);
function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= Math.max(1e-13, Math.abs(expected)*tolerance),
    `${actual} != ${expected}`);
}
function sectionValues(output) {
  const section = buildCustomSectionFromDxf(output, "section", "Demo");
  assert.ok(section, JSON.stringify(output.diagnostics));
  const data = evaluateSection(section);
  assert.equal(data.status, "partial");
  const p = Object.fromEntries(Object.entries(data.calculated).map(([key, { value }]) => [key, value]));
  assert.equal(p.torsion, null);
  return { section, data, p };
}
function signedVolume(section, length, reflected = false) {
  const prism = sectionPrism(section, reflected);
  assert.ok(prism);
  const { position } = prism.attributes;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let volume = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    assert.ok(normal.length() > 0);
    volume += a.dot(b.cross(c)) / 6;
  }
  prism.dispose();
  return volume * length;
}
const rectangular = rectangle(200, 400);
const assertRectangle = (sections) => {
  const { p, section } = sections;
  near(p.area, .08); near(p.iy, .2*.4**3/12); near(p.iz, .4*.2**3/12); near(p.iyz, 0);
  near(signedVolume(section, 5), .4, 1e-6);
};

test("T01 DXF LINE, analytic moments and signed physical volume", () => {
  const data = sectionValues(result(demos["rectangle.dxf"]));
  assertRectangle(data);
  near(data.p.yc, .1); near(data.p.zc, .2);
  assert.equal(data.data.calculated.iy.method, "polygon");
});
test("T02/T03 LINE ordering and reversal preserve topology and origin mapping", () => {
  const points = rectangle(200, 400);
  const shuffled = drawing([line(points[2],points[1]), line(points[3],points[0]), line(points[3],points[2]), line(points[1],points[0])]);
  const actual = result(shuffled);
  assertRectangle(sectionValues(actual));
  assert.deepEqual(actual.geometry, result(demos["rectangle.dxf"]).geometry);
  assert.equal(actual.topology.repairs.length, 0);
});
test("T04/T05 closed LWPOLYLINE and R12 POLYLINE/VERTEX contours", () => {
  assertRectangle(sectionValues(result(drawing([polyline(rectangular)]))));
  assertRectangle(sectionValues(result(drawing([legacyPolyline(rectangular)], null, "AC1009"))));
});
test("T06 hollow profile, triangulated caps preserve void and volume", () => {
  const { section, p } = sectionValues(result(drawing([polyline(rectangular), polyline(rectangle(160,360,20,20))])));
  assert.equal(section.geometry.holes.length, 1);
  near(p.area, .08 - .16*.36); near(p.iy, (.2*.4**3 - .16*.36**3)/12);
  near(p.iz, (.4*.2**3 - .36*.16**3)/12);
  near(signedVolume(section, 4), .0896, 1e-6);
  const mesh = sectionPrism(section);
  const positions = mesh.attributes.position;
  for (let i = 0; i < positions.count; i += 3) {
    if (positions.getX(i) !== positions.getX(i+1) || positions.getX(i) !== positions.getX(i+2)) continue;
    const y = (positions.getY(i) + positions.getY(i+1) + positions.getY(i+2)) / 3;
    const z = (positions.getZ(i) + positions.getZ(i+1) + positions.getZ(i+2)) / 3;
    assert.ok(Math.abs(y) >= .08 - 1e-8 || Math.abs(z) >= .18 - 1e-8);
  }
  mesh.dispose();
});
test("T07 multiple oppositely positioned holes preserve parallel-axis contributions", () => {
  const { section, p } = sectionValues(result(drawing([polyline(rectangle(400,200)), polyline(rectangle(120,120,40,40)), polyline(rectangle(120,120,240,40))])));
  assert.equal(section.geometry.holes.length, 2);
  near(p.area, .08 - 2*.12**2);
  near(p.iy, .4*.2**3/12 - 2*.12**4/12);
  near(p.iz, .2*.4**3/12 - 2*(.12**4/12 + .12**2*.1**2));
});
test("T08 L-section product moment, principal axes, and reflected extrusion", () => {
  const { p, section } = sectionValues(result(drawing([polyline([[0,0],[100,0],[100,10],[10,10],[10,150],[0,150]])])));
  near(p.area, .0024); near(p.yc, .02375); near(p.zc, .04875);
  const rectangles = [[.01,.15,.005,.075],[.09,.01,.055,.005]];
  near(p.iy, rectangles.reduce((s,[b,h,,z]) => s+b*h*(h*h/12 + (z-p.zc)**2), 0));
  near(p.iz, rectangles.reduce((s,[b,h,y]) => s+b*h*(b*b/12 + (y-p.yc)**2), 0));
  near(p.iyz, -1.96875e-6);
  near(rotateSectionInertia(p.iy,p.iz,p.iyz,-p.principalAngle).iyz, 0);
  near(signedVolume(section, 3, true), .0072, 1e-6);
  const educational = sectionValues(result(demos["asymmetric.dxf"])).p;
  near(educational.area, .0036); near(educational.yc, .03222222222222222); near(educational.zc, educational.yc);
});
test("T09 concave profile agrees with decomposition", () => {
  const { p, section } = sectionValues(result(drawing([polyline([[0,0],[80,0],[80,12],[10,12],[10,188],[80,188],[80,200],[0,200]])])));
  near(p.area, 2*.08*.012 + .01*.176);
  near(p.iy, 2*.08*.012*(.012**2/12 + .094**2) + .01*.176**3/12);
  near(signedVolume(section, 2), 2*p.area, 1e-6);
});
test("T10a CIRCLE uses bounded chord approximation for area and inertia", () => {
  const { p, data, section } = sectionValues(result(demos["circular-tube.dxf"]));
  assert.equal(data.calculated.area.method, "arc-chords");
  assert.equal(section.geometry.approximated,true);
  near(p.area, Math.PI*(.1**2-.08**2), .001);
  near(p.iy, Math.PI*(.1**4-.08**4)/4, .001);
  assert.equal(section.customImport.curves.length,2);
  assert.ok(section.geometry.maxChordDeviationM <= 1e-5);
  const tighter = result(demos["circular-tube.dxf"], { chordToleranceM: 1e-6 });
  assert.ok(tighter.segments.length > result(demos["circular-tube.dxf"]).segments.length);
  assert.ok(tighter.geometry.maxChordDeviationM <= 1e-6);
});
test("T10b ARC and LINE join on slot tangency", () => {
  const slot = drawing([line([0,50],[200,50]), arc([200,0],50,270,90), line([200,-50],[0,-50]), arc([0,0],50,90,270)]);
  const { p, section } = sectionValues(result(slot));
  near(p.area, .2*.1 + Math.PI*.05**2, .001);
  assert.equal(section.customImport.repairs.length, 0);
  assert.equal(section.customImport.curves[0].kind, "ARC");
});
test("T10c signed bulges use circular sweeps and preserve the last closed edge", () => {
  for (const bulge of [1,-1]) {
    const shape = drawing([polyline([[-100,0],[100,0]], "PROFILE", [], [bulge,bulge])]);
    const { p, section } = sectionValues(result(shape));
    near(p.area, Math.PI*.1**2, .001);
    assert.ok(section.customImport.curves.every(({kind,sweepRad}) => kind === "bulge" && Math.sign(sweepRad) === bulge));
  }
});
test("T11 gap reporting and explicit midpoint repair preserve raw data", () => {
  const document = parse(demos["repair-gap.dxf"]);
  const source = JSON.stringify(document);
  const options = {unit:"mm",layers:["PROFILE"],gapToleranceM:.0005};
  const open = reconstructDxfSection(document, options);
  assert.ok(codes(open).includes("open-contour"));
  near(open.topology.gaps[0].distanceM,.0003);
  assert.equal(open.topology.repairs.length, 0);
  const fixed = reconstructDxfSection(document, { ...options, applyRepairs:true });
  const { p, section } = sectionValues(fixed);
  near(p.area,.079985);
  near(section.customImport.repairs[0].midpoint[1], .00015);
  assert.equal(JSON.stringify(document),source);
});
test("T12 a missing edge is beyond the repair cap", () => {
  const open = result(drawing(outline(rectangular).slice(0,3)),{gapToleranceM:.002,applyRepairs:true});
  assert.ok(codes(open).includes("open-contour"));
  assert.equal(open.topology.repairs.length,0);
});
test("T13 exact duplicates and zero edges have explicit counts", () => {
  const rows = outline(rectangular);
  const duplicate = result(drawing([...rows, rows[0], line(rectangular[1],rectangular[0]), line(rectangular[0],rectangular[0])]));
  assert.equal(duplicate.topology.duplicateSegmentsRemoved,2);
  assert.equal(duplicate.topology.degenerateSegmentsRemoved,1);
  assertRectangle(sectionValues(duplicate));
});
test("T14 partial collinear overlap blocks import", () => {
  const overlap = result(drawing([...outline(rectangular), line([50,0],[150,0])]));
  assert.ok(codes(overlap).includes("overlapping-segments"));
  assert.equal(overlap.geometry,undefined);
});
test("a tiny T-junction is a contact and cannot be treated as a repairable gap", () => {
  const touching = result(drawing([line([0,0],[200,0]), line([200,0],[200,400]), line([200,400],[0,400]), line([0,400],[.3,0])]),
    { gapToleranceM:.0005, applyRepairs:true });
  assert.ok(codes(touching).includes("touching-contours"));
  assert.equal(touching.geometry,undefined);
});
test("T15 branch with a shared vertex is diagnosed", () => {
  const branch = result(drawing([...outline(rectangular), line([0,0],[-10,-10])]));
  assert.ok(codes(branch).includes("branching-vertex"));
});
test("T16 crossing edges are rejected", () => {
  const crossing = result(demos["self-intersection.dxf"]);
  assert.ok(codes(crossing).includes("self-intersection"));
  const [witness] = crossing.diagnostics.find(({code}) => code === "self-intersection").points;
  near(witness[0], .1); near(witness[1], .2);
  assert.equal(crossing.geometry,undefined);
});
test("T17 tangencies invalidate holes", () => {
  const touching = result(drawing([polyline(rectangular), polyline(rectangle(30,100,0,100))]));
  assert.ok(codes(touching).some((code) => code === "touching-contours" || code === "overlapping-segments"));
  assert.equal(touching.geometry,undefined);
});
test("T18 disjoint regions and solid islands can be saved separately by explicit selection", () => {
  const source = drawing([polyline(rectangular), polyline(rectangle(120,300,40,50)),
    polyline(rectangle(20,30,65,65)), polyline(rectangle(40,60,260,0))]);
  const detective = result(source);
  assert.ok(codes(detective).includes("disconnected-regions"));
  assert.ok(codes(detective).includes("nested-island"));
  assert.equal(detective.geometry,undefined);
  assert.equal(detective.topology.regions.length,3);
  near(sectionValues(result(source,{regionIndex:0})).p.area,.044);
  near(sectionValues(result(source,{regionIndex:2})).p.area,.0006);
});
test("T19/T20/T21 explicit units, metres, millimetres and inches", () => {
  const unmarked = drawing([polyline(rectangular)],null);
  assert.equal(dxfInventory(parse(unmarked)).declaredUnit,null);
  assert.ok(codes(result(unmarked,{unit:undefined})).includes("missing-units"));
  near(sectionValues(result(unmarked,{unit:"m"})).p.area,80000);
  assertRectangle(sectionValues(result(unmarked)));
  const metres = drawing([polyline(rectangle(.2,.4))],6);
  assert.equal(parse(metres).declaredUnit,"m");
  assertRectangle(sectionValues(result(metres,{unit:"m"})));
  const inches = drawing([polyline(rectangle(.2/.0254,.4/.0254))],1);
  assertRectangle(sectionValues(result(inches,{unit:"in"})));
});
test("T22 source origin survives computational translation", () => {
  const output = result(drawing([polyline(rectangle(200,400,499900,-300200))]));
  const data = sectionValues(output);
  assertRectangle(data);
  near(data.p.yc, 500);
  near(data.p.zc, -300);
  near(output.plane.originWcsM[0] + data.data.centroid[0], 500);
  near(output.plane.originWcsM[1] + data.data.centroid[1], -300);
  const external = buildCustomSectionFromDxf(output,"ext","CAD",{useCadOrigin:true});
  assert.deepEqual(evaluateSection(external).insertion,output.plane.originalOrigin);
  // Centered CAD section reports zero centroid offset and exact CAD-origin moments.
  const centered = sectionValues(result(demos["hollow-section.dxf"]));
  near(centered.p.yc, 0);
  near(centered.p.zc, 0);
  near(centered.p.iyOrigin, centered.p.iy);
  near(centered.p.izOrigin, centered.p.iz);
  near(centered.p.iyzOrigin, 0);
});
test("T23 OCS and inclined WCS are planar without changing geometry", () => {
  const ocs = drawing([polyline(rectangular,"PROFILE",[[38,500],[210,0],[220,-1],[230,0]])]);
  assertRectangle(sectionValues(result(ocs)));
  near(result(ocs).plane.originWcsM[1],-0.5);
  const theta = Math.PI/6;
  const inclined = drawing(outline(rectangular.map(([x,y]) => [x,y*Math.cos(theta),y*Math.sin(theta)])));
  assertRectangle(sectionValues(result(inclined)));
});
test("T24 distinct elevations and nonplanar lines are rejected with evidence", () => {
  const invalid = drawing(outline([[0,0,0],[200,0,0],[200,400,50],[0,400,0]]));
  assert.ok(codes(result(invalid)).includes("non-coplanar"));
  assert.ok(result(invalid).plane.planarDeviationM > .01);
  const elevations = drawing([polyline(rectangular),polyline(rectangle(80,80,30,30),"PROFILE",[[38,5]])]);
  assert.ok(codes(result(elevations)).includes("non-coplanar"));
});
test("T25 inventory, explicit exclusions, paper space and unknown geometry", () => {
  const source = drawing([polyline(rectangular), ...["SPLINE","ELLIPSE","HATCH","INSERT","TEXT"].map((type) => record(type,[],"NOTAS")),
    line([1,2],[3,4],"PROFILE",[[67,1]])]);
  assert.equal(parse(source).entities.length,7);
  assert.ok(codes(result(source)).includes("unsupported-entity"));
  assertRectangle(sectionValues(result(source,{layers:["PROFILE"]})));
  assert.equal(result(source,{layers:["PROFILE"]}).unsupportedCount,4);
  const chosen = result(source,{excludedEntityIds:["2","3","4","5"]});
  assertRectangle(sectionValues(chosen));
});
test("T26 corrupt, binary, missing units, non-finite coordinates and resource limits", () => {
  assert.equal(inspectDxf(utf8("text"),"x.dxf").code,"invalid-dxf");
  assert.equal(inspectDxf(utf8(demos["rectangle.dxf"].replace(/0\nEOF\n$/,"")),"x.dxf").code,"invalid-dxf");
  assert.equal(inspectDxf(utf8("AutoCAD Binary DXF\r\n\x1a\x00"),"x.dxf").code,"binary-dxf-unsupported");
  assert.equal(inspectDxf(utf8("AC1027"),"x.dxf").code,"invalid-dxf");
  assert.equal(inspectDxf(new Uint8Array(dxfLimits.bytes+1),"x.dxf").code,"file-too-large");
  assert.equal(inspectDxf(utf8(demos["rectangle.dxf"]),"x.txt").code,"invalid-extension");
  assert.equal(parse(drawing([line([Infinity,0],[1,1])])).entities[0].status,"invalid");
  const circlePoints = Array.from({length:8200},(_,i) => [100*Math.cos(2*Math.PI*i/8200),100*Math.sin(2*Math.PI*i/8200)]);
  assert.ok(codes(result(drawing([polyline(circlePoints)]))).includes("vertex-limit-exceeded"));
});
test("T27 cancellation and path stripping", () => {
  const controller = new AbortController();
  controller.abort();
  assert.equal(inspectDxf(utf8(demos["rectangle.dxf"]),"x.dxf",controller.signal).code,"cancelled");
  assert.equal(parse(demos["rectangle.dxf"],"C:\\Private\\rectangle.dxf").fileName,"rectangle.dxf");
});
test("DXF custom assignment, shared geometry update, persistence, history and atomic rollback", () => {
  const initial = structuralExample("spatial","DXF fixture");
  const model = initial.models[0];
  const section = sectionValues(result(demos["circular-tube.dxf"])).section;
  assert.ok(isSectionDocument(section));
  const ids = model.members.map(({id}) => id);
  const transaction = runStructuralTransaction(initial,model.id,[
    {type:"create-section",section},{type:"assign-section",sectionId:section.id,memberIds:ids},
    {type:"rotate-section",memberIds:ids.slice(0,1),radians:Math.PI/2},
  ]);
  assert.ok(transaction.ok);
  const native = serializeStructuralProject(transaction.project);
  const imported = deserializeStructuralProject(native);
  assert.equal(serializeStructuralProject(imported),native);
  assert.equal(imported.models[0].members[0].sectionRotationRad,Math.PI/2);
  assert.equal(imported.models[0].sections[0].customImport.advancedProperties,"unavailable");
  assert.ok(imported.models[0].members.every(({materialId}) => materialId === undefined));
  const undo = undoStructuralProject(transaction.project,pushHistoryRecord(createStructuralHistory(),transaction.record));
  assert.deepEqual(undo.project,initial);
  assert.deepEqual(redoStructuralProject(undo.project,undo.history).project,transaction.project);
  const next = sectionValues(result(demos["hollow-section.dxf"])).section;
  const updated = executeStructuralCommand(imported,model.id,{type:"update-section",id:section.id,expectedRevision:1,label:"Revised",
    customGeometry:{geometry:next.geometry,customImport:next.customImport,insertionM:next.insertionM}});
  assert.ok(updated.ok);
  assert.equal(updated.project.models[0].sections[0].customImport.fileName,"fixture.dxf");
  near(evaluateSection(updated.project.models[0].sections[0]).calculated.area.value,.0029);
  assert.ok(updated.project.models[0].members.every(({sectionId}) => sectionId === section.id));
  const invalid = runStructuralTransaction(initial,model.id,[{type:"create-section",section},
    {type:"assign-section",sectionId:section.id,memberIds:["bad-id"]}]);
  assert.equal(invalid.ok,false);
  assert.equal(initial.models[0].sections.length,0);
});
test("REV-01 shallow bulges and large-radius arcs never inflate tolerances or bypass planarity/gaps", () => {
  for (const bulge of [1e-9, 1e-12]) {
    const out = result(drawing([polyline([[0,0],[200,0],[200,400],[0,400]], "PROFILE", [], [bulge,0,0,0])]));
    assertRectangle(sectionValues(out));
    assert.ok(out.plane.sizeM < 1);
    assert.ok(out.plane.planarityToleranceM < 1e-7);
  }
  const nonPlanar = result(drawing([
    polyline([[0,0],[200,0],[200,400],[0,400]], "PROFILE", [], [1e-9,0,0,0]),
    ...outline([[40,40,400],[160,40,400],[160,360,400],[40,360,400]]),
  ]));
  assert.ok(codes(nonPlanar).includes("non-coplanar"));
  assert.equal(nonPlanar.geometry, undefined);
  const openGap = result(drawing([
    polyline([[0,0],[200,0],[200,400],[0,400]], "PROFILE", [], [1e-9,0,0,0], false),
    line([0,400],[0,4]),
  ]), { gapToleranceM: 0, applyRepairs: false });
  assert.ok(codes(openGap).includes("open-contour"));
  assert.equal(openGap.geometry, undefined);
  const rMm = 1e6, halfDeg = Math.asin(100 / rMm) * 180 / Math.PI, cy = -Math.sqrt(rMm**2 - 100**2);
  const largeArc = result(drawing([arc([100,cy], rMm, 90 - halfDeg, 90 + halfDeg), line([0,0],[0,400]), line([0,400],[200,400]), line([200,400],[200,0])]));
  assert.ok(largeArc.geometry);
  assert.ok(largeArc.plane.sizeM < 1);
  assert.ok(largeArc.plane.planarityToleranceM < 1e-7);
});
test("REV-02 asymmetric section preserves handedness across XY, YZ, XZ OCS and XZ LINE planes", () => {
  const anglePts = [[0,0],[100,0],[100,10],[10,10],[10,150],[0,150]];
  const cases = [
    result(drawing([polyline(anglePts)])),
    result(drawing([polyline(anglePts, "PROFILE", [[210,1],[220,0],[230,0]])])),
    result(drawing([polyline(anglePts, "PROFILE", [[38,500],[210,0],[220,-1],[230,0]])])),
    result(drawing(outline(anglePts.map(([x,z]) => [x,-500,z])))),
  ];
  for (const out of cases) {
    const { p } = sectionValues(out);
    near(p.area, .0024);
    near(p.iyz, -1.96875e-6);
    near(p.wzPlus, 2.6573770491803278e-5);
    near(p.wzMinus, 8.531578947368424e-5);
    assert.ok(p.principalAngle > 0);
  }
});
test("REV-04 legacy R12 POLYLINE preserves VERTEX Z for planarity and coplanar elevation", () => {
  const nonPlanar = result(drawing([
    record("POLYLINE", [[10,0],[20,0],[30,0],[70,1]]),
    record("VERTEX", [[10,0],[20,0],[30,0]]), record("VERTEX", [[10,200],[20,0],[30,0]]),
    record("VERTEX", [[10,200],[20,400],[30,50]]), record("VERTEX", [[10,0],[20,400],[30,0]]),
    record("SEQEND"),
  ], 4, "AC1009"));
  assert.ok(codes(nonPlanar).includes("non-coplanar"));
  assert.ok(nonPlanar.plane.planarDeviationM > .01);
  const elevated = result(drawing([
    record("POLYLINE", [[70,1]]),
    record("VERTEX", [[10,0],[20,0],[30,500]]), record("VERTEX", [[10,200],[20,0],[30,500]]),
    record("VERTEX", [[10,200],[20,400],[30,500]]), record("VERTEX", [[10,0],[20,400],[30,500]]),
    record("SEQEND"),
    ...outline(rectangle(100,200,50,100).map(([x,y]) => [x,y,500]), "VOID"),
  ], 4, "AC1009"));
  near(sectionValues(elevated).p.area, .06);
  assert.ok(elevated.plane.planarDeviationM < 1e-12);
});
test("REV-05/06/07 multi-hole circular tessellation and real-world ASCII DXF compatibility", () => {
  const holes = [];
  for (let r = 0; r < 6 && holes.length < 37; r++)
    for (let c = 0; c < 7 && holes.length < 37; c++) holes.push(circle([40+c*50, 40+r*60], 5, "VOID"));
  const plate = sectionValues(result(drawing([polyline(rectangle(400,400)), ...holes])));
  near(plate.p.area, .16 - 37 * Math.PI * .005**2, .001);
  // Lowercase $DWGCODEPAGE ansi_1252 with Windows-1252 layer name
  const ansiSrc = drawing([polyline(rectangular, "SECAO_X")], 4, "AC1015")
    .replace("9\n$ACADVER\n1\nAC1015\n", "9\n$ACADVER\n1\nAC1015\n9\n$DWGCODEPAGE\n3\nansi_1252\n")
    .replace("SECAO_X", "Se\u00e7\u00e3o");
  const ansi = inspectDxf(Uint8Array.from(ansiSrc, (ch) => ch.charCodeAt(0)), "ansi.dxf");
  assert.ok(ansi.ok && ansi.value.layers.includes("Seção"));
  // Negative group code (-3 XDATA sentinel), LWPOLYLINE without code 90, duplicate closing vertex with bulge, ARC 0->360
  const neg = parse(drawing([[[0,"LINE"],[8,"PROFILE"],[10,0],[20,0],[11,200],[21,0],[-3,"APPID"]], ...outline(rectangular).slice(1)]));
  assertRectangle(sectionValues(reconstructDxfSection(neg, { unit: "mm", layers: neg.layers })));
  const no90 = result(drawing([[[0,"LWPOLYLINE"],[8,"PROFILE"],[70,1],[10,0],[20,0],[10,200],[20,0],[10,200],[20,400],[10,0],[20,400]]]));
  assertRectangle(sectionValues(no90));
  const dupBulge = result(drawing([polyline([[0,0],[200,0],[200,400],[0,400],[0,0]], "PROFILE", [], [0,0,0,0,.5], true)]));
  assertRectangle(sectionValues(dupBulge));
  assert.equal(dupBulge.topology.degenerateSegmentsRemoved, 1);
  const fullArc = sectionValues(result(drawing([arc([0,0], 100, 0, 360)])));
  near(fullArc.p.area, Math.PI * .1**2, .001);
});
