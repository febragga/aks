import { writeFile } from "node:fs/promises";
import { ShapeGeometry } from "three";
import { readFile } from "node:fs/promises";
import { defaultImportLimits } from "../src/lib/akg/import.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { ConnectivityEngine } from "../src/lib/aks/structural/connectivity/engine.ts";
import { structuralProjectFromIfc } from "../src/lib/aks/structural/ifc-adapter.ts";
import { newStructuralProject, userProvenance } from "../src/lib/aks/structural/model.ts";
import { indexSurfaceCandidates } from "../src/lib/aks/structural/surfaces/candidates.ts";
import { evaluateSurfaceGeometry, makeSurfaceFrame, throughOpenings } from "../src/lib/aks/structural/surfaces/geometry.ts";
import { ValidationEngine } from "../src/lib/aks/structural/validation/engine.ts";
import { surfaceDisplayShape } from "../src/features/viewer/scene/surface-layer.ts";

const make = (id) => ({ id, label: id, provenance: userProvenance });
const round = (value) => Number(value.toFixed(3));
function measure(fn) {
  const started = performance.now();
  const value = fn();
  return { value, ms: round(performance.now() - started) };
}

function fixture(count) {
  const project = newStructuralProject("Synthetic surface benchmark", "surfaces-" + count);
  const model = project.models[0];
  const surfaces = [], nodes = [], members = [];
  for (let i = 0; i < count; i++) {
    const id = "slab-" + i;
    const origin = [(i % 10) * 8, Math.floor(i / 10) % 10 * 8, Math.floor(i / 100) * 3.5];
    const frame = makeSurfaceFrame(origin, [1, 0, 0], [0, 0, 1]);
    const openings = Array.from({ length: 2 }, (_, j) => ({
      ...make(id + "/opening-" + j), kind: "through", confirmation: "confirmed",
      loop: [[1 + j * 2, 1], [1 + j * 2, 2], [2 + j * 2, 2], [2 + j * 2, 1]],
    }));
    const nodeIds = [[0, 0], [6, 0], [6, .7], [0, .7]].map(([x, y], j) => {
      const node = { ...make(id + "/node-" + j), position: [origin[0] + x, origin[1] + y, origin[2]] };
      nodes.push(node);
      return node.id;
    });
    for (let j = 0; j < 4; j++) members.push({ ...make(id + "/member-" + j), type: "beam",
      startNodeId: nodeIds[j], endNodeId: nodeIds[(j + 1) % 4] });
    const connections = [{ ...make(id + "/line"), target: { kind: "member", id: id + "/member-0" },
      domain: { kind: "line", start: [0, 0], end: [6, 0] }, continuity: "rigid", confirmation: "confirmed" },
    { ...make(id + "/point"), target: { kind: "node", id: nodeIds[2] },
      domain: { kind: "point", point: [6, .7] }, continuity: "rigid", confirmation: "confirmed" }];
    surfaces.push({ ...make(id), type: "planar", physicalKind: "slab", behavior: "plate", frame,
      outer: [[0, 0], [6, 0], [6, 3], [5, 3], [5, 4], [0, 4]],
      reference: { kind: "middle" }, openings, connections, boundaries: [], sectionId: "section", confirmation: "confirmed" });
  }
  return { ...project, models: [{ ...model, surfaces, nodes, members,
    surfaceSections: [{ ...make("section"), family: "homogeneous-constant", constitutiveModel: "linear-elastic-isotropic",
      thicknessM: .12, materialId: "material" }],
    materials: [{ ...make("material"), constitutiveModel: "linear-isotropic", elastic: { ePa: 30e9, poisson: .2 }, densityKgM3: 2500 }],
  }] };
}
const rows = [];
for (const count of [10, 100, 1000]) {
  globalThis.gc?.();
  const before = process.memoryUsage().heapUsed;
  const project = fixture(count);
  const [model] = project.models;
  const tolerance = project.toleranceM;
  const geometry = measure(() => model.surfaces.map((surface) => evaluateSurfaceGeometry(surface, tolerance)).every(({ properties }) => !!properties));
  const warm = measure(() => model.surfaces.forEach((surface) => evaluateSurfaceGeometry(surface, tolerance)));
  const triangulation = measure(() => model.surfaces.reduce((total, surface) => {
    const shape = surfaceDisplayShape(surface.outer, throughOpenings(surface).map(({ loop }) => loop));
    const graphic = new ShapeGeometry(shape);
    const triangles = graphic.index.count / 3;
    graphic.dispose();
    return total + triangles;
  }, 0));
  const candidates = measure(() => {
    const find = indexSurfaceCandidates(model, tolerance);
    return model.surfaces.reduce((sum, surface) => sum + find(surface).length, 0);
  });
  const engine = new ConnectivityEngine();
  const graph = measure(() => engine.analyze(project));
  const warmGraph = measure(() => engine.analyze(project));
  const validator = new ValidationEngine();
  const validation = measure(() => validator.validate(project));
  const edited = { ...project, models: [{ ...model, surfaces: model.surfaces.map((surface, i) =>
    i ? surface : { ...surface, label: surface.label + " (renamed)" }) }] };
  const edit = measure(() => engine.analyze(edited));
  rows.push({ surfaces: count, members: model.members.length, nodes: model.nodes.length, openings: 2 * count,
    confirmedInterfaces: 2 * count, validGeometry: geometry.value, geometryMs: geometry.ms, cachedGeometryMs: warm.ms,
    graphicsTriangles: triangulation.value, triangulationMs: triangulation.ms, candidateCount: candidates.value,
    candidateIndexAndQueriesMs: candidates.ms, connectivityColdMs: graph.ms, connectivityWarmMs: warmGraph.ms,
    visualizationEditMs: edit.ms, visualizationEditCacheHit: edit.value.cacheHit,
    validationMs: validation.ms, surfaceModelReady: validation.value.readiness.surfaceModelReady,
    heapDeltaMb: round((process.memoryUsage().heapUsed - before) / 1024 ** 2),
  });
}
async function benchmarkIfc() {
  const runtime = await import("web-ifc");
  const api = new runtime.IfcAPI();
  await api.Init();
  api.SetLogLevel(runtime.LogLevel.LOG_LEVEL_OFF);
  const files = ["2x3-architecture", "4-opening", "4-structural", "43-bridge"];
  const corpus = await Promise.all(files.map(async (name) => [name,
    Uint8Array.from(await readFile(new URL("../test-results/v012/corpus/" + name + ".ifc", import.meta.url))).buffer]));
  const seed = await readFile(new URL("../public/samples/aks-physical-frame.ifc", import.meta.url), "utf8");
  const records = Array.from({ length: 1000 }, (_, i) => {
    const id = 1000 + i * 4;
    const guid = "1SrfBenchmark" + String(i).padStart(9, "0");
    return [
      `#${id}=IFCCARTESIANPOINT((${(i % 20) * 8}.,${(Math.floor(i / 20) % 10) * 8}.,${Math.floor(i / 200) * 4}.));`,
      `#${id + 1}=IFCAXIS2PLACEMENT3D(#${id},#13,#14);`,
      `#${id + 2}=IFCLOCALPLACEMENT(#25,#${id + 1});`,
      `#${id + 3}=IFCSLAB('${guid}',#5,'Surface ${i}',$,$,#${id + 2},#105,$,.FLOOR.);`,
    ].join("\n");
  }).join("\n");
  const input = seed.replace(/ENDSEC;\s*END-ISO-10303-21;/, records + "\nENDSEC;\nEND-ISO-10303-21;");
  corpus.push(["synthetic-ifc4-1000-slabs", new TextEncoder().encode(input).buffer]);
  return corpus.map(([name, bytes]) => {
    const { value: { document }, ms: extractionMs } = measure(() => extractIfc(api, runtime, bytes, defaultImportLimits));
    const { value: project, ms: structuralAdaptationMs } = measure(() => structuralProjectFromIfc({ ...document,
      schema: document.sourceSchema, index: indexIfc(document) }, { name, fallbackId: name, hasPhysical: document.parts.length > 0 }));
    const surfaces = project.models.flatMap((model) => model.surfaces);
    return { name, schema: document.sourceSchema, bytes: bytes.byteLength, extractionMs, structuralAdaptationMs,
      physicalParts: document.parts.length, proposed: surfaces.filter((surface) => surface.confirmation === "proposed").length,
      confirmed: surfaces.filter((surface) => surface.confirmation === "confirmed").length,
      retainedSurfaceReferences: surfaces.filter((surface) => surface.type !== "planar").length };
  });
}

const includeIfc = process.argv.includes("--ifc");
const report = JSON.stringify({ node: process.version, platform: process.platform, rows,
  ...(includeIfc && { ifc: await benchmarkIfc() }) }, null, 2) + "\n";
const outputPath = process.argv.slice(2).find((arg) => arg !== "--ifc");
if (outputPath) await writeFile(outputPath, report);
process.stdout.write(report);
