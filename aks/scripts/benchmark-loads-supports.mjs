import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { createLoadQuery } from "../src/lib/aks/structural/loads/query.ts";
import { loadExample } from "../src/lib/aks/structural/loads/examples.ts";
import { supportConditions } from "../src/lib/aks/structural/supports/conditions.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { buildLoadLayer } from "../src/features/viewer/scene/load-layer.ts";

const app = fileURLToPath(new URL("..", import.meta.url));
const out = path.resolve(app, process.env.AKS_TEST_EVIDENCE ?? "test-results/v034");
const repetitions = 15;
const warmups = 3;
const report = { environment: { node: process.version, os: os.version(), cpu: os.cpus()[0].model,
  logicalThreads: os.cpus().length, memoryGiB: Math.round(os.totalmem() / 2 ** 30), renderer: "Three.js CPU line buffers" },
warmups, repetitions, method: "Synchronous wall time, nearest-rank percentiles, no GPU submission", sizes: [] };
function measure(operation, setup = () => undefined) {
  const times = [];
  for (let i = 0; i < warmups + repetitions; i++) {
    const input = setup();
    const start = performance.now();
    operation(input, i);
    const duration = performance.now() - start;
    if (i >= warmups) times.push(duration);
  }
  times.sort((a, b) => a - b);
  return { p50: times[Math.ceil(times.length / 2) - 1], p95: times[Math.ceil(times.length * 0.95) - 1] };
}
function sample(n) {
  const seed = loadExample("self-weight", "Benchmark");
  const source = seed.models[0];
  const base = source.members[0];
  const { provenance } = base;
  const item = (id) => ({ id, label: id, provenance });
  const nodes = Array.from({ length: n + 1 }, (_, i) => ({ ...item("N" + i), position: [i * 3, 0, 0] }));
  const members = Array.from({ length: n }, (_, i) => ({ ...base, ...item("M" + i), startNodeId: nodes[i].id, endNodeId: nodes[i + 1].id }));
  const loadCases = [source.loadCases[0], ...Array.from({ length: 4 }, (_, i) => item("C" + i))];
  const loads = [source.loads[0], ...members.map((member, i) => ({ ...item("Q" + i), caseId: loadCases[1 + i % 4].id,
    frame: "global", target: { kind: "member", id: member.id }, action: { type: "line", forceNPerM: [0, 0, -4000], endForceNPerM: [0, 0, -7000] } }))];
  const combinations = Array.from({ length: 5 }, (_, i) => ({ ...item("Combo" + i), method: "linear-superposition",
    factors: loadCases.map(({ id }, j) => ({ caseId: id, factor: j % 2 ? -1.2 : 1 + i / 10 })) }));
  const model = { ...source, nodes, members, loadCases, loads, combinations, supports: [] };
  const values = nodes.slice(0, n).map(({ id }) => ({ label: "Pinned " + id, target: { kind: "node", id }, conditions: supportConditions("pinned") }));
  return { model, project: { ...seed, models: [model] }, values };
}
for (const n of [100, 1000, 10000]) {
  const { model, project, values } = sample(n);
  const source = model.loads[0];
  const activeQuery = createLoadQuery(model);
  const views = model.loadCases.map(({ id }) => activeQuery.forCase(id));
  const native = serializeStructuralProject(project);
  const chunk = {
    members: n, cases: model.loadCases.length, combinations: model.combinations.length, bytes: Buffer.byteLength(native),
    validateBatchAndHistory: measure(() => {
      const output = executeStructuralCommand(project, model.id, { type: "set-support", values });
      assert.equal(output.ok && output.changeSet.supportsAdded.length, n);
    }),
    expandWeight: measure((query) => assert.equal(query.forLoad(source).length, n), () => createLoadQuery(model)),
    resultantsCold: measure((query) => {
      for (const { id } of model.loadCases) assert.ok(query.forCase(id).complete);
    }, () => createLoadQuery(model)),
    fiveCombinations: measure((query) => {
      for (const entry of model.combinations) assert.ok(query.forCombination(entry).complete);
    }, () => {
      const query = createLoadQuery(model);
      for (const { id } of model.loadCases) query.forCase(id);
      return query;
    }),
    activeCaseCached: measure((query, i) => assert.equal(query.forCase(model.loadCases[i % views.length].id), views[i % views.length]), () => activeQuery),
    graphicBuffers: measure(() => {
      const layer = buildLoadLayer({ actions: views[0].entries, supports: [], releases: [], model, scale: 1, labels: false, combined: false },
        [0, 0, 0], n * 3, false);
      assert.ok(layer.segments >= n * 15);
      layer.dispose();
    }),
    editSharedMaterialAndRecompute: measure(() => {
      const item = model.materials[0];
      const edited = executeStructuralCommand(project, model.id, { type: "update-material", id: item.id,
        expectedRevision: item.revision, material: { ...item, densityKgM3: 7900 } });
      assert.ok(edited.ok);
      assert.equal(createLoadQuery(edited.project.models[0]).forLoad(source)[0].selfWeight.densityKgM3, 7900);
    }),
    save: measure(() => assert.equal(serializeStructuralProject(project).length, native.length)),
    reopen: measure(() => assert.equal(deserializeStructuralProject(native).models[0].members.length, n)),
  };
  report.sizes.push(chunk);
  console.log(JSON.stringify(chunk));
}
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "benchmark-loads.json"), JSON.stringify(report, null, 2));
if (process.argv.includes("--browser-fixtures")) {
  await Promise.all(report.sizes.map(async ({ members }) => {
    const native = serializeStructuralProject(sample(members).project);
    await writeFile(path.join(out, "benchmark-" + members + ".aks.json"), native);
  }));
}
