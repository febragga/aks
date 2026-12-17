import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LoadTransferEngine } from "../src/lib/aks/structural/load-transfer/engine.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { makeSurfaceFrame } from "../src/lib/aks/structural/surfaces/geometry.ts";

const make = (id, label = id) => ({ id, label, provenance: userProvenance });
const round = (v, d = 3) => Number(v.toFixed(d));

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return round(sorted[idx]);
}

function buildSlabGridProject(count) {
  const project = newStructuralProject(`Load transfer benchmark (${count})`, `ltr-bench-${count}`);
  const base = project.models[0];
  const nodes = [];
  const members = [];
  const surfaces = [];
  const loads = [];

  for (let i = 0; i < count; i++) {
    const ox = (i % 10) * 8;
    const oy = (Math.floor(i / 10) % 10) * 6;
    const oz = Math.floor(i / 100) * 3.5;
    const lx = 6;
    const ly = 4;
    const prefix = `s${i}`;
    const corners = [
      [ox, oy, oz],
      [ox + lx, oy, oz],
      [ox + lx, oy + ly, oz],
      [ox, oy + ly, oz],
    ];
    const nIds = corners.map((pos, k) => {
      const id = `${prefix}/n${k}`;
      nodes.push({ ...make(id), position: pos });
      return id;
    });
    const mIds = [0, 1, 2, 3].map((k) => {
      const id = `${prefix}/m${k}`;
      members.push({
        ...make(id),
        type: "beam",
        startNodeId: nIds[k],
        endNodeId: nIds[(k + 1) % 4],
      });
      return id;
    });
    const edgeCoords = [
      [[0, 0], [lx, 0]],
      [[lx, 0], [lx, ly]],
      [[lx, ly], [0, ly]],
      [[0, ly], [0, 0]],
    ];
    const connections = mIds.map((mId, k) => ({
      ...make(`${prefix}/c${k}`),
      target: { kind: "member", id: mId },
      domain: { kind: "line", start: edgeCoords[k][0], end: edgeCoords[k][1] },
      continuity: "rigid",
      confirmation: "confirmed",
    }));
    const surfaceId = `${prefix}/slab`;
    const isOneWay = i % 2 === 1;
    const openings = isOneWay
      ? [{
          ...make(`${prefix}/op0`),
          kind: "through",
          confirmation: "confirmed",
          loop: [[2.5, 1.5], [2.5, 2.5], [3.5, 2.5], [3.5, 1.5]],
        }]
      : [];
    surfaces.push({
      ...make(surfaceId),
      type: "planar",
      physicalKind: "slab",
      behavior: "plate",
      frame: makeSurfaceFrame([ox, oy, oz], [1, 0, 0], [0, 0, 1]),
      outer: [[0, 0], [lx, 0], [lx, ly], [0, ly]],
      reference: { kind: "middle" },
      openings,
      connections,
      boundaries: [],
      sectionId: "sec-slab",
      confirmation: "confirmed",
    });

    loads.push({
      ...make(`${prefix}/q-uni`),
      caseId: "lc-live",
      target: { kind: "surface", id: surfaceId },
      frame: "global",
      action: { type: "surface", pressurePa: [0, 0, -5000], areaBasis: "actual-surface" },
      active: true,
      transfer: isOneWay
        ? { strategy: "one-way", spanDirectionLocal: [0, 1], supportMemberIds: [mIds[0], mIds[2]] }
        : { strategy: "two-way-tributary" },
    });
    loads.push({
      ...make(`${prefix}/sw`),
      caseId: "lc-dead",
      target: { kind: "surface", id: surfaceId },
      frame: "global",
      action: { type: "self-weight", accelerationMS2: [0, 0, -9.81], factor: 1 },
      active: true,
      transfer: isOneWay
        ? { strategy: "one-way", spanDirectionLocal: [0, 1], supportMemberIds: [mIds[0], mIds[2]] }
        : { strategy: "two-way-tributary" },
    });
  }

  return {
    ...project,
    models: [{
      ...base,
      nodes,
      members,
      surfaces,
      loads,
      materials: [{
        ...make("mat-c30", "C30"),
        category: "concrete",
        constitutiveModel: "linear-isotropic",
        elastic: { ePa: 30e9, poisson: 0.2 },
        densityKgM3: 2500,
      }],
      surfaceSections: [{
        ...make("sec-slab", "Slab 150"),
        family: "homogeneous-constant",
        constitutiveModel: "linear-elastic-isotropic",
        thicknessM: 0.15,
        materialId: "mat-c30",
      }],
      loadCases: [
        { ...make("lc-dead", "G"), nature: "dead" },
        { ...make("lc-live", "Q"), nature: "live" },
      ],
    }],
  };
}

const rows = [];
const counts = [10, 100, 1000];
for (const count of counts) {
  const project = buildSlabGridProject(count);
  const coldRuns = count === 1000 ? 5 : 11;
  const coldTimes = [];
  let lastReport = null;

  globalThis.gc?.();
  const heapBefore = process.memoryUsage().heapUsed;

  for (let r = 0; r < coldRuns; r++) {
    const engine = new LoadTransferEngine();
    const t0 = performance.now();
    lastReport = engine.evaluate(project);
    coldTimes.push(performance.now() - t0);
  }
  const heapAfter = process.memoryUsage().heapUsed;

  // Incremental cache test: warm full hit + 1-surface mutation
  const incEngine = new LoadTransferEngine();
  incEngine.evaluate(project);
  const tWarm0 = performance.now();
  const warmReport = incEngine.evaluate(project);
  const warmCacheMs = round(performance.now() - tWarm0);

  const editedProject = {
    ...project,
    models: [{
      ...project.models[0],
      loads: project.models[0].loads.map((l, idx) =>
        idx === 0 && l.action.type === "surface"
          ? { ...l, action: { ...l.action, pressurePa: [0, 0, -6000] } }
          : l,
      ),
    }],
  };
  const tInc0 = performance.now();
  const incReport = incEngine.evaluate(editedProject);
  const singleSurfaceEditMs = round(performance.now() - tInc0);

  // Cooperative cancellation test on 1000-surface model
  let cancellationMs = null;
  let cancelledCleanly = null;
  if (count === 1000) {
    const ac = new AbortController();
    const cancelEngine = new LoadTransferEngine();
    const tCancel0 = performance.now();
    let seenProgress = 0;
    const cancelRep = cancelEngine.evaluate(project, {
      signal: ac.signal,
      onProgress: ({ completed }) => {
        seenProgress = completed;
        if (completed >= 25) ac.abort();
      },
    });
    cancellationMs = round(performance.now() - tCancel0);
    cancelledCleanly = cancelRep.cancelled === true && seenProgress < project.models[0].loads.length;
  }

  let maxForceResidualN = 0;
  let maxMomentResidualNm = 0;
  let allVerified = true;
  for (const res of lastReport.results) {
    maxForceResidualN = Math.max(maxForceResidualN, res.conservation.forceErrorNormN);
    maxMomentResidualNm = Math.max(maxMomentResidualNm, res.conservation.momentErrorNormNm);
    if (res.conservation.status !== "verified") allVerified = false;
  }

  rows.push({
    surfaces: count,
    members: project.models[0].members.length,
    surfaceLoads: project.models[0].loads.length,
    runs: coldRuns,
    coldMedianMs: percentile(coldTimes, 50),
    coldP95Ms: percentile(coldTimes, 95),
    warmCacheMs,
    warmCacheHits: warmReport.stats.cacheHits,
    singleSurfaceEditMs,
    singleSurfaceEditCacheHits: incReport.stats.cacheHits,
    singleSurfaceEditCacheMisses: incReport.stats.cacheMisses,
    generatedMemberLoads: lastReport.stats.generatedMemberLoadCount,
    femDescriptors: lastReport.stats.femDescriptorCount,
    unassignedRegions: lastReport.stats.unassignedRegionCount,
    allConservationVerified: allVerified,
    maxForceResidualN: Number(maxForceResidualN.toExponential(3)),
    maxMomentResidualNm: Number(maxMomentResidualNm.toExponential(3)),
    heapDeltaMb: round((heapAfter - heapBefore) / (1024 * 1024), 2),
    ...(cancellationMs !== null ? { cancellationMs, cancelledCleanly } : {}),
  });
}

const payload = {
  generatedAt: new Date().toISOString(),
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    cpuCores: os.cpus().length,
    totalMemoryGb: round(os.totalmem() / (1024 ** 3), 2),
  },
  rows,
};

const outArg = process.argv[2];
const outPath = outArg
  ? path.resolve(outArg)
  : path.resolve("../docs/v043/evidence/load-transfer-benchmark.json");
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
