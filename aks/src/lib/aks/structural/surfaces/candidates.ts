import { add, cross, distance, dot, lerp, magnitude, normalized, scale, subtract } from "../geometry.ts";
import type { PlanarStructuralSurface, Point2, StructuralModel, SurfaceConnection, SurfaceDomain, Vector } from "../model.ts";
import { checkSurfaceDomain, surfaceModelIndex } from "./engine.ts";
import { evaluateSurfaceGeometry, locateSurfacePoint, surfaceLoopSegments,
  surfaceSegmentsIntersect, surfaceToLocal, surfaceToWorld, throughOpenings } from "./geometry.ts";

interface Bounds {
  readonly min: Vector;
  readonly max: Vector;
}
interface Entry extends Bounds {
  readonly target: SurfaceConnection["target"];
}
interface Branch extends Bounds {
  readonly entries?: readonly Entry[];
  readonly children?: readonly Branch[];
}
export interface SurfaceCandidate {
  readonly target: SurfaceConnection["target"];
  readonly classification: "connected" | "potential" | "ambiguous" | "unsupported" | "intentional-separation";
  readonly domain?: SurfaceDomain;
  readonly targetDomain?: SurfaceDomain;
  readonly memberInterval?: readonly [number, number];
}

const point = ([x, y]: Vector): Point2 => [x, y];
const boundsOf = (points: readonly Vector[]): Bounds => {
  const min: [number, number, number] = [...points[0]];
  const max: [number, number, number] = [...points[0]];
  for (const p of points) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]);
  }
  return { min, max };
};

function buildIndex(entries: Entry[]): Branch {
  const bounds = boundsOf(entries.flatMap(({ min, max }) => [min, max]));
  if (entries.length <= 8) return { ...bounds, entries };
  const spans = subtract(bounds.max, bounds.min);
  const axis = spans.indexOf(Math.max(...spans));
  const sorted = [...entries].sort((a, b) => (a.min[axis] + a.max[axis]) - (b.min[axis] + b.max[axis]));
  const middle = Math.floor(entries.length / 2);
  return { ...bounds, children: [buildIndex(sorted.slice(0, middle)), buildIndex(sorted.slice(middle))] };
}

function overlaps(a: Bounds, b: Bounds, tolerance: number) {
  return a.min.every((value, i) => value <= b.max[i] + tolerance && b.min[i] <= a.max[i] + tolerance);
}

function queryIndex(branch: Branch, bounds: Bounds, tolerance: number, found: Entry[]) {
  if (!overlaps(branch, bounds, tolerance)) return;
  if (branch.entries) found.push(...branch.entries.filter((entry) => overlaps(entry, bounds, tolerance)));
  for (const child of branch.children ?? []) queryIndex(child, bounds, tolerance, found);
}

function intervals(surface: PlanarStructuralSurface, start: Vector, direction: Vector, tolerance: number) {
  const p = surfaceToLocal(surface.frame, start);
  const u = dot(direction, surface.frame.x), v = dot(direction, surface.frame.y);
  const cuts: number[] = [];
  for (const loop of [surface.outer, ...throughOpenings(surface).map(({ loop }) => loop)]) {
    for (const [a, b] of surfaceLoopSegments(loop)) {
      const ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1];
      const d1 = u * ay - v * ax, d2 = u * by - v * bx;
      if (Math.abs(d1) <= tolerance) cuts.push(u * ax + v * ay);
      if (Math.abs(d2) <= tolerance) cuts.push(u * bx + v * by);
      if (d1 * d2 < 0) {
        const t = d1 / (d1 - d2);
        cuts.push(u * (ax + t * (bx - ax)) + v * (ay + t * (by - ay)));
      }
    }
  }
  cuts.sort((a, b) => a - b);
  return cuts.slice(1).flatMap((end, i) => {
    const first = cuts[i], mid = (first + end) / 2;
    return end - first > tolerance && !checkSurfaceDomain(surface, { kind: "point", point: [p[0] + mid * u, p[1] + mid * v] }, tolerance)
      ? [[first, end] as const] : [];
  });
}

function lineDomains(surface: PlanarStructuralSurface, other: PlanarStructuralSurface, start: Vector, end: Vector) {
  const domain = (item: PlanarStructuralSurface): SurfaceDomain => ({
    kind: "line", start: point(surfaceToLocal(item.frame, start)), end: point(surfaceToLocal(item.frame, end)),
  });
  return { domain: domain(surface), targetDomain: domain(other) };
}

function surfacePair(surface: PlanarStructuralSurface, other: PlanarStructuralSurface, tolerance: number): SurfaceCandidate[] {
  const target = { kind: "surface", id: other.id } as const;
  const direction = cross(surface.frame.z, other.frame.z);
  const length = magnitude(direction);
  const separation = dot(subtract(other.frame.origin, surface.frame.origin), other.frame.z);
  if (length > 1e-8) {
    const rhs = dot(subtract(other.frame.origin, surface.frame.origin), other.frame.z);
    const lineOrigin = add(surface.frame.origin, scale(cross(direction, surface.frame.z), rhs / (length * length)));
    const axis = scale(direction, 1 / length);
    const a = intervals(surface, lineOrigin, axis, tolerance), b = intervals(other, lineOrigin, axis, tolerance);
    return a.flatMap(([from, to]) => b.flatMap(([secondFrom, secondTo]) => {
      const first = Math.max(from, secondFrom), end = Math.min(to, secondTo);
      if (end - first <= tolerance) return [];
      const domains = lineDomains(surface, other, add(lineOrigin, scale(axis, first)), add(lineOrigin, scale(axis, end)));
      const valid = !checkSurfaceDomain(surface, domains.domain, tolerance) && !checkSurfaceDomain(other, domains.targetDomain, tolerance);
      return [{ target, classification: valid ? "potential" : "ambiguous", ...(valid && domains) }];
    }));
  }
  if (Math.abs(separation) > tolerance) return [];
  const mapped = other.outer.map((p) => point(surfaceToLocal(surface.frame, surfaceToWorld(other.frame, p))));
  const overlap = mapped.some((p) => locateSurfacePoint(p, surface.outer, tolerance) === "inside"
    && throughOpenings(surface).every(({ loop }) => locateSurfacePoint(p, loop, tolerance) === "outside"))
    || surface.outer.some((p) => locateSurfacePoint(p, mapped, tolerance) === "inside");
  if (overlap || mapped.every((p) => locateSurfacePoint(p, surface.outer, tolerance) === "boundary")
    && surface.outer.every((p) => locateSurfacePoint(p, mapped, tolerance) === "boundary")) return [{ target, classification: "ambiguous" }];
  const result: SurfaceCandidate[] = [];
  for (const [a, b] of surfaceLoopSegments(surface.outer)) for (const [c, d] of surfaceLoopSegments(mapped)) {
    if (!surfaceSegmentsIntersect(a, b, c, d, tolerance)) continue;
    const start = surfaceToWorld(surface.frame, a), end = surfaceToWorld(surface.frame, b);
    const axis = normalized(subtract(end, start));
    if (!axis) continue;
    const p = subtract(surfaceToWorld(surface.frame, c), start), q = subtract(surfaceToWorld(surface.frame, d), start);
    if (magnitude(cross(p, axis)) > tolerance || magnitude(cross(q, axis)) > tolerance) continue;
    const values = [dot(p, axis), dot(q, axis)].sort((a, b) => a - b);
    const from = Math.max(0, values[0]), to = Math.min(distance(start, end), values[1]);
    if (to - from <= tolerance) continue;
    const domains = lineDomains(surface, other, add(start, scale(axis, from)), add(start, scale(axis, to)));
    result.push({ target, classification: "potential", ...domains });
  }
  return result;
}

export function indexSurfaceCandidates(model: StructuralModel, tolerance: number) {
  const index = surfaceModelIndex(model);
  const entries: Entry[] = [];
  for (const node of model.nodes) if (node.position.every(Number.isFinite))
    entries.push({ min: node.position, max: node.position, target: { kind: "node", id: node.id } });
  for (const member of model.members) {
    const a = index.nodes.get(member.startNodeId)?.position, b = index.nodes.get(member.endNodeId)?.position;
    if (a?.every(Number.isFinite) && b?.every(Number.isFinite))
      entries.push({ ...boundsOf([a, b]), target: { kind: "member", id: member.id } });
  }
  for (const item of model.surfaces) {
    if (item.type !== "planar") continue;
    const props = evaluateSurfaceGeometry(item, tolerance).properties;
    if (props) entries.push({ min: props.min, max: props.max, target: { kind: "surface", id: item.id } });
  }
  const tree = entries.length ? buildIndex(entries) : undefined;
  return (surface: PlanarStructuralSurface): readonly SurfaceCandidate[] => {
    const properties = evaluateSurfaceGeometry(surface, tolerance).properties;
    if (!properties || !tree) return [];
    const nearby: Entry[] = [];
    queryIndex(tree, properties, tolerance, nearby);
    const confirmed = new Set(surface.connections.filter((item) => item.confirmation === "confirmed").map(({ target }) => target.id));
    const contact = new Set(surface.connections.filter(({ continuity }) => continuity === "contact").map(({ target }) => target.id));
    return nearby.sort((a, b) => a.target.id.localeCompare(b.target.id)).flatMap<SurfaceCandidate>(({ target }) => {
      if (target.id === surface.id) return [];
      if (confirmed.has(target.id)) return [{ target, classification: "connected" }];
      if (contact.has(target.id)) return [{ target, classification: "intentional-separation" }];
      if (target.kind === "surface") {
        const other = index.surfaces.get(target.id);
        return other?.type === "planar" ? surfacePair(surface, other, tolerance) : [];
      }
      if (target.kind === "node") {
        const local = surfaceToLocal(surface.frame, index.nodes.get(target.id)!.position);
        const domain = { kind: "point", point: point(local) } as const;
        return Math.abs(local[2]) <= tolerance && !checkSurfaceDomain(surface, domain, tolerance)
          ? [{ target, classification: "potential", domain }] : [];
      }
      const member = index.members.get(target.id)!;
      const a = index.nodes.get(member.startNodeId)!.position, b = index.nodes.get(member.endNodeId)!.position;
      const start = surfaceToLocal(surface.frame, a), end = surfaceToLocal(surface.frame, b);
      if (Math.abs(start[2]) > tolerance || Math.abs(end[2]) > tolerance) {
        const t = start[2] / (start[2] - end[2]);
        const domain = { kind: "point", point: point(lerp(start, end, t)) } as const;
        return t > 0 && t < 1 && !checkSurfaceDomain(surface, domain, tolerance) ? [{ target, classification: "unsupported", domain }] : [];
      }
      const axis = normalized(subtract(b, a)), length = distance(a, b);
      if (!axis || length <= tolerance) return [];
      return intervals(surface, a, axis, tolerance).flatMap(([first, last]) => {
        const from = Math.max(first, 0), to = Math.min(last, length);
        if (to - from <= tolerance) return [];
        const domain = { kind: "line", start: point(surfaceToLocal(surface.frame, add(a, scale(axis, from)))),
          end: point(surfaceToLocal(surface.frame, add(a, scale(axis, to)))) } as const;
        return [{ target, classification: checkSurfaceDomain(surface, domain, tolerance) ? "ambiguous" : "potential",
          domain, memberInterval: [from / length, to / length] }];
      });
    });
  };
}
