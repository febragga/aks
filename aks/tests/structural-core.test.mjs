import test from "node:test";
import assert from "node:assert/strict";
import { applyStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { cross, distance, dot, memberGeometry, rectangularSection, toSI } from "../src/lib/aks/structural/geometry.ts";
import { importedId, newStructuralProject } from "../src/lib/aks/structural/model.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { structuralScene, viewPosition } from "../src/features/viewer/scene/structural-scene.ts";

const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, String(a) + " ∼ " + String(b));
const query = (project) => structuralQuery(project.models[0], project.toleranceM);
const command = (project, type, values) => applyStructuralCommand(project, project.models[0].id, { type, ...values });
const node = (project, id, position) => command(project, "create-node", { id, position, label: id });
const member = (project, id, startNodeId, endNodeId) => command(project, "create-member", { id, startNodeId, endNodeId, label: id });

test("empty and manual projects round-trip without IFC and keep precise SI coordinates and IDs", () => {
  const empty = newStructuralProject("Empty", "example-project");
  assert.deepEqual(deserializeStructuralProject(serializeStructuralProject(empty)), empty);
  assert.deepEqual(query(empty).getSummary(), { nodes: 0, members: 0, surfaces: 0, components: 0, analysisReadiness: "not-evaluated" });
  const position = [618243.1779134157, 0.00000000123, -45.12345678912345];
  const point = node(empty, "point", position).project;
  assert.equal(empty.models[0].nodes.length, 0);
  const restored = deserializeStructuralProject(serializeStructuralProject({ ...point, displayLength: "mm" }));
  assert.deepEqual(restored.models[0].nodes[0].position, position);
  assert.equal(restored.models[0].nodes[0].id, "point");
  assert.deepEqual(query(restored).getSourceReferences("point"), []);
  assert.equal(restored.displayLength, "mm");
  assert.notEqual(newStructuralProject("Independent").id, newStructuralProject("Independent").id);
});

test("creation, update and deletion enforce finite coordinates, references and dependency policy", () => {
  let project = newStructuralProject("Operations", "operations");
  assert.equal(node(project, "a", [NaN, 0, 0]).error, "invalid-position");
  assert.equal(node(project, "a", [Infinity, 0, 0]).error, "invalid-position");
  project = node(project, "a", [0, 0, 0]).project;
  assert.equal(node(project, "a", [1, 0, 0]).error, "duplicate-id");
  assert.equal(member(project, "m", "a", "b").error, "missing-entity");
  assert.equal(member(project, "m", "a", "a").error, "short-member");
  project = node(project, "b", [4, 0, 0]).project;
  project = member(project, "m", "a", "b").project;
  assert.equal(query(project).getMemberLength("m"), 4);
  const degenerate = command(project, "update-node", { id: "b", position: [1e-9, 0, 0] });
  assert.equal(degenerate.error, "short-member");
  const changed = command(project, "update-node", { id: "b", position: [3, 0, 4] }).project;
  assert.equal(query(changed).getMemberLength("m"), 5);
  assert.equal(query(project).getMemberLength("m"), 4);
  assert.equal(command(changed, "delete-node", { id: "b" }).error, "has-dependencies");
  let deleted = command(changed, "delete-member", { id: "m" }).project;
  assert.equal(query(deleted).getIsolatedNodes().length, 2);
  deleted = command(deleted, "delete-node", { id: "b" }).project;
  assert.deepEqual(deleted.models[0].nodes.map(({ id }) => id), ["a"]);
});

test("topological adjacency uses IDs, including cycles and distinct coincident or crossing members", () => {
  const disconnected = structuralExample("disconnected", "Disconnected");
  const dq = query(disconnected);
  assert.deepEqual(dq.getConnectedComponents().map((c) => c.length), [2, 2, 1]);
  const [a, b, c] = disconnected.models[0].nodes;
  assert.deepEqual(b.position, c.position);
  assert.notEqual(dq.getIncidentMembers(b.id)[0].id, dq.getIncidentMembers(c.id)[0].id);
  assert.deepEqual(dq.getDiagnostics().find(({ code }) => code === "coincident-nodes").evidence, [b.id, 1e-8]);
  assert.equal(dq.getDiagnostics().filter(({ code }) => code === "isolated-node").length, 1);
  const repeated = member(disconnected, "reverse", b.id, a.id).project;
  assert.equal(query(repeated).getDiagnostics().find(({ code }) => code === "duplicate-member").entityId, "reverse");
  const triangle = query(structuralExample("truss", "Truss"));
  assert.equal(triangle.getConnectedComponents()[0].length, 3);
  let crossing = newStructuralProject("Cross", "cross");
  for (const [id, position] of [["a", [-1, 0, 0]], ["b", [1, 0, 0]], ["c", [0, -1, 0]], ["d", [0, 1, 0]]])
    crossing = node(crossing, id, position).project;
  crossing = member(crossing, "ab", "a", "b").project;
  crossing = member(crossing, "cd", "c", "d").project;
  assert.deepEqual(query(crossing).getConnectedComponents(), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(query(crossing).getMemberNodes("cd").map(({ id }) => id), ["c", "d"]);
});

test("reference frames remain orthonormal and right-handed for horizontal, vertical, inclined, reversed and mirrored members", () => {
  const cases = [
    [[0, 0, 0], [4, 0, 0], [0, 0, 1]],
    [[0, 0, 0], [0, 0, 4], [0, 0, 1]],
    [[1, 7, 3], [4, 4, 8], [2, 2, 1]],
    [[4, 4, 8], [1, 7, 3], [2, 2, 1]],
    [[-4, 4, 8], [-1, 7, 3], [-2, 2, 1]],
  ];
  for (const [start, end, ref] of cases) {
    const { frame, lengthM } = memberGeometry(start, end, ref, 0.37);
    close(lengthM, distance(start, end));
    assert.deepEqual(frame.origin, start);
    [frame.x, frame.y, frame.z].forEach((axis) => close(dot(axis, axis), 1));
    close(dot(frame.x, frame.y), 0);
    close(dot(frame.x, frame.z), 0);
    close(dot(frame.y, frame.z), 0);
    close(dot(cross(frame.x, frame.y), frame.z), 1);
    close(dot(frame.x, end.map((value, i) => value - start[i])), lengthM);
  }
  const rolled = memberGeometry([0, 0, 0], [4, 0, 0], [0, 0, 1], Math.PI / 2);
  assert.equal(rolled.frame.basis, "declared");
  close(dot(rolled.frame.y, [0, 0, 1]), 1);
  const vertical = memberGeometry([0, 0, 0], [0, 0, 4], [0, 0, 1]);
  assert.equal(vertical.frame.basis, "derived");
  assert.equal(vertical.rejectedReference, true);
  assert.equal(memberGeometry([1, 1, 1], [1, 1, 1]).frame, undefined);
  assert.equal(memberGeometry([0, 0, 0], [1, 1, 1], [0, 0, 0]).rejectedReference, true);
});

test("unit conversion and rectangular section match dimensional hand checks", () => {
  close(toSI("length", 1, "m"), 1);
  close(toSI("length", 1000, "mm"), 1);
  close(toSI("area", 60000, "mm²"), 0.06);
  close(toSI("volume", 2e9, "mm³"), 2);
  close(toSI("force", 2.5, "kN"), 2500);
  close(toSI("stress", 210, "GPa"), 210e9);
  close(toSI("inertia", 4.5e8, "mm⁴"), 4.5e-4);
  const { properties } = rectangularSection(toSI("length", 200, "mm"), toSI("length", 300, "mm"));
  close(properties.areaM2, 0.06);
  close(properties.iyM4, 0.00045);
  close(properties.izM4, 0.0002);
  assert.deepEqual(properties.centroidM, [0, 0]);
  assert.equal(properties.torsionM4, undefined);
  for (const width of [0, -1, Infinity, NaN]) assert.throws(() => rectangularSection(width, 1), /invalid-section/);
  assert.throws(() => toSI("length", 1, "kN"), /invalid-unit/);
});

test("serialization rejects missing references, duplicate IDs, bad units, non-finite values and future versions", () => {
  const project = structuralExample("beam", "Beam");
  const invalid = (edit, error) => {
    const data = JSON.parse(serializeStructuralProject(project));
    edit(data);
    assert.throws(() => deserializeStructuralProject(JSON.stringify(data)), new RegExp(error));
  };
  invalid((p) => { p.schemaVersion = 2; }, "project-version");
  invalid((p) => { p.units = "mm"; }, "project-schema");
  invalid((p) => { p.models[0].nodes[0].position = [NaN, 0, 0]; }, "project-schema");
  invalid((p) => { p.models[0].nodes[0].id = p.models[0].nodes[1].id; }, "project-references");
  invalid((p) => { p.models[0].members[0].endNodeId = "missing"; }, "project-references");
  invalid((p) => { p.models[0].members[0].materialId = "missing"; }, "project-references");
  invalid((p) => { p.models[0].nodes[0].provenance.references = [{ sourceId: "missing", expressId: 4, className: "IfcVertexPoint" }]; }, "project-references");
  assert.throws(() => deserializeStructuralProject("{"), /project-json/);
});

test("render translation recenters independently of Z-up project data and preserves exact entity IDs", () => {
  const project = structuralExample("spatial", "Spatial");
  const [model] = project.models;
  const data = structuralScene(model, query(project), [20, 30, 40]);
  assert.deepEqual(viewPosition([10, 20, 30], [20, 30, 40]), [-10, 0, -60]);
  assert.deepEqual(data.globalOrigin, [-20, -30, -40]);
  assert.equal(data.lines[0].id, model.members[0].id);
  assert.deepEqual(model.nodes[0].position, [0, 0, 0]);
  assert.notEqual(importedId("source-A", "IfcVertexPoint", null, 23), importedId("source-B", "IfcVertexPoint", null, 23));
  assert.equal(importedId("source-A", "IfcStructuralCurveMember", "guid", 15), importedId("source-A", "IfcStructuralCurveMember", "guid", 25));
});
