import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { cpus } from "node:os";
import { performance } from "node:perf_hooks";
import { buildPhysicalSectionsLayer } from "../src/features/viewer/scene/physical-sections-layer.ts";
import { sectionPrism } from "../src/features/viewer/scene/section-prism.ts";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { pushHistoryRecord, createStructuralHistory, undoStructuralProject, redoStructuralProject } from "../src/lib/aks/structural/history.ts";
import { newStructuralProject } from "../src/lib/aks/structural/model.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { evaluateSection } from "../src/lib/aks/structural/sections/engine.ts";

const samples = 7;
const shapes = ["rectangle", "i", "rhs", "chs", "angle"];
const provenance = { origin: "parametric" };
const viewOptions = { nodes:false, members:true, axes:false, references:false, labels:false, diagnostics:false };
const style = { color:"#736b6d", dark:false, wireframe:false, unlit:false, opacity:1 };

function measure(callback) {
  const start = performance.now();
  const result = callback();
  return [result, performance.now() - start];
}
function timing(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return { p50: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.ceil(sorted.length * .95) - 1] };
}
function makeSections(count) {
  return Array.from({ length: count }, (_, i) => {
    const family = shapes[i % shapes.length];
    const b = .12 + i * .0001, h = .25 + i * .0001;
    const dimensionsM = family === "i" ? { b,h,tw:.01,tf:.015 }
      : family === "rhs" || family === "angle" ? { b,h,t:.007 }
        : family === "chs" ? { d:b,t:.005 } : { b,h };
    return { id:"s"+i, label:"S"+i, category:"parametric", definition:{family,dimensionsM}, revision:1, provenance };
  });
}
function fixture(memberCount, sections) {
  const initial = newStructuralProject("Section benchmark", "bench");
  const nodes = Array.from({ length:memberCount + 1 }, (_, i) => ({ id:"n"+i,label:"N"+i,position:[i * .5, 0, 0],provenance }));
  const members = Array.from({ length:memberCount }, (_, i) => ({
    id:"m"+i,label:"M"+i,startNodeId:nodes[i].id,endNodeId:nodes[i+1].id,type:"beam",
    sectionId:sections[i % sections.length].id,provenance,
  }));
  const model = { ...initial.models[0], sections, nodes, members };
  return { ...initial, models:[model] };
}
function layerInput(model) {
  const query = structuralQuery(model);
  return { lines: model.members.map((member) => {
    const [start, end] = query.getMemberNodes(member.id);
    const { x,y,z } = query.getMemberFrame(member.id);
    return { id:member.id,label:member.label,start:start.position,end:end.position,directions:[x,y,z],
      length:query.getMemberLength(member.id),section:query.getMemberSection(member.id),
      sectionRotationRad:member.sectionRotationRad ?? 0,sectionReflected:false };
  }) };
}

const results = [];
for (const [members, definitions] of [[100,1],[1000,10],[10000,5],[10000,1000]]) {
  const runs = [];
  for (let iteration = 0; iteration <= samples; iteration++) {
    global.gc?.();
    const initialMemory = process.memoryUsage();
    const elapsed = {};
    const [sections, create] = measure(() => makeSections(definitions));
    elapsed.definition = create;
    [,elapsed.evaluationCold] = measure(() => sections.forEach((section) => assert.ok(evaluateSection(section).calculated)));
    [,elapsed.evaluationCached] = measure(() => sections.forEach(evaluateSection));
    const geoms = (reference) => reference.forEach((section) => sectionPrism(section)?.dispose());
    [,elapsed.prismCold] = measure(() => geoms(sections));
    [,elapsed.prismCachedTriangulation] = measure(() => geoms(sections));
    const project = fixture(members, sections), model = project.models[0];
    const [input, prepare] = measure(() => layerInput(model));
    elapsed.rendererInputs = prepare;
    const [layer, build] = measure(() => buildPhysicalSectionsLayer(input, viewOptions, style));
    elapsed.physicalBatches = build;
    assert.equal(layer.missing.size, 0);
    const geometries = layer.group.children.length;
    const instanceMatrixBytes = layer.group.children.reduce((total, mesh) => total + mesh.instanceMatrix.array.byteLength, 0);
    const loadedMemory = process.memoryUsage();
    const [assignment, assignMs] = measure(() => executeStructuralCommand(project, model.id, {
      type:"assign-section", memberIds:model.members.map(({ id }) => id), sectionId:sections[0].id,
    }));
    assert.ok(assignment.ok);
    elapsed.assignAll = assignMs;
    const [edit, editMs] = measure(() => executeStructuralCommand(project, model.id, {
      type:"update-section", id:sections[0].id, label:"Modified fixture", expectedRevision:1,
      definition:{family:"rectangle",dimensionsM:{b:.2,h:.3}},
    }));
    assert.ok(edit.ok);
    elapsed.editSection = editMs;
    [,elapsed.moveMemberEnd] = measure(() => assert.ok(executeStructuralCommand(project, model.id, {
      type:"update-node", id:model.nodes[0].id, position:[0,0,.1],
    }).ok));
    const history = pushHistoryRecord(createStructuralHistory(), edit.record);
    [,elapsed.undoRedo] = measure(() => {
      const undone = undoStructuralProject(edit.project, history);
      assert.equal(redoStructuralProject(undone.project, undone.history).project.models[0].sections[0].revision, 2);
    });
    [,elapsed.rebuildAfterEdit] = measure(() => {
      const next = buildPhysicalSectionsLayer(layerInput(edit.project.models[0]), viewOptions, style);
      next.dispose();
    });
    layer.dispose();
    if (iteration) runs.push({ elapsed, geometries, instanceMatrixBytes,
      heapDeltaBytes: loadedMemory.heapUsed - initialMemory.heapUsed,
      arrayBuffersDeltaBytes: loadedMemory.arrayBuffers - initialMemory.arrayBuffers });
  }
  results.push({ members, definitions, samples, geometries: runs[0].geometries,
    instanceMatrixBytes: runs[0].instanceMatrixBytes, cachedProfileReuses: members - definitions,
    heapDeltaBytes: timing(runs.map(({ heapDeltaBytes }) => heapDeltaBytes)),
    arrayBuffersDeltaBytes: timing(runs.map(({ arrayBuffersDeltaBytes }) => arrayBuffersDeltaBytes)),
    timingsMs: Object.fromEntries(Object.keys(runs[0].elapsed).map((key) => [key, timing(runs.map(({ elapsed }) => elapsed[key]))])),
  });
}
const report = {
  runtime: process.version, cpu: cpus()[0]?.model,
  scope: "Local CPU, JavaScript and Three.js typed buffers. GPU upload, frame rendering and interaction latency excluded.",
  results,
};
const evidence = new URL("../../docs/v031/evidence/", import.meta.url);
await mkdir(evidence, { recursive: true });
await writeFile(new URL("section-benchmark.json", evidence), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
