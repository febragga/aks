import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { availableParallelism, cpus } from "node:os";
import { performance } from "node:perf_hooks";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { evaluateMaterial } from "../src/lib/aks/structural/materials/engine.ts";
import { structuralQuery } from "../src/lib/aks/structural/query.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";

const evidence = new URL("../../docs/v033/evidence/", import.meta.url);
const base = structuralExample("beam", "Material benchmark", true, true);
const seed = base.models[0];
const rounded = (value) => Number(value.toFixed(3));
const time = (operation) => {
  const start = performance.now();
  const value = operation();
  return { value, ms: rounded(performance.now() - start) };
};
const series = [];
for (const count of [100, 1000, 10_000]) for (const definitions of [1, 50]) {
  const materials = Array.from({ length: definitions }, (_, i) =>
    ({ ...seed.materials[0], id: "material-" + i, elastic: { ePa: 200e9 + i * 1e6, poisson: .3 } }));
  const members = Array.from({ length: count }, (_, i) => ({ ...seed.members[0], id: "member-" + i,
    label: "M" + (i + 1), materialId: materials[i % definitions].id }));
  const project = { ...base, models: [{ ...seed, materials, members }] };
  const unassigned = { ...base, models: [{ ...seed, materials,
    members: members.map((item) => ({ ...item, materialId: undefined })) }] };
  const passes = [];
  for (let repeat = 0; repeat < 7; repeat++) {
    globalThis.gc?.();
    const heapStart = process.memoryUsage().heapUsed;
    const cold = time(() => materials.map((item) => evaluateMaterial({ ...item })));
    for (const item of materials) evaluateMaterial(item);
    const warm = time(() => members.map((_, i) => evaluateMaterial(materials[i % definitions])));
    const memberProperties = time(() => {
      const query = structuralQuery(project.models[0]);
      return members.map(({ id }) => query.getMemberStiffness(id));
    });
    const chosen = materials[0];
    const assignment = time(() => executeStructuralCommand(unassigned, seed.id, { type: "assign-material",
      memberIds: members.map(({ id }) => id), materialId: chosen.id }));
    assert.ok(assignment.value.ok);
    assert.equal(assignment.value.changeSet.membersUpdated.length, count);
    assert.ok(assignment.value.project.models[0].members.every(({ materialId }) => materialId === chosen.id));
    const revision = time(() => executeStructuralCommand(assignment.value.project, seed.id, { type: "update-material", id: chosen.id,
      expectedRevision: 1, material: { ...chosen, elastic: { ...chosen.elastic, ePa: 100e9 } } }));
    assert.ok(revision.value.ok);
    const refreshed = structuralQuery(revision.value.project.models[0]);
    assert.equal(refreshed.getMaterialMembers(chosen.id).length, count);
    assert.equal(refreshed.getMemberStiffness(members.at(-1).id).eaN, memberProperties.value[0].eaN / 2);
    const serialize = time(() => serializeStructuralProject(revision.value.project));
    const restore = time(() => deserializeStructuralProject(serialize.value));
    assert.equal(restore.value.models[0].materials.length, definitions);
    passes.push({ coldMs: cold.ms, cachedLookupMs: warm.ms, memberPropertiesMs: memberProperties.ms, assignMs: assignment.ms,
      editSharedMs: revision.ms, serializeMs: serialize.ms, deserializeMs: restore.ms,
      serializedBytes: Buffer.byteLength(serialize.value), heapDeltaMiB: rounded((process.memoryUsage().heapUsed - heapStart) / 2 ** 20) });
  }
  const median = Object.fromEntries(Object.keys(passes[0]).map((key) => [key, passes.map((sample) => sample[key]).sort((a, b) => a-b)[3]]));
  series.push({ count, definitions, median, passes });
}
const report = { node: process.version, platform: process.platform, cpu: cpus()[0]?.model, availableParallelism: availableParallelism(), series };
await mkdir(evidence, { recursive: true });
await writeFile(new URL("materials-benchmark.json", evidence), JSON.stringify(report, null, 2) + "\n");
console.table(series.map(({ count, definitions, median }) => ({ count, definitions, ...median })));
