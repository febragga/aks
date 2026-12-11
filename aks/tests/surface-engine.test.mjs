import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, ShapeGeometry, Vector3 } from "three";
import { executeStructuralCommand, runStructuralTransaction } from "../src/lib/aks/structural/commands.ts";
import { ConnectivityEngine } from "../src/lib/aks/structural/connectivity/engine.ts";
import { createStructuralHistory, pushHistoryRecord, redoStructuralProject, undoStructuralProject } from "../src/lib/aks/structural/history.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { indexSurfaceCandidates } from "../src/lib/aks/structural/surfaces/candidates.ts";
import { checkSurfaceDomain, evaluateSurfaceCapabilities, evaluateSurfaceConnection, surfaceModelIndex } from "../src/lib/aks/structural/surfaces/engine.ts";
import { evaluateSurfaceGeometry, makeSurfaceFrame, projectSurfaceLoops, reframeSurface,
  surfaceMidOffset, surfaceToLocal, surfaceToWorld } from "../src/lib/aks/structural/surfaces/geometry.ts";
import { closedMemberBoundary } from "../src/lib/aks/structural/surfaces/authoring.ts";
import { validateStructuralProject } from "../src/lib/aks/structural/validation/engine.ts";
import { surfaceDisplayShape, buildSurfaceLayer } from "../src/features/viewer/scene/surface-layer.ts";
import { structuralScene } from "../src/features/viewer/scene/structural-scene.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { defaultImportLimits } from "../src/lib/akg/import.ts";

const tol = 1e-8;
const entity = (id) => ({ id, label: id, provenance: userProvenance });
const material = { ...entity("mat-01"), constitutiveModel: "linear-isotropic", elastic: { ePa: 30e9, poisson: .2 }, densityKgM3: 2500 };
const section = { ...entity("sec-01"), family: "homogeneous-constant", thicknessM: .12,
  materialId: material.id, constitutiveModel: "linear-elastic-isotropic" };
const rectangle = [[0, 0], [6, 0], [6, 4], [0, 4]];
const cut = { ...entity("hole-01"), kind: "through", confirmation: "confirmed", loop: [[1, 1], [1, 3], [2, 3], [2, 1]] };
const base = { ...entity("surface-01"), type: "planar", physicalKind: "slab", behavior: "plate", sectionId: section.id,
  reference: { kind: "middle" }, frame: makeSurfaceFrame([0, 0, 0], [1, 0, 0], [0, 0, 1]), outer: rectangle,
  openings: [], connections: [], boundaries: [], confirmation: "confirmed" };
const scaffold = () => newStructuralProject("Surface verification", "verification");
function projectWith(surface = base, additions = {}) {
  const project = scaffold();
  return { ...project, models: [{ ...project.models[0], surfaces: [surface], materials: [material], surfaceSections: [section], ...additions }] };
}
function close(actual, expected, epsilon = 1e-8) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} differs from ${expected}`);
}

test("6 × 4 × 0.12 reference and through-opening conserve SI geometry and constitutive quantities", () => {
  for (const opened of [false, true]) {
    const surface = opened ? { ...base, openings: [cut] } : base;
    const model = projectWith(surface).models[0];
    const result = evaluateSurfaceCapabilities(surface, model, tol);
    assert.equal(result.ready, true);
    assert.equal(result.calculable, false);
    const { properties } = result.geometry;
    assert.equal(properties.grossAreaM2, 24);
    assert.equal(properties.netAreaM2, opened ? 22 : 24);
    assert.equal(properties.exteriorPerimeterM, 20);
    assert.deepEqual(properties.interiorPerimetersM, opened ? [6] : []);
    close(result.section.volumeM3, opened ? 2.64 : 2.88);
    close(result.section.massKg, opened ? 6600 : 7200);
    close(result.section.massPerAreaKgM2, 300);
    close(result.section.bendingRigidityNm, 4_500_000);
    close(properties.centroidLocal[0], opened ? 69 / 22 : 3);
    close(properties.centroidLocal[1], 2);
  }
});

test("concavity, inclined and vertical frames, shifted coordinates and nonplanar input", () => {
  const outline = [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]];
  const translated = outline.map(([x, y]) => [x + 1e8, y - 1e8]);
  for (const outer of [outline, translated]) {
    for (const normal of [[0, 1, 0], [0, 1, 1]]) {
      const frame = makeSurfaceFrame([4, 2, -3], [1, 0, 0], normal);
      const props = evaluateSurfaceGeometry({ ...base, outer, frame }, tol).properties;
      close(props.netAreaM2, 7); close(props.exteriorPerimeterM, 16);
      const world = outline.map((p) => surfaceToWorld(frame, p));
      const recovered = projectSurfaceLoops(world, [], tol, frame);
      assert.ok(recovered);
      close(evaluateSurfaceGeometry({ ...base, ...recovered }, tol).properties.netAreaM2, 7);
      const nonplanar = world.map((p, i) => i === 4 ? surfaceToWorld(frame, outline[i], .005) : p);
      assert.equal(projectSurfaceLoops(nonplanar, [], tol, frame), undefined);
    }
  }
});

test("geometry rejects self-crossing, duplicate, backtracking, zero area and wrong winding", () => {
  const cases = [
    [[[0, 0], [6, 4], [6, 0], [0, 4]], "self-intersection"],
    [[[0, 0], [6, 0], [6, 0], [0, 4]], "degenerate"],
    [[[0, 0], [4, 0], [2, 0], [2, 4], [0, 4]], "degenerate"],
    [[[0, 0], [3, 0], [4, 0]], "degenerate"],
    [[...rectangle].reverse(), "orientation"],
    [[[0, 0], [NaN, 4], [6, 0]], "coordinates"],
  ];
  for (const [outer, issue] of cases) assert.ok(evaluateSurfaceGeometry({ ...base, outer }, tol).issues.includes(issue));
  assert.ok(evaluateSurfaceGeometry({ ...base, frame: { ...base.frame, z: [0, 0, -1] } }, tol).issues.includes("frame"));
});

test("holes reject contact with the outer border and nested, intersecting or malformed loops", () => {
  const variants = [
    [[[0, 1], [0, 3], [2, 3], [2, 1]], "opening-outside", []],
    [[[1.2, 1.2], [1.2, 1.5], [1.5, 1.5], [1.5, 1.2]], "opening-overlap", [cut]],
    [[[1.5, 1], [1.5, 3], [2.5, 3], [2.5, 1]], "opening-overlap", [cut]],
    [[[1, 1], [3, 3], [1, 3], [3, 1]], "opening-invalid", []],
  ];
  for (const [loop, issue, openings] of variants)
    assert.ok(evaluateSurfaceGeometry({ ...base, openings: [...openings, { ...cut, id: "other", loop }] }, tol).issues.includes(issue));
  assert.equal(evaluateSurfaceGeometry({ ...base, openings: [{ ...cut, kind: "recess" }] }, tol).properties.netAreaM2, 24);
});

test("the normal and frame can change while world geometry and physical thickness stay fixed", () => {
  const original = { ...base, reference: { kind: "top" }, openings: [cut] };
  const updated = reframeSurface(original, [0, 1, 0], true);
  assert.equal(updated.reference.kind, "bottom");
  assert.deepEqual(updated.frame.z, [-0, -0, -1]);
  const originalWorld = original.outer.map((p) => surfaceToWorld(original.frame, p, surfaceMidOffset(original, section)));
  const updatedWorld = updated.outer.map((p) => surfaceToWorld(updated.frame, p, surfaceMidOffset(updated, section)));
  for (const target of originalWorld) assert.ok(updatedWorld.some((p) => p.every((v, i) => v === target[i])));
  const p = [1, 3];
  surfaceToLocal(updated.frame, surfaceToWorld(updated.frame, p)).forEach((value, i) => close(value, [1, 3, 0][i]));
});

test("material and section validation distinguishes unavailable mechanics from invalid assumptions", () => {
  for (const replacement of [{ ...material, elastic: { ePa: -200, poisson: .2 } },
    { ...material, elastic: { ePa: 30e9, poisson: .5 } }, { ...material, constitutiveModel: "orthotropic" }]) {
    const model = projectWith(base, { materials: [replacement] }).models[0];
    assert.equal(evaluateSurfaceCapabilities(base, model, tol).section.bendingRigidityNm, undefined);
  }
  const project = projectWith(base, { surfaceSections: [{ ...section, thicknessM: -1, materialId: "absent" }] });
  const report = validateStructuralProject(project);
  assert.equal(report.readiness.surfacePropertiesValid, false);
  assert.equal(report.readiness.meshReady, false);
  assert.equal(report.readiness.numericalStabilityVerified, false);
  assert.equal(report.readiness.solverReady, false);
  assert.throws(() => serializeStructuralProject(project), /project-references/);
});

test("project transactions keep sections, links, openings, references and byte-equivalent undo/redo payload", () => {
  const old = scaffold();
  const project = { ...old, models: [{ ...old.models[0], materials: [material] }] };
  const created = runStructuralTransaction(project, project.models[0].id, [
    { type: "create-surface-section", section },
    { type: "create-surface", surface: { ...base, openings: [cut] } },
  ]);
  assert.equal(created.ok, true);
  const history = pushHistoryRecord(createStructuralHistory(), created.record);
  const undid = undoStructuralProject(created.project, history);
  const redid = redoStructuralProject(undid.project, undid.history);
  assert.deepEqual(undid.project.models, project.models);
  assert.deepEqual(redid.project.models, created.project.models);
  const encoded = serializeStructuralProject(redid.project);
  assert.equal(serializeStructuralProject(deserializeStructuralProject(encoded)), encoded);
  assert.equal(executeStructuralCommand(redid.project, old.models[0].id, { type: "delete-surface-section", id: section.id }).error, "has-dependencies");
  assert.equal(executeStructuralCommand(redid.project, old.models[0].id, { type: "delete-material", id: material.id }).error, "has-dependencies");
  assert.deepEqual(deserializeStructuralProject(serializeStructuralProject(old)).models[0].surfaces, []);
});

test("confirmed point and line connections are explicit, preserve eccentric axes, and invalidate the mixed graph", () => {
  const nodes = [{ ...entity("n-a"), position: [0, 0, -.2] }, { ...entity("n-b"), position: [6, 0, -.2] },
    { ...entity("n-p"), position: [3, 2, 0] }];
  const beam = { ...entity("beam"), startNodeId: "n-a", endNodeId: "n-b", type: "beam" };
  const target = { kind: "member", id: beam.id };
  const edge = { ...entity("edge"), target, domain: { kind: "line", start: [0, 0], end: [6, 0] }, eccentricityM: [0, 0, -.2],
    continuity: "rigid", confirmation: "confirmed" };
  const pillar = { ...entity("pillar"), target: { kind: "node", id: "n-p" }, domain: { kind: "point", point: [3, 2] },
    continuity: "rigid", confirmation: "confirmed" };
  const setup = projectWith({ ...base, connections: [{ ...edge, confirmation: "proposed" }] }, { nodes, members: [beam] });
  const engine = new ConnectivityEngine();
  const before = engine.analyze(setup);
  assert.equal(before.components.length, 3);
  const surface = { ...base, connections: [edge, pillar], boundaries: [{ ...entity("support"), kind: "point-support",
    domain: { kind: "point", point: [0, 0] }, frame: "surface-local", conditions: { tz: { type: "fixed" } } }] };
  const result = executeStructuralCommand(setup, setup.models[0].id, { type: "update-surface", surface });
  assert.equal(result.ok, true);
  const after = engine.analyze(result.project);
  assert.equal(after.components.length, 1);
  assert.deepEqual(after.components[0].surfaceIds, [surface.id]);
  assert.deepEqual(after.components[0].supportIds, ["support"]);
  assert.deepEqual(result.project.models[0].nodes, nodes);
  assert.ok(after.graph.relations.some(({ dimension }) => dimension === "1d-2d"));
  assert.ok(after.graph.relations.some(({ dimension }) => dimension === "0d-2d"));
  assert.equal(after.mechanismScreening.numericalStabilityVerified, false);
  assert.equal(executeStructuralCommand(result.project, setup.models[0].id, { type: "delete-node", id: "n-p" }).error, "has-dependencies");
  const hole = { ...cut, loop: [[2, 1], [2, 3], [4, 3], [4, 1]] };
  assert.equal(executeStructuralCommand(result.project, setup.models[0].id,
    { type: "update-surface", surface: { ...surface, openings: [hole] } }).error, "invalid-parameters");
});

test("spatial candidates find an internal node, coplanar line, shared edge and intersecting planes without attaching them", () => {
  const left = { ...base, id: "side", frame: { ...base.frame, origin: [6, 0, 0] } };
  const vertical = { ...base, id: "vertical", frame: makeSurfaceFrame([0, 2, 2], [1, 0, 0], [0, 1, 0]) };
  const nodes = [[0, 1, 0], [6, 1, 0], [3, 3, 0], [3, 3, 2]].map((position, i) => ({ ...entity("pt-" + i), position }));
  const beam = { ...entity("beam"), startNodeId: "pt-0", endNodeId: "pt-1", type: "beam" };
  const project = projectWith(base, { surfaces: [base, left, vertical], nodes, members: [beam] });
  const model = project.models[0];
  const candidates = indexSurfaceCandidates(model, tol)(base);
  for (const id of ["pt-2", "beam", "side", "vertical"]) assert.ok(candidates.some(({ target, classification }) => target.id === id && classification === "potential"), id);
  assert.ok(!candidates.some(({ target }) => target.id === "pt-3"));
  assert.equal(new ConnectivityEngine().analyze(project).graph.surfaceAdjacency.size, 0);
  for (const candidate of candidates.filter(({ target }) => target.kind === "surface")) {
    assert.equal(evaluateSurfaceConnection(base, { ...candidate, continuity: "rigid" }, surfaceModelIndex(model), tol), undefined);
  }
  const crossing = { kind: "line", start: [0, 2], end: [6, 2] };
  assert.equal(checkSurfaceDomain({ ...base, openings: [cut] }, crossing, tol), "opening");
});

test("closed chains preserve topology and reject branches", () => {
  const nodes = rectangle.map(([x, y], i) => ({ ...entity("n" + i), position: [x, y, 0] }));
  const members = rectangle.map((_, i) => ({ ...entity("m" + i), startNodeId: "n" + i, endNodeId: "n" + ((i + 1) % 4), type: "beam" }));
  const model = projectWith(base, { nodes, members }).models[0];
  assert.equal(closedMemberBoundary(model, members.map(({ id }) => id)).length, 4);
  assert.equal(closedMemberBoundary(model, ["m0", "m1", "m2"]), undefined);
});

test("actual graphics triangulation preserves the opening in both viewport roles", () => {
  const shape = surfaceDisplayShape(rectangle, [cut.loop]);
  const geometry = new ShapeGeometry(shape);
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  const ray = (x, y) => new Raycaster(new Vector3(x, y, 10), new Vector3(0, 0, -1));
  assert.equal(ray(1.5, 2).intersectObject(mesh).length, 0);
  assert.ok(ray(3, 2).intersectObject(mesh).length > 0);
  geometry.dispose();
  mesh.material.dispose();
  const model = projectWith({ ...base, openings: [cut] }).models[0];
  const scene = structuralScene(model, structuralQuery(model), [0, 0, 0], tol);
  assert.equal(scene.points.length, 0);
  assert.ok(!scene.fitBounds(base.id).isEmpty());
  assert.ok(scene.bounds instanceof Box3);
  const layer = buildSurfaceLayer(scene, false, false);
  const verticalRay = (x, z) => {
    const ray = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0));
    ray.layers.enableAll();
    return ray;
  };
  for (const role of ["physical", "analytical"]) {
    assert.equal(layer.pick(verticalRay(1.5, -2), role, () => true), null);
    assert.equal(layer.pick(verticalRay(3, -2), role, () => true), base.id);
  }
  layer.dispose();
  assert.equal(layer.group.children.length, 0);
});

test("IFC4 extrusion creates a separate associated, unconfirmed slab without fabricating nodes for its contour", async () => {
  const runtime = await import("web-ifc");
  const api = new runtime.IfcAPI();
  await api.Init();
  api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
  const bytes = readFileSync(new URL("../public/samples/aks-physical-frame.ifc", import.meta.url));
  const { document } = extractIfc(api, runtime, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), defaultImportLimits);
  const project = structuralProjectFromIfc({ ...document, schema: document.sourceSchema, index: indexIfc(document) },
    { name: "Physical IFC4", fallbackId: "surface-test", hasPhysical: true });
  const [model] = project.models;
  const [surface] = model.surfaces;
  assert.equal(surface.physicalKind, "slab");
  assert.equal(surface.confirmation, "proposed");
  assert.equal(surface.behavior, "unspecified");
  assert.equal(model.nodes.length, 0);
  close(evaluateSurfaceGeometry(surface, tol).properties.grossAreaM2, 28.16);
  close(model.surfaceSections[0].thicknessM, .18);
  assert.ok(model.physicalAssociations.some(({ analyticalId, method, physical }) => analyticalId === surface.id
    && method === "ifc-derived" && physical.globalId === "1Slb010000000000000001"));
  assert.equal(validateStructuralProject(project).readiness.surfaceModelReady, false);
  assert.doesNotThrow(() => serializeStructuralProject(project));
});

test("IFC relation preserves through-opening provenance and refuses to silently cut a recess", async () => {
  const runtime = await import("web-ifc");
  const api = new runtime.IfcAPI();
  await api.Init();
  api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
  const source = readFileSync(new URL("../public/samples/aks-physical-frame.ifc", import.meta.url), "utf8");
  const insert = (depth) => `
#701=IFCCARTESIANPOINT((0.,0.,-0.05));
#702=IFCAXIS2PLACEMENT3D(#701,#13,#14);
#703=IFCLOCALPLACEMENT(#102,#702);
#704=IFCRECTANGLEPROFILEDEF(.AREA.,'Through recess oracle',#291,1.,2.);
#705=IFCEXTRUDEDAREASOLID(#704,#15,#13,${depth});
#706=IFCSHAPEREPRESENTATION(#17,'Body','SweptSolid',(#705));
#707=IFCPRODUCTDEFINITIONSHAPE($,$,(#706));
#708=IFCOPENINGELEMENT('1TestVoid0000000000001',#5,'Face cut',$,$,#703,#707,$,.OPENING.);
#709=IFCRELVOIDSELEMENT('1TestVoid0000000000002',#5,$,$,#106,#708);
`;
  for (const [depth, through] of [[0.30, true], [0.12, false]]) {
    const text = source.replace(/ENDSEC;\s*END-ISO-10303-21;/, insert(depth) + "ENDSEC;\nEND-ISO-10303-21;");
    const bytes = new TextEncoder().encode(text);
    const { document } = extractIfc(api, runtime, bytes.buffer, defaultImportLimits);
    const project = structuralProjectFromIfc({ ...document, schema: document.sourceSchema, index: indexIfc(document) },
      { name: "IFC void", fallbackId: "void-" + depth, hasPhysical: true });
    const [model] = project.models;
    if (through) {
      const [surface] = model.surfaces;
      assert.equal(surface.openings.length, 1);
      assert.equal(surface.openings[0].kind, "through");
      assert.equal(surface.openings[0].provenance.references[0].globalId, "1TestVoid0000000000001");
      close(evaluateSurfaceGeometry(surface, tol).properties.netAreaM2, 26.16);
      assert.doesNotThrow(() => serializeStructuralProject(project));
    } else {
      assert.equal(model.surfaces.length, 0);
      assert.ok(model.importDiagnostics.some((item) => item.evidence?.includes("surface-void")));
    }
  }
});

test("mixed path reports reachable surfaces without treating their vertices as mechanical nodes", () => {
  const node = { ...entity("n"), position: [3, 2, 0] };
  const surface = { ...base, connections: [{ ...entity("connection"), confirmation: "confirmed", continuity: "rigid",
    target: { kind: "node", id: node.id }, domain: { kind: "point", point: [3, 2] } }],
  boundaries: [{ ...entity("boundary"), kind: "line-support", frame: "surface-local", conditions: { tz: { type: "fixed" } },
    domain: { kind: "line", start: [0, 0], end: [6, 0] } }] };
  const project = projectWith(surface, { nodes: [node] });
  const report = new ConnectivityEngine().inspectLoadPath(project, { kind: "surface", id: surface.id });
  assert.deepEqual(report.reachableSurfaceIds, [surface.id]);
  assert.deepEqual(report.reachableNodeIds, [node.id]);
  assert.deepEqual(report.reachableSupportIds, ["boundary"]);
  assert.equal(report.status, "supports-reachable");
});
