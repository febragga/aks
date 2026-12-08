import type { DxfRepair, Point2 } from "../model.ts";
import type { DxfSegment } from "./dxf-geometry.ts";
import { dxfLimits } from "./dxf-parser.ts";

export type TopologyIssue = "complexity-limit-exceeded" | "vertex-limit-exceeded" | "ambiguous-endpoint"
  | "open-contour" | "branching-vertex" | "self-intersection" | "touching-contours" | "overlapping-segments"
  | "degenerate-contour" | "disconnected-regions" | "nested-island";
export interface TopologyDiagnostic {
  readonly code: TopologyIssue;
  readonly points?: readonly Point2[];
  readonly entityIds?: readonly string[];
}
export interface DxfRegion {
  readonly outer: readonly Point2[];
  readonly holes: readonly (readonly Point2[])[];
  readonly entityIds: readonly string[];
}
export type DxfTopology = {
  readonly loops: readonly (readonly Point2[])[];
  readonly regions: readonly DxfRegion[];
  readonly diagnostics: readonly TopologyDiagnostic[];
  readonly gaps: readonly DxfRepair[];
  readonly repairs: readonly DxfRepair[];
  readonly duplicateSegmentsRemoved: number;
  readonly degenerateSegmentsRemoved: number;
  readonly maxCoincidenceShiftM: number;
};

type Edge = { a: number; b: number; entityId: string };
type Graph = { points: Point2[]; edges: Edge[]; adjacency: number[][]; duplicateSegmentsRemoved: number; degenerateSegmentsRemoved: number };
type Bounds = { lo: Point2; hi: Point2 };
type Budget = { comparisons: number };
class TopologyLimit extends Error {}

const compare = (a: Point2, b: Point2) => a[0] - b[0] || a[1] - b[1];
const distance = (a: Point2, b: Point2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a: Point2, b: Point2, c: Point2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const halfway = (a: Point2, b: Point2): Point2 => [a[0] + (b[0] - a[0]) / 2, a[1] + (b[1] - a[1]) / 2];
const bounds = (a: Point2, b: Point2): Bounds => ({ lo: [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
  hi: [Math.max(a[0], b[0]), Math.max(a[1], b[1])] });

function spend(budget: Budget, count = 1) {
  budget.comparisons += count;
  if (budget.comparisons > dxfLimits.comparisons) throw new TopologyLimit();
}

function nearby(points: readonly Point2[], tolerance: number, budget: Budget, visit: (i: number, j: number, separation: number) => void) {
  const cells = new Map<string, number[]>();
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    const u = Math.floor(x / tolerance), v = Math.floor(y / tolerance);
    for (let j = -1; j <= 1; j++) {
      for (let k = -1; k <= 1; k++) {
        for (const other of cells.get((u + j) + "," + (v + k)) ?? []) {
          spend(budget);
          const separation = distance(points[i], points[other]);
          if (separation <= tolerance) visit(i, other, separation);
        }
      }
    }
    const key = u + "," + v;
    const bucket = cells.get(key);
    if (bucket) bucket.push(i);
    else cells.set(key, [i]);
  }
}

function makeGraph(points: Point2[], raw: readonly Edge[], tolerance: number): Graph {
  const adjacency: number[][] = points.map(() => []);
  const seen = new Set<string>();
  const edges: Edge[] = [];
  let duplicateSegmentsRemoved = 0, degenerateSegmentsRemoved = 0;
  for (const edge of raw) {
    if (edge.a === edge.b || distance(points[edge.a], points[edge.b]) <= tolerance) { degenerateSegmentsRemoved++; continue; }
    const key = Math.min(edge.a, edge.b) + "," + Math.max(edge.a, edge.b);
    if (seen.has(key)) { duplicateSegmentsRemoved++; continue; }
    seen.add(key);
    adjacency[edge.a].push(edges.length);
    adjacency[edge.b].push(edges.length);
    edges.push(edge);
  }
  return { points, adjacency, edges, duplicateSegmentsRemoved, degenerateSegmentsRemoved };
}

function cluster(segments: readonly DxfSegment[], tolerance: number, budget: Budget) {
  const unique = new Map<string, Point2>();
  const key = (p: Point2) => p[0] + "," + p[1];
  for (const { a, b } of segments) { unique.set(key(a), a); unique.set(key(b), b); }
  const points = [...unique.values()].sort(compare);
  const ids = new Map(points.map((point, i) => [key(point), i]));
  const parent = points.map((_, i) => i);
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  nearby(points, tolerance, budget, (i, j) => {
    const u = root(i), v = root(j);
    parent[Math.max(u, v)] = Math.min(u, v);
  });
  const boxes = new Map<number, Bounds>();
  let maxShift = 0;
  for (let i = 0; i < points.length; i++) {
    const representative = root(i);
    maxShift = Math.max(maxShift, distance(points[i], points[representative]));
    const box = boxes.get(representative) ?? bounds(points[i], points[i]);
    boxes.set(representative, {
      lo: [Math.min(box.lo[0], points[i][0]), Math.min(box.lo[1], points[i][1])],
      hi: [Math.max(box.hi[0], points[i][0]), Math.max(box.hi[1], points[i][1])],
    });
  }
  const ambiguous = [...boxes.values()].find(({ lo, hi }) => distance(lo, hi) > tolerance * (1 + 1e-12));
  return { ambiguous, maxShift, graph: makeGraph(points, segments.map(({ a, b, entityId }) =>
    ({ a: root(ids.get(key(a))!), b: root(ids.get(key(b))!), entityId })), tolerance) };
}

function gapCandidates(graph: Graph, tolerance: number, budget: Budget) {
  const endpoints = graph.adjacency.flatMap((row, id) => row.length === 1 ? [id] : []);
  const pairs: { a: number; b: number; repair: DxfRepair }[] = [];
  const counts = new Map<number, number>();
  if (tolerance > 0) nearby(endpoints.map((id) => graph.points[id]), tolerance, budget, (i, j, distanceM) => {
    const a = endpoints[j], b = endpoints[i];
    if (graph.adjacency[a][0] === graph.adjacency[b][0]) return;
    const first = graph.points[a], second = graph.points[b];
    pairs.push({ a, b, repair: { ends: [first, second], midpoint: halfway(first, second), distanceM } });
    counts.set(a, (counts.get(a) ?? 0) + 1);
    counts.set(b, (counts.get(b) ?? 0) + 1);
  });
  return { endpoints, ambiguous: endpoints.filter((id) => (counts.get(id) ?? 0) > 1),
    pairs: pairs.filter(({ a, b }) => counts.get(a) === 1 && counts.get(b) === 1) };
}

function intersection(a: Point2, b: Point2, c: Point2, d: Point2, shared: boolean, tolerance: number) {
  const orient = (p: Point2, q: Point2, r: Point2) => {
    const value = cross(p, q, r);
    return Math.abs(value) <= distance(p, q) * tolerance ? 0 : Math.sign(value);
  };
  const u = orient(a, b, c), v = orient(a, b, d), w = orient(c, d, a), x = orient(c, d, b);
  if (!u && !v && !w && !x) {
    const axis = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]) ? 1 : 0;
    const overlap = Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]))
      - Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis]));
    if (overlap > tolerance) return "overlapping-segments";
    return !shared && overlap >= -tolerance ? "touching-contours" : undefined;
  }
  if (shared) return;
  if (u * v < 0 && w * x < 0) return "self-intersection";
  const on = (p: Point2, q: Point2, r: Point2) => {
    const box = bounds(p, q);
    return r[0] >= box.lo[0] - tolerance && r[0] <= box.hi[0] + tolerance
      && r[1] >= box.lo[1] - tolerance && r[1] <= box.hi[1] + tolerance;
  };
  if (!u && on(a, b, c) || !v && on(a, b, d) || !w && on(c, d, a) || !x && on(c, d, b)) return "touching-contours";
}

function firstIntersection(graph: Graph, tolerance: number, budget: Budget): TopologyDiagnostic | undefined {
  const { edges, points } = graph;
  const boxes = edges.map((edge) => ({ edge, ...bounds(points[edge.a], points[edge.b]) }));
  if (!boxes.length) return;
  const axes = boxes.reduce(([y, z], box) => [y + box.hi[0] - box.lo[0], z + box.hi[1] - box.lo[1]], [0, 0]);
  // Sweep along the axis with less total interval coverage relative to the scene's span.
  const span = boxes.reduce(([bottom, top], box) => [[Math.min(bottom[0], box.lo[0]), Math.min(bottom[1], box.lo[1])],
    [Math.max(top[0], box.hi[0]), Math.max(top[1], box.hi[1])]], [[Infinity, Infinity], [-Infinity, -Infinity]]);
  const sweep = axes[0] / Math.max(tolerance, span[1][0] - span[0][0]) <= axes[1] / Math.max(tolerance, span[1][1] - span[0][1]) ? 0 : 1;
  const other = 1 - sweep;
  boxes.sort((a, b) => a.lo[sweep] - b.lo[sweep] || a.lo[other] - b.lo[other]);
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length && boxes[j].lo[sweep] <= a.hi[sweep] + tolerance; j++) {
      spend(budget);
      const b = boxes[j];
      if (b.lo[other] > a.hi[other] + tolerance || a.lo[other] > b.hi[other] + tolerance) continue;
      const shared = a.edge.a === b.edge.a || a.edge.a === b.edge.b || a.edge.b === b.edge.a || a.edge.b === b.edge.b;
      const witnesses = [points[a.edge.a], points[a.edge.b], points[b.edge.a], points[b.edge.b]] as const;
      const code = intersection(...witnesses, shared, tolerance);
      if (code) {
        let locations: readonly Point2[] = witnesses;
        if (code === "self-intersection") {
          const [a, b, c, d] = witnesses;
          const dy = b[0] - a[0], dz = b[1] - a[1], ey = d[0] - c[0], ez = d[1] - c[1];
          const t = ((c[0] - a[0])*ez - (c[1] - a[1])*ey) / (dy*ez - dz*ey);
          locations = [[a[0] + t*dy, a[1] + t*dz]];
        }
        return { code, points: locations, entityIds: [a.edge.entityId, b.edge.entityId] };
      }
    }
  }
}

function inside(p: Point2, loop: readonly Point2[]) {
  let result = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [y, z] = loop[i], [u, v] = loop[j];
    if ((z > p[1]) !== (v > p[1]) && p[0] < y + (u - y) * (p[1] - z) / (v - z)) result = !result;
  }
  return result;
}

function classify(graph: Graph, tolerance: number, budget: Budget) {
  const { points, edges, adjacency } = graph;
  const visited = new Set<number>();
  const cycles: { loop: Point2[]; entityIds: Set<string>; area2: number; box: Bounds; parent: number; depth: number }[] = [];
  for (let seed = 0; seed < points.length; seed++) {
    if (visited.has(seed) || !adjacency[seed].length) continue;
    const loop: Point2[] = [];
    const entityIds = new Set<string>();
    let vertex = seed, previous = -1, area2 = 0, perimeter = 0;
    const low = [...points[seed]] as [number, number], high = [...low] as [number, number];
    do {
      visited.add(vertex);
      const current = points[vertex];
      loop.push(current);
      for (const i of [0, 1] as const) {
        low[i] = Math.min(low[i], current[i]);
        high[i] = Math.max(high[i], current[i]);
      }
      const next = adjacency[vertex].find((index) => index !== previous)!;
      const edge = edges[next];
      const nextVertex = edge.a === vertex ? edge.b : edge.a;
      area2 += cross(points[seed], current, points[nextVertex]);
      perimeter += distance(current, points[nextVertex]);
      entityIds.add(edge.entityId);
      previous = next;
      vertex = nextVertex;
    } while (vertex !== seed);
    if (loop.length < 3 || Math.abs(area2) <= tolerance * perimeter) return { cycles, degenerate: { code: "degenerate-contour", points: loop } as TopologyDiagnostic };
    cycles.push({ loop, entityIds, area2, box: { lo: low, hi: high }, parent: -1, depth: 0 });
  }
  cycles.sort((a, b) => Math.abs(b.area2) - Math.abs(a.area2) || compare(a.loop[0], b.loop[0]));
  for (let i = 1; i < cycles.length; i++) {
    const child = cycles[i];
    for (let j = i - 1; j >= 0; j--) {
      spend(budget);
      const parent = cycles[j];
      if (child.box.lo[0] < parent.box.lo[0] || child.box.lo[1] < parent.box.lo[1]
        || child.box.hi[0] > parent.box.hi[0] || child.box.hi[1] > parent.box.hi[1]) continue;
      spend(budget, parent.loop.length);
      if (inside(child.loop[0], parent.loop)) { child.parent = j; child.depth = parent.depth + 1; break; }
    }
  }
  for (const cycle of cycles) {
    if ((cycle.area2 > 0) !== (cycle.depth % 2 === 0)) {
      // Reverse winding with a stable starting vertex.
      cycle.loop = [cycle.loop[0], ...cycle.loop.slice(1).reverse()];
    }
  }
  return { cycles };
}

export function reconstructDxfTopology(
  segments: readonly DxfSegment[], toleranceM: number, gapToleranceM: number, applyRepairs = false, initialBudget = dxfLimits.comparisons,
): DxfTopology {
  const budget = { comparisons: dxfLimits.comparisons - initialBudget };
  const empty = { loops: [], regions: [], diagnostics: [], gaps: [], repairs: [],
    duplicateSegmentsRemoved: 0, degenerateSegmentsRemoved: 0, maxCoincidenceShiftM: 0 };
  if (segments.length > dxfLimits.segments) return { ...empty, diagnostics: [{ code: "complexity-limit-exceeded" }] };
  try {
    const clustered = cluster(segments, toleranceM, budget);
    let graph = clustered.graph;
    const info = { ...empty, duplicateSegmentsRemoved: graph.duplicateSegmentsRemoved,
      degenerateSegmentsRemoved: graph.degenerateSegmentsRemoved, maxCoincidenceShiftM: clustered.maxShift };
    if (clustered.ambiguous) return { ...info, diagnostics: [{ code: "ambiguous-endpoint", points: [clustered.ambiguous.lo, clustered.ambiguous.hi] }] };
    if (!graph.edges.length) return { ...info, diagnostics: [{ code: "degenerate-contour" }] };
    const branching = graph.adjacency.flatMap((arcs, i) => arcs.length > 2 ? [graph.points[i]] : []);
    if (branching.length) return { ...info, diagnostics: [{ code: "branching-vertex", points: branching }] };
    const beforeContact = firstIntersection(graph, toleranceM, budget);
    if (beforeContact) return { ...info, diagnostics: [beforeContact] };

    const { pairs, ambiguous, endpoints } = gapCandidates(graph, gapToleranceM, budget);
    const gaps = pairs.map(({ repair }) => repair);
    const repairs = applyRepairs ? gaps : [];
    if (repairs.length) {
      const points = [...graph.points];
      const remapped = new Map<number, number>();
      for (const { a, b, repair } of pairs) { points[a] = repair.midpoint; remapped.set(b, a); }
      graph = makeGraph(points, graph.edges.map(({ a, b, entityId }) =>
        ({ a: remapped.get(a) ?? a, b: remapped.get(b) ?? b, entityId })), toleranceM);
      if (graph.duplicateSegmentsRemoved || graph.degenerateSegmentsRemoved) {
        return { ...info, gaps, repairs: [], diagnostics: [{ code: "ambiguous-endpoint", points: repairs.map(({ midpoint }) => midpoint) }] };
      }
      const contact = firstIntersection(graph, toleranceM, budget);
      if (contact) return { ...info, gaps, diagnostics: [contact] };
    }
    if (ambiguous.length) return { ...info, gaps, repairs, diagnostics: [{ code: "ambiguous-endpoint", points: ambiguous.map((i) => graph.points[i]) }] };
    const open = repairs.length ? graph.adjacency.flatMap((edges, i) => edges.length === 1 ? [i] : []) : endpoints;
    if (open.length) return { ...info, gaps, repairs, diagnostics: [{ code: "open-contour", points: open.map((i) => graph.points[i]) }] };
    const { cycles, degenerate } = classify(graph, toleranceM, budget);
    if (degenerate) return { ...info, gaps, repairs, diagnostics: [degenerate] };
    const loops = cycles.map(({ loop }) => loop);
    if (loops.reduce((total, loop) => total + loop.length, 0) > dxfLimits.vertices) {
      return { ...info, gaps, repairs, diagnostics: [{ code: "vertex-limit-exceeded" }] };
    }
    const regionMap = new Map<number, { outer: Point2[]; holes: Point2[][]; entityIds: Set<string> }>();
    const diagnostics: TopologyDiagnostic[] = [];
    for (const [i, cycle] of cycles.entries()) {
      if (cycle.depth % 2 === 0) regionMap.set(i, { outer: cycle.loop, holes: [], entityIds: new Set(cycle.entityIds) });
      else {
        const region = regionMap.get(cycle.parent)!;
        region.holes.push(cycle.loop);
        for (const id of cycle.entityIds) region.entityIds.add(id);
      }
    }
    const regions = [...regionMap.values()].map((region) => ({ ...region, entityIds: [...region.entityIds].sort() }));
    if (regions.length > 1) diagnostics.push({ code: "disconnected-regions" });
    if (cycles.some(({ depth }) => depth > 1)) diagnostics.push({ code: "nested-island" });
    return { ...info, gaps, repairs, loops, diagnostics, regions };
  } catch (error) {
    if (error instanceof TopologyLimit) return { ...empty, diagnostics: [{ code: "complexity-limit-exceeded" }] };
    throw error;
  }
}
