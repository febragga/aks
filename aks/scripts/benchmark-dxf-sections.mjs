import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus } from "node:os";
import { performance } from "node:perf_hooks";
import { sectionPrism } from "../src/features/viewer/scene/section-prism.ts";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { projectDxfEntities } from "../src/lib/aks/structural/sections/dxf-geometry.ts";
import { inspectDxf } from "../src/lib/aks/structural/sections/dxf-parser.ts";
import { reconstructDxfTopology } from "../src/lib/aks/structural/sections/dxf-topology.ts";
import { evaluateSection } from "../src/lib/aks/structural/sections/engine.ts";
import { newStructuralProject } from "../src/lib/aks/structural/model.ts";
import { drawing, polyline } from "./dxf-fixtures.mjs";

const scratch = new URL("../test-results/v032/dxf-benchmark/", import.meta.url);
await mkdir(scratch, { recursive: true });
const provenance = { origin:"user" };
const base = newStructuralProject("DXF benchmark","dxf-benchmark");
const nodeCount = 1001;
const nodes = Array.from({ length: nodeCount }, (_, i) => ({ id:"n"+i,label:"N"+i,position:[i,0,0],provenance }));
const members = nodes.slice(1).map((node,i) => ({ id:"m"+i,label:"M"+i,startNodeId:nodes[i].id,endNodeId:node.id,type:"beam",provenance }));
const memberIds = members.map(({id}) => id);
function measure(action) {
  const tick = performance.now();
  const value = action();
  return [value,performance.now()-tick];
}
function p(times) {
  const sorted = [...times].sort((a,b) => a-b);
  return { p50:sorted[Math.floor(sorted.length/2)],p95:sorted[Math.ceil(.95*sorted.length)-1] };
}
const results = [];
for (const segments of [100,1000,10000]) {
  for (const closed of [true,false]) {
    const points = Array.from({length:segments + (closed ? 0 : 1)},(_,i) => {
      const angle = 2*Math.PI*i/(segments + (closed ? 0 : 1));
      return [300*Math.cos(angle),200*Math.sin(angle)];
    });
    const file = new URL(`${segments}-${closed ? "closed" : "open"}.dxf`, scratch);
    await writeFile(file, drawing([polyline(points,"PROFILE",[],[],closed)]));
    const runs = [];
    let diagnostic;
    for (let i = 0; i < 7; i++) {
      global.gc?.();
      const before = process.memoryUsage().heapUsed;
      const readStarted = performance.now();
      const raw = await readFile(file);
      const read = performance.now() - readStarted;
      const [parsed, parsing] = measure(() => inspectDxf(raw,"bench.dxf"));
      assert.ok(parsed.ok);
      const [projected, normalization] = measure(() => projectDxfEntities(parsed.value.entities,"mm"));
      assert.equal(projected.segments.length,segments);
      const [topology, reconstruction] = measure(() => reconstructDxfTopology(projected.segments,projected.plane.coincidenceToleranceM,.0005));
      diagnostic = topology.diagnostics[0]?.code;
      const run = { read, parsing, normalization, reconstruction };
      if (closed && segments <= 8192) {
        assert.equal(topology.regions.length,1);
        const { outer, holes } = topology.regions[0];
        const section = { id:"dx",label:"DXF bench",category:"custom",provenance,
          geometry:{outer:[outer],holes,toleranceM:projected.plane.coincidenceToleranceM} };
        const [values, properties] = measure(() => evaluateSection(section));
        assert.ok("calculated" in values);
        const [mesh, triangulationAndPrism] = measure(() => sectionPrism(section));
        assert.ok(mesh);
        mesh.dispose();
        const [, cachedEvaluation] = measure(() => {
          for (const id of memberIds) assert.equal(evaluateSection(section),values,id);
        });
        const model = { ...base.models[0], nodes, members, sections:[section] };
        const [assignment, assign1000] = measure(() => executeStructuralCommand({ ...base,models:[model] },model.id,
          { type:"assign-section",sectionId:section.id,memberIds }));
        assert.ok(assignment.ok);
        Object.assign(run,{ properties,triangulationAndPrism,cachedEvaluation,assign1000 });
      } else assert.equal(diagnostic,closed ? "vertex-limit-exceeded" : "open-contour");
      run.heapDeltaBytes = process.memoryUsage().heapUsed - before;
      if (i > 0) runs.push(run);
    }
    results.push({segments,closed,diagnostic,samples:runs.length,
      measurements:Object.fromEntries(Object.keys(runs[0]).map((key) => [key,p(runs.map((run) => run[key]))]))});
  }
}
const evidence = new URL("../../docs/v032/evidence/",import.meta.url);
await mkdir(evidence,{recursive:true});
const report = { node:process.version,cpu:cpus()[0]?.model,scope:"CPU and local disk read. Times in ms except heapDeltaBytes. No GPU or end-to-end UI timings.",results };
await writeFile(new URL("benchmark.json",evidence),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report,null,2));
