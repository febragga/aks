import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, platform } from "node:os";
import * as runtime from "web-ifc";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { applyStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { memberGeometry } from "../src/lib/aks/structural/geometry.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { buildIfcScene } from "../src/lib/geogen/importers/ifc/scene.ts";
import { structuralScene } from "../src/features/viewer/scene/structural-scene.ts";

const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (q) => Number(sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)].toFixed(3));
  return { p50: quantile(0.5), p95: quantile(0.95) };
};
function measure(values, label, run) {
  const start = performance.now();
  const result = run();
  (values[label] ??= []).push(performance.now() - start);
  return result;
}
function frame(size) {
  const project = newStructuralProject("Synthetic frame", "bench-" + size);
  const provenance = userProvenance;
  const nodes = Array.from({ length: size }, (_, i) => ({ id: "N" + i, label: "N" + i, provenance,
    position: [i % 100, Math.floor(i / 100), i % 3] }));
  const members = nodes.map((node, i) => ({ id: "M" + i, label: "M" + i, provenance,
    startNodeId: node.id, endNodeId: nodes[(i + 1) % nodes.length].id, type: "generic" }));
  return { ...project, models: [{ ...project.models[0], nodes, members }] };
}

const runs = [];
for (const size of [100, 1000, 10000]) {
  const values = {};
  const memory = [];
  for (let i = -4; i < 20; i++) {
    globalThis.gc?.();
    const before = process.memoryUsage().heapUsed;
    const bucket = i < 0 ? {} : values;
    const project = measure(bucket, "buildModel", () => frame(size));
    const [model] = project.models;
    const query = measure(bucket, "topologyAndFrames", () => structuralQuery(model, project.toleranceM));
    measure(bucket, "resolveReferences", () => model.members.map(({ id }) => query.getMemberNodes(id)));
    measure(bucket, "incidentQueries", () => model.nodes.map(({ id }) => query.getIncidentMembers(id)));
    measure(bucket, "lengthQueries", () => model.members.map(({ id }) => query.getMemberLength(id)));
    measure(bucket, "freshLocalFrames", () => model.nodes.map(({ position }, n) =>
      memberGeometry(position, model.nodes[(n + 1) % size].position)));
    measure(bucket, "connectedComponents", () => query.getConnectedComponents());
    measure(bucket, "diagnostics", () => query.getDiagnostics());
    const changed = measure(bucket, "editNodeAndReindex", () => {
      const result = applyStructuralCommand(project, model.id, { type: "update-node", id: "N0", position: [-1, 0, 0] });
      if (!result.project) throw Error(result.error);
      return structuralQuery(result.project.models[0]);
    });
    if (changed.getMemberLength("M0") === query.getMemberLength("M0")) throw new Error("Edit did not update member length");
    const representation = measure(bucket, "deriveViewData", () => structuralScene(model, query, [0, 0, 0]));
    if (representation.lines.length !== size) throw new Error("Unexpected view size");
    if (i >= 0) memory.push(process.memoryUsage().heapUsed - before);
  }
  runs.push({ nodes: size, members: size, samples: 20,
    milliseconds: Object.fromEntries(Object.entries(values).map(([label, entries]) => [label, stats(entries)])),
    heapDeltaBytes: stats(memory) });
}

const ifc = new runtime.IfcAPI();
const started = performance.now();
await ifc.Init();
const wasmInitMs = performance.now() - started;
ifc.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
const ifcRuns = [];
try {
  for (const sample of ["physical", "analytical"]) {
    const bytes = Uint8Array.from(await readFile(new URL("../public/samples/aks-" + sample + "-frame.ifc", import.meta.url))).buffer;
    const values = {};
    let retained;
    for (let i = -4; i < 20; i++) {
      const bucket = i < 0 ? {} : values;
      const totalStart = performance.now();
      const { document, timings } = measure(bucket, "extract", () => extractIfc(ifc, runtime, bytes, defaultImportLimits));
      const start = performance.now();
      const asset = await buildIfcScene(document, sample + ".ifc", null, {}, timings);
      (bucket.normalize ??= []).push(performance.now() - start);
      try {
        const project = measure(bucket, "convertAnalytical", () => structuralProjectFromIfc({ ...document, index: indexIfc(document) },
          { name: sample, hasPhysical: document.parts.length > 0, fallbackId: "bench-" + sample }));
        retained = project.models.reduce((sum, model) => sum + model.retained.length, 0);
        (bucket.total ??= []).push(performance.now() - totalStart);
      } finally { asset.dispose(); }
    }
    ifcRuns.push({ sample, sourceBytes: bytes.byteLength, retained, samples: 20,
      milliseconds: Object.fromEntries(Object.entries(values).map(([label, entries]) => [label, stats(entries)])) });
  }
} finally { ifc.Dispose(); }

const report = { platform: platform(), cpu: cpus()[0]?.model, node: process.version, wasmInitMs,
  scenario: "Synthetic models, Node CPU, no GPU. Heap deltas include temporary JS allocations.",
  core: runs, ifc: ifcRuns };
const output = new URL("../../docs/v02/evidence/", import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL("structural-benchmark.json", output), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
