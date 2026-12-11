import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildConnectivityGraph,
  clearConnectivityGraphCache,
  computeConnectedComponents,
  ConnectivityEngine,
  detectStructuralIntersections,
  runMechanismScreening,
} from "../src/lib/aks/structural/connectivity/index.ts";
import { executeStructuralCommand } from "../src/lib/aks/structural/commands.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { rectangularSection } from "../src/lib/aks/structural/geometry.ts";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const outFile = path.resolve(appDir, process.argv[2] ?? "test-results/connectivity-benchmark.json");

const fixed6 = {
  tx: { type: "fixed" }, ty: { type: "fixed" }, tz: { type: "fixed" },
  rx: { type: "fixed" }, ry: { type: "fixed" }, rz: { type: "fixed" },
};

function makeGridModel(nx, ny, nz, name) {
  const project = newStructuralProject(name, `bench-${name}`);
  const m = project.models[0];
  const rect = rectangularSection(0.3, 0.5);
  const nodes = [];
  const members = [];
  const supports = [];
  const idOf = (x, y, z) => `n-${x}-${y}-${z}`;

  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const id = idOf(x, y, z);
        nodes.push({ id, label: id, position: [x * 5, y * 5, z * 3.5], provenance: userProvenance });
        if (z === 0) {
          supports.push({ id: `sup-${id}`, label: `S-${id}`, target: { kind: "node", id }, conditions: fixed6, preset: "fixed", provenance: userProvenance });
        }
      }
    }
  }
  let mIdx = 0;
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const a = idOf(x, y, z);
        if (x + 1 < nx) members.push({ id: `m-${mIdx++}`, label: `BX${mIdx}`, startNodeId: a, endNodeId: idOf(x + 1, y, z), type: "beam", sectionId: "sec1", materialId: "mat1", provenance: userProvenance });
        if (y + 1 < ny) members.push({ id: `m-${mIdx++}`, label: `BY${mIdx}`, startNodeId: a, endNodeId: idOf(x, y + 1, z), type: "beam", sectionId: "sec1", materialId: "mat1", provenance: userProvenance });
        if (z + 1 < nz) members.push({ id: `m-${mIdx++}`, label: `CZ${mIdx}`, startNodeId: a, endNodeId: idOf(x, y, z + 1), type: "column", sectionId: "sec1", materialId: "mat1", provenance: userProvenance });
      }
    }
  }

  return {
    ...project,
    models: [{
      ...m,
      nodes,
      members,
      supports,
      sections: [{ id: "sec1", label: "R300x500", category: "parametric", profileType: "rectangle", definition: { family: "rectangle", dimensionsM: { b: 0.3, h: 0.5 } }, dimensionsM: rect.dimensionsM, properties: rect.properties, provenance: userProvenance }],
      materials: [{ id: "mat1", label: "C30", category: "concrete", constitutiveModel: "linear-isotropic", elastic: { ePa: 33e9, gPa: 13.75e9, poisson: 0.2 }, densityKgM3: 2500, thermalExpansionPerK: 1e-5, provenance: userProvenance }],
    }],
  };
}

function measureScenario(label, project) {
  clearConnectivityGraphCache();
  const engine = new ConnectivityEngine();
  const heapBefore = process.memoryUsage().heapUsed;

  const t0 = performance.now();
  const report = engine.analyze(project);
  const coldMs = Number((performance.now() - t0).toFixed(2));

  const heapAfter = process.memoryUsage().heapUsed;
  const tWarm0 = performance.now();
  const warmReport = engine.analyze(project);
  const warmMs = Number((performance.now() - tWarm0).toFixed(3));

  // Sub-stage timings
  clearConnectivityGraphCache();
  const tg0 = performance.now();
  const g = buildConnectivityGraph(project, project.models[0]);
  const graphMs = Number((performance.now() - tg0).toFixed(2));
  const tc0 = performance.now();
  const comps = computeConnectedComponents(project.models[0], g);
  const componentsMs = Number((performance.now() - tc0).toFixed(2));
  const ti0 = performance.now();
  const ixs = detectStructuralIntersections(project.models[0]);
  const intersectionsMs = Number((performance.now() - ti0).toFixed(2));
  const ts0 = performance.now();
  runMechanismScreening(project.models[0], g, comps, report.releaseCompatibility, report.rigidLinkEvaluations);
  const screeningMs = Number((performance.now() - ts0).toFixed(2));

  // Visual-only edit cache test (material color update must NOT rebuild graph!)
  const recolored = {
    ...project,
    models: [{
      ...project.models[0],
      materials: project.models[0].materials.map((mat) => ({ ...mat, appearance: { colorHex: "#9E3B3E" } })),
    }],
  };
  const tv0 = performance.now();
  const visualRep = engine.analyze(recolored);
  const visualEditMs = Number((performance.now() - tv0).toFixed(3));

  const m = project.models[0];
  return {
    scenario: label,
    nodes: m.nodes.length,
    members: m.members.length,
    supports: m.supports.length,
    rigidLinks: m.rigidLinks?.length ?? 0,
    totalEntities: m.nodes.length + m.members.length + m.supports.length + (m.rigidLinks?.length ?? 0),
    components: comps.length,
    intersections: ixs.length,
    coldMs,
    warmCacheMs: warmMs,
    visualEditCacheHit: visualRep.cacheHit,
    visualEditMs,
    breakdownMs: { graphMs, componentsMs, intersectionsMs, screeningMs },
    heapDeltaMB: Number(((heapAfter - heapBefore) / (1024 * 1024)).toFixed(2)),
    cacheHit: warmReport.cacheHit,
    numericalStabilityVerified: report.mechanismScreening.numericalStabilityVerified,
  };
}

// 1. Scale benchmarks matching V0.4.0 grids (90 / 1,274 / 10,584 / 54,144)
const scales = [
  measureScenario("scale-100", makeGridModel(3, 3, 3, "s100")),
  measureScenario("scale-1000", makeGridModel(7, 7, 7, "s1k")),
  measureScenario("scale-10000", makeGridModel(14, 14, 14, "s10k")),
  measureScenario("scale-50000", makeGridModel(24, 24, 24, "s50k")),
];

// 2. Specialized stress scenarios
// 2a. 200 independent components
const multiComp = (() => {
  const p = newStructuralProject("multi-comp", "bench-mc");
  const nodes = [], members = [], supports = [];
  for (let i = 0; i < 200; i++) {
    nodes.push({ id: `a${i}`, label: `A${i}`, position: [i * 10, 0, 0], provenance: userProvenance });
    nodes.push({ id: `b${i}`, label: `B${i}`, position: [i * 10, 0, 3], provenance: userProvenance });
    members.push({ id: `m${i}`, label: `M${i}`, startNodeId: `a${i}`, endNodeId: `b${i}`, type: "column", provenance: userProvenance });
    if (i % 2 === 0) supports.push({ id: `s${i}`, label: `S${i}`, target: { kind: "node", id: `a${i}` }, conditions: fixed6, provenance: userProvenance });
  }
  return { ...p, models: [{ ...p.models[0], nodes, members, supports }] };
})();

// 2b. Dense 3D intersections (20 x 20 crossing grid without shared nodes = 400 crossings)
const denseIx = (() => {
  const p = newStructuralProject("dense-ix", "bench-dix");
  const nodes = [], members = [];
  for (let i = 0; i < 20; i++) {
    nodes.push({ id: `hx0-${i}`, label: `HX0-${i}`, position: [0, i * 2, 0], provenance: userProvenance });
    nodes.push({ id: `hx1-${i}`, label: `HX1-${i}`, position: [40, i * 2, 0], provenance: userProvenance });
    members.push({ id: `mh-${i}`, label: `MH-${i}`, startNodeId: `hx0-${i}`, endNodeId: `hx1-${i}`, type: "beam", provenance: userProvenance });
    nodes.push({ id: `vy0-${i}`, label: `VY0-${i}`, position: [i * 2, 0, 0], provenance: userProvenance });
    nodes.push({ id: `vy1-${i}`, label: `VY1-${i}`, position: [i * 2, 40, 0], provenance: userProvenance });
    members.push({ id: `mv-${i}`, label: `MV-${i}`, startNodeId: `vy0-${i}`, endNodeId: `vy1-${i}`, type: "beam", provenance: userProvenance });
  }
  return { ...p, models: [{ ...p.models[0], nodes, members }] };
})();

// 2c. 500 rigid links + coincident nodes + long spanning members
const heavyLinks = (() => {
  const base = makeGridModel(6, 6, 4, "rl");
  const m = base.models[0];
  const extraNodes = [];
  const rigidLinks = [];
  for (let i = 0; i < 120; i++) {
    const master = m.nodes[i % m.nodes.length];
    const slaveId = `sl-${i}`;
    extraNodes.push({ id: slaveId, label: `SL${i}`, position: [master.position[0] + 0.25, master.position[1], master.position[2]], provenance: userProvenance });
    rigidLinks.push({ id: `rl-${i}`, label: `RL${i}`, masterNodeId: master.id, slaveNodeId: slaveId, kind: "rigid-full", dofs: ["tx", "ty", "tz", "rx", "ry", "rz"], frame: "global", provenance: userProvenance });
  }
  return { ...base, models: [{ ...m, nodes: [...m.nodes, ...extraNodes], rigidLinks }] };
})();

// 2d. Successive topological edits (10 member splits + re-analysis)
const successiveEdits = (() => {
  let proj = makeGridModel(4, 4, 2, "edits");
  const engine = new ConnectivityEngine();
  const t0 = performance.now();
  for (let k = 0; k < 10; k++) {
    const memId = proj.models[0].members[0].id;
    const res = executeStructuralCommand(proj, proj.models[0].id, { type: "split-member", memberId: memId, mode: { kind: "midpoint" } });
    if (res.ok) proj = res.project;
    engine.analyze(proj);
  }
  return {
    scenario: "successive-10-splits",
    totalMs: Number((performance.now() - t0).toFixed(2)),
    finalMembers: proj.models[0].members.length,
    finalNodes: proj.models[0].nodes.length,
  };
})();

const payload = {
  version: JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  timestamp: new Date().toISOString(),
  scales,
  stressScenarios: [
    measureScenario("200-independent-components", multiComp),
    measureScenario("dense-400-intersections", denseIx),
    measureScenario("120-rigid-links", heavyLinks),
    successiveEdits,
  ],
};

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, JSON.stringify(payload, null, 2) + "\n");
console.log(JSON.stringify(payload, null, 2));
