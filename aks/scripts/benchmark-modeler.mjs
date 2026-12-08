import { mkdir, writeFile } from "node:fs/promises";
import { cpus, platform } from "node:os";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { createPresetCPlane, defaultGridSettings } from "../src/lib/aks/structural/cplane.ts";
import { previewGeneratedStructure } from "../src/lib/aks/structural/generators.ts";
import {
  createStructuralHistory,
  pushHistoryRecord,
  redoStructuralProject,
  undoStructuralProject,
} from "../src/lib/aks/structural/history.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { defaultSnapSettings, resolveStructuralPoint } from "../src/lib/aks/structural/snap.ts";
import { IncrementalStructuralIndex } from "../src/lib/aks/structural/spatial-index.ts";

const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (q) => Number(sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)].toFixed(3));
  return { p50: quantile(0.5), p95: quantile(0.95) };
};

function measure(values, label, fn) {
  const t0 = performance.now();
  const res = fn();
  (values[label] ??= []).push(performance.now() - t0);
  return res;
}

function syntheticFrame(size) {
  const project = newStructuralProject("Bench Modeler", "bm-" + size);
  const nodes = Array.from({ length: size }, (_, i) => ({
    id: "N" + i,
    label: "N" + String(i + 1).padStart(5, "0"),
    provenance: userProvenance,
    position: [(i % 100) * 3, Math.floor(i / 100) * 3, (i % 3) * 2],
  }));
  const members = nodes.map((node, i) => ({
    id: "M" + i,
    label: "M" + String(i + 1).padStart(5, "0"),
    provenance: userProvenance,
    startNodeId: node.id,
    endNodeId: nodes[(i + 1) % nodes.length].id,
    type: "generic",
  }));
  return { ...project, models: [{ ...project.models[0], nodes, members }] };
}

const cplane = createPresetCPlane("world-xy");
const runs = [];

for (const size of [100, 1000, 10000]) {
  const values = {};
  const memory = [];
  const baseProject = syntheticFrame(size);
  const modelId = baseProject.models[0].id;
  const incremental = new IncrementalStructuralIndex(baseProject.models[0], baseProject.toleranceM);

  for (let i = -3; i < 15; i++) {
    globalThis.gc?.();
    const beforeHeap = process.memoryUsage().heapUsed;
    const bucket = i < 0 ? {} : values;

    const fullRebuild = measure(bucket, "fullReindexOnMove", () => {
      const moved = executeStructuralCommand(baseProject, modelId, {
        type: "move-entities",
        entityIds: ["N0"],
        delta: [0.5, 0, 0],
      });
      return structuralQuery(moved.project.models[0], moved.project.toleranceM);
    });

    const movedCmd = executeStructuralCommand(baseProject, modelId, {
      type: "move-entities",
      entityIds: ["N0"],
      delta: [0.5, 0, 0],
    });
    measure(bucket, "incrementalIndexUpdate", () => {
      incremental.applyChangeSet(movedCmd.changeSet);
    });
    // Reset incremental back to base state
    const undoChange = undoStructuralProject(movedCmd.project, pushHistoryRecord(createStructuralHistory(), movedCmd.record));
    incremental.applyChangeSet({
      modelId,
      nodesUpdated: [{ before: movedCmd.changeSet.nodesUpdated[0].after, after: movedCmd.changeSet.nodesUpdated[0].before }],
    });
    if (!undoChange.project) throw new Error("Undo failed");

    measure(bucket, "osnapIndexed", () =>
      resolveStructuralPoint({
        model: baseProject.models[0],
        rawPoint: [6.05, 3.02, 0.01],
        cplane,
        grid: defaultGridSettings,
        settings: defaultSnapSettings,
        index: incremental,
      })
    );

    let history = createStructuralHistory(50);
    history = pushHistoryRecord(history, movedCmd.record);
    const undone = measure(bucket, "undoMove", () => undoStructuralProject(movedCmd.project, history));
    measure(bucket, "redoMove", () => redoStructuralProject(undone.project, undone.history));

    measure(bucket, "moveBatch50", () =>
      executeStructuralCommand(baseProject, modelId, {
        type: "move-entities",
        entityIds: Array.from({ length: Math.min(50, size) }, (_, k) => "N" + k),
        delta: [1, 0, 0],
      })
    );

    measure(bucket, "splitMember", () =>
      executeStructuralCommand(baseProject, modelId, {
        type: "split-member",
        memberId: "M0",
        mode: { kind: "midpoint" },
      })
    );

    if (fullRebuild.getSummary().nodes !== size) throw new Error("Unexpected size");
    if (i >= 0) memory.push(process.memoryUsage().heapUsed - beforeHeap);
  }

  runs.push({
    nodes: size,
    members: size,
    samples: 15,
    milliseconds: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, stats(v)])),
    heapDeltaBytes: stats(memory),
  });
}

// Parametric generator benchmark
const genValues = {};
for (let i = -3; i < 15; i++) {
  const bucket = i < 0 ? {} : genValues;
  measure(bucket, "previewSpatialFrame5x5x4", () =>
    previewGeneratedStructure({
      kind: "spatial-frame",
      origin: [0, 0, 0],
      baysX: 5,
      bayLengthXM: 5,
      baysY: 5,
      bayLengthYM: 5,
      stories: 4,
      storyHeightM: 3.2,
    })
  );
}

const report = {
  version: "0.3.0",
  platform: platform(),
  cpu: cpus()[0]?.model,
  node: process.version,
  scenario: "Synthetic reticulated structures (100 / 1,000 / 10,000 nodes & members), Node CPU, no GPU.",
  modeler: runs,
  generators: Object.fromEntries(Object.entries(genValues).map(([k, v]) => [k, stats(v)])),
};

const outDir = new URL("../../docs/v03/evidence/", import.meta.url);
await mkdir(outDir, { recursive: true });
await writeFile(new URL("modeler-benchmark.json", outDir), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
