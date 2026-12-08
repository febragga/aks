import assert from "node:assert/strict";
import test from "node:test";
import { Matrix4, Raycaster, Vector3 } from "three";
import { buildPhysicalSectionsLayer } from "../src/features/viewer/scene/physical-sections-layer.ts";
import { sectionPrism } from "../src/features/viewer/scene/section-prism.ts";
import { executeStructuralCommand, runStructuralTransaction } from "../src/lib/aks/structural/commands.ts";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { memberGeometry } from "../src/lib/aks/structural/geometry.ts";
import { pushHistoryRecord, createStructuralHistory, undoStructuralProject, redoStructuralProject } from "../src/lib/aks/structural/history.ts";
import { newStructuralProject } from "../src/lib/aks/structural/model.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { sectionCatalog } from "../src/lib/aks/structural/sections/catalog.ts";
import { evaluateSection, rotateSectionInertia } from "../src/lib/aks/structural/sections/engine.ts";
import { profiles, validateContours } from "../src/lib/aks/structural/sections/geometry.ts";
import { interpretIfcProfile } from "../src/lib/aks/structural/sections/ifc-profile.ts";

const provenance = { origin: "parametric" };
const profile = (family, dimensionsM = profiles[family]) => ({
  id: family, label: family, category: "parametric", provenance, definition: { family, dimensionsM },
});
const polygon = (outer, holes = []) => ({
  id: "polygon", label: "polygon", category: "custom", provenance, geometry: { outer: [outer], holes, toleranceM: 1e-10 },
});
const rectangle = (b, h, y = 0, z = 0) => [
  [y-b/2, z-h/2], [y+b/2, z-h/2], [y+b/2, z+h/2], [y-b/2, z+h/2],
];
function near(actual, expected, relative = 1e-10, floor = 1e-16) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= Math.max(Math.abs(expected)*relative, floor), `${actual} ≠ ${expected}`);
}
function values(section) {
  const result = evaluateSection(section);
  assert.ok(result.calculated, JSON.stringify(result));
  return Object.fromEntries(Object.entries(result.calculated).map(([name, { value }]) => [name, value]));
}
function components(rows) {
  const area = rows.reduce((sum, { b, h, sign = 1 }) => sum + sign*b*h, 0);
  const yc = rows.reduce((sum, { b, h, y = 0, sign = 1 }) => sum + sign*b*h*y, 0) / area;
  const zc = rows.reduce((sum, { b, h, z = 0, sign = 1 }) => sum + sign*b*h*z, 0) / area;
  return rows.reduce((all, { b, h, y = 0, z = 0, sign = 1 }) => ({
    ...all, iy: all.iy + sign*b*h*(h*h/12 + (z-zc)**2),
    iz: all.iz + sign*b*h*(b*b/12 + (y-yc)**2),
    iyz: all.iyz + sign*b*h*(y-yc)*(z-zc),
  }), { area, yc, zc, iy: 0, iz: 0, iyz: 0 });
}

test("solid rectangle, torsion series, rotations, and dimensional scaling in SI", () => {
  const section = profile("rectangle");
  const p = values(section);
  near(p.area, .08);
  near(p.iy, 1.066666666666667e-3);
  near(p.iz, 2.666666666666667e-4);
  near(p.wyPlus, 5.333333333333333e-3);
  near(p.wzMinus, 2.666666666666667e-3);
  near(p.yc, 0); near(p.zc, 0); near(p.iyz, 0);
  near(p.radiusY, .4 / Math.sqrt(12)); near(p.radiusZ, .2 / Math.sqrt(12));
  near(p.torsion, .228682 * .4 * .2**3, 3e-6);
  assert.notEqual(p.torsion, p.polar);
  const turn = rotateSectionInertia(p.iy, p.iz, p.iyz, Math.PI / 2);
  near(turn.iy, p.iz); near(turn.iz, p.iy);
  const scaled = values(profile("rectangle", { b: .6, h: 1.2 }));
  for (const [key, power] of Object.entries({ area: 2, iy: 4, wyPlus: 3, radiusY: 1 })) near(scaled[key], p[key] * 3**power);
  assert.equal(evaluateSection(section).calculated.torsion.method, "saint-venant-series");
});

test("circles, annuli, and ellipses use exact continuous formulae and preserve holes", () => {
  for (const [section, a, b, r] of [
    [profile("circle"), .05, .05, 0], [profile("chs"), .05, .05, .045], [profile("ellipse"), .1, .05, 0],
  ]) {
    const p = values(section);
    near(p.area, Math.PI * (a*b - r*r));
    near(p.iy, Math.PI * (a*b**3 - r**4)/4);
    near(p.iz, Math.PI * (a**3*b - r**4)/4);
    near(p.polar, p.iy+p.iz);
    near(p.torsion, Math.PI * a**3*b**3 / (a*a+b*b) - Math.PI*r**4/2);
    near(p.yc, 0); near(p.zc, 0);
    assert.equal(evaluateSection(section).contours.holes.length, r ? 1 : 0);
  }
  assert.equal(evaluateSection(profile("ellipse", { b: 1, h: 1.000000000001 })).principal, null);
});

test("I, RHS, L, U and T agree with independent rectangle decomposition", () => {
  const cases = [
    ["i", [{ b:.15,h:.012,z:.144 }, { b:.15,h:.012,z:-.144 }, { b:.008,h:.276 }]],
    ["rhs", [{ b:.1,h:.2 }, { b:.09,h:.19,sign:-1 }]],
    ["angle", [{ b:.08,h:.008,z:-.056 }, { b:.008,h:.112,y:-.036,z:.004 }]],
    ["channel", [{ b:.08,h:.01,z:-.095 }, { b:.08,h:.01,z:.095 }, { b:.007,h:.18,y:-.0365 }]],
    ["tee", [{ b:.15,h:.012,z:.094 }, { b:.008,h:.188,z:-.006 }]],
  ];
  for (const [family, rectangles] of cases) {
    const section = profile(family);
    const p = values(section);
    for (const [key, expected] of Object.entries(components(rectangles))) near(p[key], expected);
    assert.equal(p.torsion, null);
    assert.equal(p.shearY, null);
    assert.equal(p.warping, null);
  }
  near(values(profile("i")).area, .005808);
  near(values(profile("rhs")).area, .0029);
  const tee = values(profile("tee"));
  assert.ok(tee.wyPlus > tee.wyMinus);
  const angle = values(profile("angle"));
  assert.ok(angle.iyz < 0);
  const diagonalized = rotateSectionInertia(angle.iy, angle.iz, angle.iyz, -angle.principalAngle);
  near(diagonalized.iy, angle.major); near(diagonalized.iz, angle.minor); near(diagonalized.iyz, 0);
});

test("nonconvex geometry, multiple holes, invariance under winding, shift and rotation", () => {
  const outer = [[0,0], [4,0], [4,1], [1,1], [1,4], [0,4]];
  const holeA = rectangle(.3, .4, .5, 2);
  const holeB = rectangle(.5, .3, 2, .6);
  const shape = polygon(outer, [holeA, holeB]);
  const p = values(shape);
  for (const [key, expected] of Object.entries(components([
    { b:4,h:1,y:2,z:.5 }, { b:1,h:3,y:.5,z:2.5 }, { b:.3,h:.4,y:.5,z:2,sign:-1 }, { b:.5,h:.3,y:2,z:.6,sign:-1 },
  ]))) near(p[key], expected);
  const translate = (loop) => loop.map(([y, z]) => [y+1e6,z-1e6]).reverse();
  const moved = values(polygon(translate(outer), [translate(holeA), translate(holeB)]));
  for (const key of ["area", "iy", "iz", "iyz", "major", "minor"]) near(moved[key], p[key], 2e-10);
  const theta = .27;
  const rotate = (loop) => loop.map(([y, z]) => [y*Math.cos(theta)-z*Math.sin(theta), y*Math.sin(theta)+z*Math.cos(theta)]);
  const turned = values(polygon(rotate(outer), [rotate(holeA), rotate(holeB)]));
  near(turned.major, p.major); near(turned.minor, p.minor);
  near(Math.sin(turned.principalAngle - p.principalAngle - theta), 0, 1e-10, 1e-12);
});

test("dimension and topology errors reject degeneracy, overlap, and invalid wall thickness", () => {
  for (const section of [
    profile("i", { ...profiles.i, tf:.15 }), profile("rhs", { ...profiles.rhs, t:.05 }),
    profile("chs", { d:.15,t:.08 }), profile("angle", { b:.1,h:.1,t:.1 }), profile("rectangle", { b:0,h:.2 }),
    profile("rectangle", { b:-.1,h:.2 }), profile("rectangle", { b:1,h:Infinity }),
    profile("rhs", { ...profiles.rhs, ro:.045, ri:0 }),
  ]) assert.equal(evaluateSection(section).status, "invalid");
  assert.equal(evaluateSection(profile("rectangle", { b:.2 })).status, "incomplete");
  assert.equal(evaluateSection(polygon([[0,0],[1,1],[0,1],[1,0]])).issue, "intersecting-contour");
  assert.equal(evaluateSection(polygon(rectangle(2,2), [rectangle(1,1,2,0)])).issue, "invalid-hole");
  assert.equal(evaluateSection(polygon(rectangle(2,2), [rectangle(1,1), rectangle(.5,.5,.4,.4)])).issue, "invalid-hole");
  assert.equal(validateContours({ outer: [rectangle(2,2), rectangle(1,1,6,0)], holes: [], toleranceM: 1e-10 }).issue, "disconnected-regions");
  for (const family of Object.keys(profiles)) values(profile(family));
});

test("catalog nominal radii and units are preserved, with idealized values traceable", () => {
  const item = sectionCatalog.find(({ label }) => label === "IPE 200");
  near(item.definition.dimensionsM.r, .012);
  near(item.definition.dimensionsM.tw, .0056);
  const p = values(item);
  const b = .1, h = .2, tw = .0056, tf = .0085, r = .012;
  near(p.area, 2*b*tf + tw*(h-2*tf) + 4*r*r*(1-Math.PI/4), .00008);
  assert.ok(p.iy > p.iz);
  assert.equal(evaluateSection(item).calculated.area.method, "arc-chords");
  assert.equal(evaluateSection(item).declared.area.value, null);
  assert.equal(item.catalog.license, "Apache-2.0");
});

function solidVolume(geometry, length) {
  const position = geometry.attributes.position;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let volume = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i+1);
    c.fromBufferAttribute(position, i+2);
    volume += a.dot(b.cross(c)) / 6;
  }
  return volume * length;
}

test("prisms have positive material volume, exterior winding, and hollow caps", () => {
  for (const [family, area] of [["rectangle", .08], ["rhs", .0029], ["i", .005808], ["angle", values(profile("angle")).area]]) {
    for (const reflected of [false, true]) {
      const geometry = sectionPrism(profile(family), reflected);
      assert.ok(geometry);
      near(solidVolume(geometry, 5), area * 5, 1e-6);
      geometry.computeBoundingBox();
      near(geometry.boundingBox.min.x, 0); near(geometry.boundingBox.max.x, 1);
      if (family === "rhs") {
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i += 3) {
          if (positions.getX(i) !== positions.getX(i+1) || positions.getX(i) !== positions.getX(i+2)) continue;
          const y = (positions.getY(i)+positions.getY(i+1)+positions.getY(i+2))/3;
          const z = (positions.getZ(i)+positions.getZ(i+1)+positions.getZ(i+2))/3;
          assert.ok(Math.abs(y) >= .045 - 1e-8 || Math.abs(z) >= .095 - 1e-8);
        }
      }
      geometry.dispose();
    }
  }
  assert.equal(sectionPrism(profile("rhs", { b:1,h:1,t:1 })), undefined);
});

test("instancing preserves member identity and a prismatic section under inclined and vertical frames", () => {
  const section = profile("rhs");
  const starts = [[2,2,0], [5,5,0], [8,1,2]];
  const ends = [[2,2,5], [8,5,4], [8,5,2]];
  const lines = starts.map((start, index) => {
    const geometry = memberGeometry(start, ends[index]);
    const frame = geometry.frame;
    return { id:"m"+index, start, end:ends[index], directions:[frame.x,frame.y,frame.z], length:geometry.lengthM,
      section, sectionRotationRad:index * Math.PI/4, sectionReflected:false };
  });
  const layer = buildPhysicalSectionsLayer({ lines }, { members:true }, {
    color:"#9e3b3e", dark:false, wireframe:false, unlit:false, opacity:1,
  });
  try {
    assert.equal(layer.group.children.length, 1);
    assert.equal(layer.missing.size, 0);
    const mesh = layer.group.children[0];
    assert.equal(mesh.count, 3);
    const matrix = new Matrix4();
    for (const [index, line] of lines.entries()) {
      mesh.getMatrixAt(index, matrix);
      near(new Vector3(0,0,0).applyMatrix4(matrix).distanceTo(new Vector3(...line.start)), 0, 1e-7, 1e-7);
      near(new Vector3(1,0,0).applyMatrix4(matrix).distanceTo(new Vector3(...line.end)), 0, 1e-7, 1e-7);
      near(new Vector3(0,.05,0).applyMatrix4(matrix).distanceTo(new Vector3(...line.start)), .05, 1e-7);
      const rayOrigin = new Vector3(.5,1,0).applyMatrix4(matrix);
      const inward = new Vector3(0,-1,0).transformDirection(matrix);
      assert.equal(layer.pick(new Raycaster(rayOrigin, inward)), line.id);
    }
  } finally { layer.dispose(); }
});

test("shared definitions, assignment, edit, duplicate, replacement, rotation and history stay atomic", () => {
  const project = structuralExample("spatial", "Section fixture");
  const model = project.models[0];
  const memberIds = model.members.slice(0, 2).map(({ id }) => id);
  const section = profile("angle");
  const assigned = runStructuralTransaction(project, model.id, [
    { type: "create-section", section }, { type: "assign-section", memberIds, sectionId: section.id },
    { type: "rotate-section", memberIds: memberIds.slice(0, 1), radians: Math.PI/2 },
  ]);
  assert.ok(assigned.ok);
  assert.equal(assigned.changeSet.sectionsAdded.length, 1);
  assert.equal(assigned.changeSet.membersUpdated.length, 2);
  const history = pushHistoryRecord(createStructuralHistory(), assigned.record);
  const undo = undoStructuralProject(assigned.project, history);
  assert.deepEqual(undo.project, project);
  assert.deepEqual(redoStructuralProject(undo.project, undo.history).project, assigned.project);
  const after = assigned.project.models[0];
  const query = structuralQuery(after);
  assert.equal(query.getMemberSection(memberIds[0]), query.getMemberSection(memberIds[1]));
  assert.equal(query.getSectionMembers(section.id).length, 2);
  assert.equal(query.getMember(memberIds[0]).sectionRotationRad, Math.PI/2);
  assert.equal(query.getMember(memberIds[1]).sectionRotationRad, undefined);
  assert.deepEqual(JSON.parse(serializeStructuralProject(deserializeStructuralProject(serializeStructuralProject(assigned.project)))),
    JSON.parse(serializeStructuralProject(assigned.project)));
  const edit = { type: "update-section", id: section.id, expectedRevision: 1, label: "Angle XL",
    definition: { family: "angle", dimensionsM: { b:.3,h:.4,t:.02 } } };
  const invalid = executeStructuralCommand(assigned.project, model.id, { ...edit, definition: { family: "angle", dimensionsM: { b:.01,h:.4,t:.02 } } });
  assert.equal(invalid.error, "invalid-parameters");
  assert.equal(executeStructuralCommand(assigned.project, model.id, { ...edit, expectedRevision: 0 }).error, "stale-section");
  assert.equal(executeStructuralCommand(assigned.project, model.id, { type: "delete-section", id: section.id }).error, "has-dependencies");
  const edited = runStructuralTransaction(assigned.project, model.id, [
    edit, { type: "duplicate-section", id: section.id, newId: "copy", label: "Angle copy" },
    { type: "delete-section", id: section.id, replacementId: "copy" },
  ]);
  assert.ok(edited.ok);
  assert.equal(structuralQuery(edited.project.models[0]).getSectionMembers("copy").length, 2);
  assert.equal(edited.project.models[0].sections[0].label, "Angle copy");
  assert.equal(edited.project.models[0].sections[0].definition.dimensionsM.b, .3);
  const badBatch = runStructuralTransaction(project, model.id, [
    { type: "create-section", section }, { type: "assign-section", memberIds: [memberIds[0], model.nodes[0].id], sectionId: section.id },
  ]);
  assert.equal(badBatch.ok, false);
  assert.equal(model.sections.length, 0);
});

test("split, array, and mirror preserve a shared angle and its reflected occurrence", () => {
  const p = structuralExample("spatial", "Transform fixture");
  const m = p.models[0];
  const member = m.members[0];
  const section = profile("angle");
  const assigned = runStructuralTransaction(p, m.id, [
    { type:"create-section", section }, { type:"assign-section", memberIds:[member.id], sectionId:section.id },
    { type:"rotate-section", memberIds:[member.id], radians:.3 },
  ]);
  assert.ok(assigned.ok);
  for (const action of [
    { type:"copy-entities", entityIds:[member.id], delta:[0,5,0] },
    { type:"array-entities", entityIds:[member.id], spec:{ kind:"linear",count:3,delta:[0,5,0],includeOriginal:true } },
    { type:"split-member", memberId:member.id, mode:{ kind:"midpoint" } },
    { type:"mirror-entities", entityIds:[member.id], planeOrigin:[0,1,0], planeNormal:[0,1,0], keepOriginal:true },
  ]) {
    const result = executeStructuralCommand(assigned.project, m.id, action);
    assert.ok(result.ok, JSON.stringify(result));
    assert.equal(result.project.models[0].sections.length, 1);
    assert.ok(result.changeSet.membersAdded.length);
    for (const next of result.changeSet.membersAdded) {
      assert.equal(next.sectionId, section.id);
      assert.equal(next.sectionRotationRad, action.type === "mirror-entities" ? -.3 : .3);
      assert.equal(Boolean(next.sectionReflected), action.type === "mirror-entities");
    }
  }
  const empty = newStructuralProject("Legacy fixture", "legacy");
  assert.deepEqual(deserializeStructuralProject(serializeStructuralProject(empty)), empty);
});

test("IFC rectangle and arbitrary closed polyline preserve position and holes", () => {
  const entity = (className, attributes) => ({ className, attributes });
  const records = new Map([
    [1, entity("IfcAxis2Placement2D", { Location:"#2",RefDirection:"#3" })],
    [2, entity("IfcCartesianPoint", { Coordinates:[80,40] })],
    [3, entity("IfcDirection", { DirectionRatios:[0,1] })],
  ]);
  const get = (id) => records.get(id);
  const model = interpretIfcProfile(entity("IfcRectangleProfileDef", { XDim:200,YDim:400,Position:"#1" }), get, .001, false);
  assert.deepEqual(model.placement, { originM:[.08,.04],rotationRad:Math.PI/2 });
  near(values({ ...profile("rectangle"), ...model, category:"ifc" }).area, .08);
  const addLoop = (id, points) => {
    for (const [index, point] of points.entries()) records.set(id + index + 1, entity("IfcCartesianPoint", { Coordinates:point }));
    records.set(id, entity("IfcPolyline", { Points:[...points.map((_, index) => "#" + (id + index + 1)), "#" + (id+1)] }));
  };
  addLoop(10, rectangle(200,400)); addLoop(20, rectangle(100,300));
  const hollow = interpretIfcProfile(entity("IfcArbitraryProfileDefWithVoids", { OuterCurve:"#10",InnerCurves:["#20"] }), get, .001, false);
  assert.equal(hollow.geometry.holes.length, 1);
  near(values({ ...polygon(rectangle(1,1)), ...hollow, category:"ifc" }).area, .05);
  assert.equal(interpretIfcProfile(entity("IfcCompositeProfileDef", {}), get, .001, false).definition, undefined);
});
