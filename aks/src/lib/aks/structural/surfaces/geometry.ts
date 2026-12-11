import { add, cross, dot, finiteVector, magnitude, normalized, scale, subtract, transformPoint } from "../geometry.ts";
import type { Frame, PlanarStructuralSurface, Point2, SurfaceDomain, SurfaceSection, Vector } from "../model.ts";

export type SurfaceGeometryIssue = "coordinates" | "frame" | "degenerate" | "self-intersection" | "orientation"
  | "opening-invalid" | "opening-outside" | "opening-overlap" | "net-area";
export const surfaceFrameTolerance = 1e-8;

export function makeSurfaceFrame(origin: Vector, direction: Vector, normal: Vector): Frame | undefined {
  if (![origin, direction, normal].every(finiteVector)) return;
  const z = normalized(normal);
  const x = z && normalized(subtract(direction, scale(z, dot(direction, z))));
  if (x && z) return { origin, x, y: cross(z, x), z, basis: "derived" };
}

export function validSurfaceFrame({ origin, x, y, z }: Frame): boolean {
  return [origin, x, y, z].every(finiteVector)
    && [x, y, z].every((axis) => Math.abs(magnitude(axis) - 1) <= surfaceFrameTolerance)
    && Math.abs(dot(x, y)) <= surfaceFrameTolerance
    && magnitude(subtract(cross(x, y), z)) <= surfaceFrameTolerance;
}

export function surfaceToWorld(frame: Frame, point: Point2, heightM = 0): Vector {
  return transformPoint(frame, [point[0], point[1], heightM]);
}

export function surfaceToLocal(frame: Frame, point: Vector): Vector {
  const relative = subtract(point, frame.origin);
  return [dot(relative, frame.x), dot(relative, frame.y), dot(relative, frame.z)];
}

export function projectSurfaceLoops(outer: readonly Vector[], holes: readonly (readonly Vector[])[], toleranceM: number,
  preferredFrame?: Frame) {
  const [origin] = outer;
  if (!origin || outer.length < 3 || ![outer, ...holes].every((loop) => loop.every(finiteVector))) return;
  const x = outer.slice(1).map((p) => subtract(p, origin)).find((v) => magnitude(v) > toleranceM);
  const normal = x && outer.slice(1).map((p) => cross(x, subtract(p, origin)))
    .find((v) => magnitude(v) > toleranceM * magnitude(x));
  let frame = x && normal ? makeSurfaceFrame(origin, x, normal) : undefined;
  if (!frame) return;
  if (preferredFrame && validSurfaceFrame(preferredFrame) && Math.abs(dot(frame.z, preferredFrame.z)) >= 1 - surfaceFrameTolerance) {
    frame = makeSurfaceFrame(origin, preferredFrame.x, preferredFrame.z) ?? frame;
  }
  const projected = [outer, ...holes].map((loop) => loop.map((p) => surfaceToLocal(frame, p)));
  if (projected.some((loop) => loop.some((p) => Math.abs(p[2]) > toleranceM))) return;
  const [boundary, ...openings] = projected.map((loop, index) =>
    orientSurfaceLoop(loop.map(([u, v]): Point2 => [u, v]), index === 0));
  return { frame, outer: boundary, holes: openings };
}

function distance2(a: Point2, b: Point2) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function signedDistance(a: Point2, b: Point2, p: Point2) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  return length === 0 ? 0 : (dx / length) * (p[1] - a[1]) - (dy / length) * (p[0] - a[0]);
}

export function onSurfaceSegment(p: Point2, a: Point2, b: Point2, toleranceM: number) {
  return p[0] >= Math.min(a[0], b[0]) - toleranceM && p[0] <= Math.max(a[0], b[0]) + toleranceM
    && p[1] >= Math.min(a[1], b[1]) - toleranceM && p[1] <= Math.max(a[1], b[1]) + toleranceM
    && Math.abs(signedDistance(a, b, p)) <= toleranceM;
}

export function surfaceSegmentsIntersect(a: Point2, b: Point2, c: Point2, d: Point2, toleranceM: number) {
  if (onSurfaceSegment(c, a, b, toleranceM) || onSurfaceSegment(d, a, b, toleranceM)
    || onSurfaceSegment(a, c, d, toleranceM) || onSurfaceSegment(b, c, d, toleranceM)) return true;
  const sign = (v: number) => v > toleranceM ? 1 : v < -toleranceM ? -1 : 0;
  return sign(signedDistance(a, b, c)) * sign(signedDistance(a, b, d)) === -1
    && sign(signedDistance(c, d, a)) * sign(signedDistance(c, d, b)) === -1;
}

export function surfaceLoopSegments(loop: readonly Point2[]) {
  return loop.map((point, index) => [point, loop[(index + 1) % loop.length]] as const);
}

export function surfaceLoopProperties(loop: readonly Point2[]) {
  const origin = loop[0] ?? [0, 0];
  let twiceArea = 0;
  let momentX = 0;
  let momentY = 0;
  let perimeter = 0;
  for (const [a, b] of surfaceLoopSegments(loop)) {
    const ax = a[0] - origin[0];
    const ay = a[1] - origin[1];
    const bx = b[0] - origin[0];
    const by = b[1] - origin[1];
    const determinant = ax * by - ay * bx;
    twiceArea += determinant;
    momentX += (ax + bx) * determinant;
    momentY += (ay + by) * determinant;
    perimeter += distance2(a, b);
  }
  const centroid: Point2 = twiceArea === 0 ? origin
    : [origin[0] + momentX / (3 * twiceArea), origin[1] + momentY / (3 * twiceArea)];
  return { signedArea: twiceArea / 2, perimeter, centroid };
}

export function orientSurfaceLoop(loop: readonly Point2[], counterclockwise: boolean) {
  return (surfaceLoopProperties(loop).signedArea > 0) === counterclockwise
    ? loop : [loop[0], ...loop.slice(1).reverse()].filter((point) => point !== undefined);
}

export function locateSurfacePoint(p: Point2, loop: readonly Point2[], toleranceM: number) {
  let inside = false;
  for (const [a, b] of surfaceLoopSegments(loop)) {
    if (onSurfaceSegment(p, a, b, toleranceM)) return "boundary";
    if ((a[1] > p[1]) !== (b[1] > p[1]) &&
      (b[0] - a[0]) * ((p[1] - a[1]) / (b[1] - a[1])) + a[0] > p[0]) inside = !inside;
  }
  return inside ? "inside" : "outside";
}

function checkLoop(loop: readonly Point2[], outer: boolean, toleranceM: number): SurfaceGeometryIssue[] {
  if (loop.some((p) => !p.every(Number.isFinite))) return ["coordinates"];
  if (loop.length < 3) return ["degenerate"];
  const issues = new Set<SurfaceGeometryIssue>();
  const segments = surfaceLoopSegments(loop);
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = segments[i];
    for (let j = i + 1; j < loop.length; j++) {
      const [c, d] = segments[j];
      if (distance2(a, c) <= toleranceM) issues.add("degenerate");
      if (j === i + 1 || (i === 0 && j === loop.length - 1)) {
        const [first, middle, last] = j === i + 1 ? [a, b, d] : [c, d, b];
        if (onSurfaceSegment(last, first, middle, toleranceM) || onSurfaceSegment(first, middle, last, toleranceM))
          issues.add("degenerate");
      } else if (surfaceSegmentsIntersect(a, b, c, d, toleranceM)) issues.add("self-intersection");
    }
  }
  const { signedArea, perimeter, centroid } = surfaceLoopProperties(loop);
  if (![signedArea, perimeter, ...centroid].every(Number.isFinite) || Math.abs(signedArea) <= toleranceM * perimeter / 2)
    issues.add("degenerate");
  else if ((signedArea > 0) !== outer) issues.add("orientation");
  return [...issues];
}

function loopsIntersect(a: readonly Point2[], b: readonly Point2[], toleranceM: number) {
  const second = surfaceLoopSegments(b);
  return surfaceLoopSegments(a).some(([p, q]) => second.some(([r, s]) => surfaceSegmentsIntersect(p, q, r, s, toleranceM)));
}

export const throughOpenings = (surface: PlanarStructuralSurface) =>
  surface.openings.filter((opening) => opening.kind === "through" && opening.confirmation === "confirmed");

export interface SurfaceGeometryEvaluation {
  readonly issues: readonly SurfaceGeometryIssue[];
  readonly properties?: {
    readonly grossAreaM2: number;
    readonly netAreaM2: number;
    readonly exteriorPerimeterM: number;
    readonly interiorPerimetersM: readonly number[];
    readonly centroidLocal: Point2;
    readonly centroid: Vector;
    readonly min: Vector;
    readonly max: Vector;
    readonly dimensionsM: Point2;
    readonly normal: Vector;
    readonly azimuthRad: number;
    readonly inclinationRad: number;
  };
}

const evaluations = new WeakMap<PlanarStructuralSurface, { toleranceM: number; result: SurfaceGeometryEvaluation }>();

export function evaluateSurfaceGeometry(surface: PlanarStructuralSurface, toleranceM: number): SurfaceGeometryEvaluation {
  const cached = evaluations.get(surface);
  if (cached?.toleranceM === toleranceM) return cached.result;
  const result = evaluateGeometry(surface, toleranceM);
  evaluations.set(surface, { toleranceM, result });
  return result;
}

function evaluateGeometry(surface: PlanarStructuralSurface, toleranceM: number): SurfaceGeometryEvaluation {
  const issues = new Set(checkLoop(surface.outer, true, toleranceM));
  if (!validSurfaceFrame(surface.frame)) issues.add("frame");
  const holes = throughOpenings(surface).map(({ loop }) => loop);
  for (const loop of holes) {
    if (checkLoop(loop, false, toleranceM).length) issues.add("opening-invalid");
    else if (locateSurfacePoint(loop[0], surface.outer, toleranceM) !== "inside"
      || loopsIntersect(loop, surface.outer, toleranceM)) issues.add("opening-outside");
  }
  for (let i = 0; i < holes.length; i++) for (let j = 0; j < i; j++) {
    const a = holes[i];
    const b = holes[j];
    if (a.length && b.length && (loopsIntersect(a, b, toleranceM)
      || locateSurfacePoint(a[0], b, toleranceM) !== "outside"
      || locateSurfacePoint(b[0], a, toleranceM) !== "outside")) issues.add("opening-overlap");
  }
  if (issues.size) return { issues: [...issues] };

  const outer = surfaceLoopProperties(surface.outer);
  const inner = holes.map(surfaceLoopProperties);
  const netAreaM2 = inner.reduce((sum, hole) => sum + hole.signedArea, outer.signedArea);
  if (netAreaM2 <= toleranceM * outer.perimeter / 2) return { issues: ["net-area"] };
  const centroidLocal = [0, 1].map((axis) => outer.centroid[axis] + inner.reduce((moment, hole) =>
    moment + (hole.centroid[axis] - outer.centroid[axis]) * hole.signedArea, 0) / netAreaM2) as unknown as Point2;
  const world = surface.outer.map((p) => surfaceToWorld(surface.frame, p));
  const min: [number, number, number] = [...world[0]];
  const max: [number, number, number] = [...world[0]];
  const localMin = [...surface.outer[0]];
  const localMax = [...surface.outer[0]];
  world.forEach((point, index) => point.forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
    if (axis < 2) {
      localMin[axis] = Math.min(localMin[axis], surface.outer[index][axis]);
      localMax[axis] = Math.max(localMax[axis], surface.outer[index][axis]);
    }
  }));
  const { x, z } = surface.frame;
  const centroid = surfaceToWorld(surface.frame, centroidLocal);
  if (!world.every(finiteVector) || !finiteVector(centroid)) return { issues: ["coordinates"] };
  return { issues: [], properties: {
    grossAreaM2: outer.signedArea, netAreaM2, exteriorPerimeterM: outer.perimeter,
    interiorPerimetersM: inner.map((hole) => hole.perimeter), centroidLocal,
    centroid, min, max, dimensionsM: [localMax[0] - localMin[0], localMax[1] - localMin[1]],
    normal: z, azimuthRad: Math.atan2(x[1], x[0]), inclinationRad: Math.acos(Math.min(1, Math.abs(z[2]))),
  } };
}

export function surfaceMidOffset(surface: PlanarStructuralSurface, section?: SurfaceSection) {
  switch (surface.reference.kind) {
    case "custom": return surface.reference.offsetM;
    case "middle": return 0;
    case "top": return section ? -section.thicknessM / 2 : undefined;
    case "bottom": return section ? section.thicknessM / 2 : undefined;
  }
}

export function surfaceDomainPoints(domain: SurfaceDomain): readonly Point2[] {
  return domain.kind === "point" ? [domain.point] : [domain.start, domain.end];
}

export function reframeSurface(surface: PlanarStructuralSurface, direction: Vector, flipNormal = false): PlanarStructuralSurface | undefined {
  const next = makeSurfaceFrame(surface.frame.origin, direction, scale(surface.frame.z, flipNormal ? -1 : 1));
  if (!next) return;
  const point = (p: Point2): Point2 => {
    const global = add(scale(surface.frame.x, p[0]), scale(surface.frame.y, p[1]));
    return [dot(global, next.x), dot(global, next.y)];
  };
  const domain = (d: SurfaceDomain): SurfaceDomain => d.kind === "point"
    ? { ...d, point: point(d.point) } : { ...d, start: point(d.start), end: point(d.end) };
  let reference = surface.reference;
  if (flipNormal) {
    if (reference.kind === "top") reference = { kind: "bottom" };
    else if (reference.kind === "bottom") reference = { kind: "top" };
    else if (reference.kind === "custom") reference = { ...reference, offsetM: -reference.offsetM };
  }
  return { ...surface, frame: next, reference, outer: orientSurfaceLoop(surface.outer.map(point), true),
    openings: surface.openings.map((opening) => ({ ...opening, loop: orientSurfaceLoop(opening.loop.map(point), false) })),
    connections: surface.connections.map((connection) => ({ ...connection, domain: domain(connection.domain) })),
    boundaries: surface.boundaries.map((boundary) => ({ ...boundary, domain: domain(boundary.domain) })),
  };
}
