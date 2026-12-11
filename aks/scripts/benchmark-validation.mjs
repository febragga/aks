import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { supportConditions } from "../src/lib/aks/structural/supports/conditions.ts";
import { ValidationEngine } from "../src/lib/aks/structural/validation/index.ts";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

function buildSyntheticGridProject(targetEntities) {
  // Generate a 3D frame grid whose nodes + members ~= targetEntities
  const side = Math.max(2, Math.round(Math.cbrt(targetEntities / 3.5)));
  const project = newStructuralProject(`Benchmark-${targetEntities}`);
  const nodes = [];
  const members = [];
  const supports = [];
  const section = {
    id: "sec-1",
    label: "R300x500",
    category: "parametric",
    provenance: userProvenance,
    definition: { family: "rectangle", dimensionsM: { b: 0.3, h: 0.5 } },
  };
  const material = {
    id: "mat-1",
    label: "C30",
    category: "concrete",
    constitutiveModel: "linear-isotropic",
    provenance: userProvenance,
    elastic: { ePa: 30e9, poisson: 0.2 },
    densityKgM3: 2500,
    thermalExpansionPerK: 1e-5,
  };

  const nodeId = (x, y, z) => `n-${x}-${y}-${z}`;
  for (let z = 0; z < side; z++) {
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const id = nodeId(x, y, z);
        nodes.push({ id, label: id, provenance: userProvenance, position: [x * 5, y * 5, z * 3.2] });
        if (z === 0) {
          supports.push({
            id: `sup-${id}`,
            label: `S-${id}`,
            provenance: userProvenance,
            target: { kind: "node", id },
            conditions: supportConditions("fixed"),
            preset: "fixed",
          });
        }
        if (x > 0) {
          members.push({
            id: `mx-${x}-${y}-${z}`,
            label: `MX-${x}-${y}-${z}`,
            provenance: userProvenance,
            startNodeId: nodeId(x - 1, y, z),
            endNodeId: id,
            type: "beam",
            sectionId: "sec-1",
            materialId: "mat-1",
          });
        }
        if (y > 0) {
          members.push({
            id: `my-${x}-${y}-${z}`,
            label: `MY-${x}-${y}-${z}`,
            provenance: userProvenance,
            startNodeId: nodeId(x, y - 1, z),
            endNodeId: id,
            type: "beam",
            sectionId: "sec-1",
            materialId: "mat-1",
          });
        }
        if (z > 0) {
          members.push({
            id: `mz-${x}-${y}-${z}`,
            label: `MZ-${x}-${y}-${z}`,
            provenance: userProvenance,
            startNodeId: nodeId(x, y, z - 1),
            endNodeId: id,
            type: "column",
            sectionId: "sec-1",
            materialId: "mat-1",
          });
        }
      }
    }
  }

  return {
    ...project,
    models: [{ ...project.models[0], nodes, members, sections: [section], materials: [material], supports }],
  };
}

const scenarios = [100, 1_000, 10_000, 50_000];
const results = [];

for (const target of scenarios) {
  const project = buildSyntheticGridProject(target);
  const m = project.models[0];
  const entityCount = m.nodes.length + m.members.length + m.supports.length;
  const engine = new ValidationEngine();

  const memBefore = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const cold = engine.validate(project);
  const coldMs = performance.now() - t0;

  const t1 = performance.now();
  const warm = engine.validate(project);
  const warmMs = performance.now() - t1;
  const memAfter = process.memoryUsage().heapUsed;

  results.push({
    targetScale: target,
    nodes: m.nodes.length,
    members: m.members.length,
    supports: m.supports.length,
    totalEntities: entityCount,
    coldMs: Number(coldMs.toFixed(2)),
    warmCacheMs: Number(warmMs.toFixed(3)),
    errors: cold.counts.errors,
    warnings: cold.counts.warnings,
    passedRules: cold.counts.passedRules,
    modelValid: cold.readiness.modelValid,
    solverReady: cold.readiness.solverReady,
    heapDeltaMB: Number(((memAfter - memBefore) / (1024 * 1024)).toFixed(2)),
    cacheHit: warm === cold,
  });
}

const payload = {
  version: "0.4.0",
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  timestamp: new Date().toISOString(),
  results,
};

const outDir = path.resolve(appDir, "../docs/v040/evidence");
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "validation-benchmark.json"), JSON.stringify(payload, null, 2) + "\n");
console.log(JSON.stringify(payload, null, 2));
