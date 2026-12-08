import { add, cross, distance, dot, magnitude, scale, subtract, vectorAxes } from "../geometry.ts";
import type { DxfCurveTrace, DxfUnit, Point2, Vector } from "../model.ts";
import { dxfLimits, dxfMetersPerUnit, type DxfEntity } from "./dxf-parser.ts";

export interface DxfSegment {
  readonly a: Point2;
  readonly b: Point2;
  readonly entityId: string;
}
export interface DxfPlane {
  readonly originWcsM: Vector;
  readonly yAxisWcs: Vector;
  readonly zAxisWcs: Vector;
  readonly originalOrigin: Point2;
  readonly planarDeviationM: number;
  readonly planarityToleranceM: number;
  readonly coincidenceToleranceM: number;
  readonly sizeM: number;
}
type Line3 = { a: Vector; b: Vector; entityId: string };
type Arc3 = { kind: DxfCurveTrace["kind"]; centerM: Vector; radiusM: number; normal: Vector; startDirection: Vector;
  sweepRad: number; a: Vector; b: Vector; entityId: string };

export type GeometryIssue = "empty-selection" | "invalid-coordinates" | "non-coplanar" | "segment-limit-exceeded";
type GeometryResult = { segments: readonly DxfSegment[]; plane?: DxfPlane; curves: readonly DxfCurveTrace[];
  issue?: GeometryIssue; entityId?: string; witnesses?: readonly Point2[] };

const compare3 = (a: Vector, b: Vector) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const unit = (v: Vector): Vector => scale(v, 1 / magnitude(v));

export function arbitraryAxes(normal: Vector) {
  const n = unit(normal);
  const reference = Math.abs(n[0]) < 1 / 64 && Math.abs(n[1]) < 1 / 64 ? vectorAxes[1] : vectorAxes[2];
  const a = unit(cross(reference, n));
  return { a, b: cross(n, a), n };
}

function canonicalNormal(v: Vector) {
  const n = unit(v);
  const dominant = Math.abs(n[2]) >= Math.max(Math.abs(n[0]), Math.abs(n[1])) ? 2
    : Math.abs(n[0]) >= Math.abs(n[1]) ? 0 : 1;
  // Standard Z-up CAD elevations: XY views from +Z, YZ (Right) from +X, XZ (Front) from -Y so +X maps right and +Z maps up.
  const flip = dominant === 1 ? n[1] > 0 : n[dominant] < 0;
  return flip ? scale(n, -1) : n;
}

function planeNormal(points: readonly Vector[], origin: Vector, toleranceM: number) {
  let baseline = points[0];
  for (const point of points) if (distance(point, origin) > distance(baseline, origin)) baseline = point;
  const ab = subtract(baseline, origin);
  let perpendicular: Vector = [0, 0, 0];
  for (const point of points) {
    const candidate = cross(ab, subtract(point, origin));
    if (magnitude(candidate) > magnitude(perpendicular)) perpendicular = candidate;
  }
  return magnitude(perpendicular) > magnitude(ab) * toleranceM ? canonicalNormal(perpendicular) : vectorAxes[2];
}

function directionAt(a: Vector, b: Vector, angle: number) {
  return add(scale(a, Math.cos(angle)), scale(b, Math.sin(angle)));
}

function normalizedPrimitives(entities: readonly DxfEntity[], factor: number) {
  const lines: Line3[] = [];
  const arcs: Arc3[] = [];
  const normals: { entityId: string; normal: Vector }[] = [];
  for (const { id, shape } of entities) {
    if (!shape) continue;
    if (shape.kind === "line") {
      lines.push({ a: scale(shape.a, factor), b: scale(shape.b, factor), entityId: id });
      continue;
    }
    const axes = arbitraryAxes(shape.normal);
    normals.push({ entityId: id, normal: axes.n });
    const wcs = ([x, y, z]: Vector): Vector => scale(add(add(scale(axes.a, x), scale(axes.b, y)), scale(axes.n, z)), factor);
    if (shape.kind !== "polyline") {
      const centerM = wcs(shape.center), radiusM = shape.radius * factor;
      const startDirection = directionAt(axes.a, axes.b, shape.startRad);
      const a = add(centerM, scale(startDirection, radiusM));
      const fullTurn = shape.kind === "circle" || Math.abs(Math.abs(shape.sweepRad) - 2 * Math.PI) < 1e-12;
      const b = fullTurn ? a
        : add(centerM, scale(directionAt(axes.a, axes.b, shape.startRad + shape.sweepRad), radiusM));
      arcs.push({ a, b, centerM, startDirection, radiusM, kind: shape.kind === "circle" ? "CIRCLE" : "ARC",
        sweepRad: shape.sweepRad, normal: axes.n, entityId: id });
      continue;
    }
    const vertices = shape.vertices.map(({ point: [x, y], z }) => wcs([x, y, z ?? shape.elevation]));
    const count = shape.closed ? vertices.length : vertices.length - 1;
    for (let i = 0; i < count; i++) {
      const a = vertices[i], b = vertices[(i + 1) % vertices.length];
      const bulge = shape.vertices[i].bulge;
      if (!bulge) { lines.push({ a, b, entityId: id }); continue; }
      const chord = subtract(b, a);
      const length = magnitude(chord);
      // Duplicate consecutive vertex (e.g., closed polyline repeating v0) with trailing bulge, or numerically straight chord.
      if (length === 0 || Math.abs(bulge) < 1e-7 || length * Math.abs(bulge) * .5 <= 1e-12) {
        lines.push({ a, b, entityId: id });
        continue;
      }
      const midpoint = add(a, scale(chord, .5));
      const radiusM = length * (Math.abs(bulge) + 1 / Math.abs(bulge)) / 4;
      const centerM = add(midpoint, scale(cross(axes.n, chord), (1 / bulge - bulge) / 4));
      arcs.push({ a, b, centerM, radiusM, startDirection: unit(subtract(a, centerM)),
        normal: axes.n, kind: "bulge", sweepRad: 4 * Math.atan(bulge), entityId: id });
    }
  }
  return { lines, arcs, normals };
}

export function projectDxfEntities(entities: readonly DxfEntity[], confirmedUnit: DxfUnit, chordToleranceM?: number): GeometryResult {
  const { lines, arcs, normals } = normalizedPrimitives(entities, dxfMetersPerUnit[confirmedUnit]);
  const empty = { segments: [], curves: [] };
  // Derive origin, scale and tolerances strictly from on-contour points, never off-contour arc centers or unbounded radii.
  const arcSamples = ({ a, b, centerM, radiusM, normal, startDirection, sweepRad }: Arc3): Vector[] => {
    const tangent = cross(normal, startDirection);
    return [a, b, ...[0.25, 0.5, 0.75].map((fraction) =>
      add(centerM, scale(directionAt(startDirection, tangent, sweepRad * fraction), radiusM)))];
  };
  const points = [...lines.flatMap(({ a, b }) => [a, b]), ...arcs.flatMap(arcSamples)];
  if (!points.length) return { ...empty, issue: "empty-selection" };
  if (points.some((p) => p.some((c) => !Number.isFinite(c) || Math.abs(c) > dxfLimits.magnitude))
    || arcs.some(({ radiusM, centerM }) => !Number.isFinite(radiusM) || radiusM <= 0 || radiusM > dxfLimits.magnitude
      || centerM.some((c) => !Number.isFinite(c)))) {
    return { ...empty, issue: "invalid-coordinates" };
  }
  let origin = points[0];
  let worldMagnitude = 0;
  for (const point of points) {
    if (compare3(point, origin) < 0) origin = point;
    worldMagnitude = Math.max(worldMagnitude, ...point.map(Math.abs));
  }
  let sizeM = 0;
  for (const point of points) sizeM = Math.max(sizeM, distance(point, origin));
  const numericPrecision = Math.max(1e-12, 8 * Number.EPSILON * worldMagnitude);
  const coincidenceToleranceM = Math.max(sizeM * 1e-10, numericPrecision);
  const planarityToleranceM = Math.max(sizeM * 1e-8, 1e-9, numericPrecision);
  // Prefer geometric OCS evidence, with deterministic sign and order even if DXF entities were reordered.
  const candidates = normals.map(({ normal }) => canonicalNormal(normal)).sort(compare3);
  const normal = candidates[0] ?? planeNormal(points, origin, coincidenceToleranceM);
  const axes = arbitraryAxes(normal);
  const project = (point: Vector): Point2 => {
    const delta = subtract(point, origin);
    return [dot(delta, axes.a), dot(delta, axes.b)];
  };
  const segments: DxfSegment[] = [];
  const curves: DxfCurveTrace[] = [];
  let deviationM = 0;
  let outOfPlane: Vector | undefined;
  let outOfPlaneId: string | undefined;
  function track(point: Vector, entityId: string, offset = 0) {
    const deviation = Math.abs(dot(subtract(point, origin), normal)) + offset;
    if (deviation > deviationM) { deviationM = deviation; outOfPlane = point; outOfPlaneId = entityId; }
  }
  for (const { a, b, entityId } of lines) {
    track(a, entityId);
    track(b, entityId);
    segments.push({ a: project(a), b: project(b), entityId });
  }
  for (const arc of arcs) {
    const { a, b, kind, radiusM, centerM, startDirection, sweepRad, entityId } = arc;
    // Analytic bound for the underlying circle keeps tilted arcs from evading the planarity check.
    track(centerM, entityId, radiusM * magnitude(cross(arc.normal, normal)));
    const baseTarget = chordToleranceM ?? Math.max(sizeM * 5e-5, 1e-5);
    const target = Math.min(baseTarget, radiusM * (chordToleranceM !== undefined ? 5e-2 : 7e-4));
    const maxAngle = 4 * Math.asin(Math.sqrt(target / (2 * radiusM)));
    const fullTurn = kind === "CIRCLE" || Math.abs(Math.abs(sweepRad) - 2 * Math.PI) < 1e-12;
    const need = Math.max(fullTurn ? 4 : 1, Math.ceil(Math.abs(sweepRad) / maxAngle));
    const count = fullTurn ? Math.ceil(need / 4) * 4 : need;
    if (segments.length + count > dxfLimits.segments || !Number.isFinite(count)) {
      return { segments, curves, issue: "segment-limit-exceeded", entityId };
    }
    const tangent = cross(arc.normal, startDirection);
    let previous = project(a);
    track(a, entityId);
    track(b, entityId);
    for (let step = 1; step <= count; step++) {
      const worldPoint = step === count ? b
        : add(centerM, scale(directionAt(startDirection, tangent, sweepRad * step / count), radiusM));
      if (step < count) track(worldPoint, entityId);
      const next = project(worldPoint);
      segments.push({ a: previous, b: next, entityId });
      previous = next;
    }
    const chordDeviationM = 2 * radiusM * Math.sin(sweepRad / count / 4) ** 2;
    curves.push({ centerM, radiusM, normal: arc.normal, startDirection, sweepRad, entityId, kind, chordDeviationM });
  }
  const plane: DxfPlane = { originWcsM: origin, yAxisWcs: axes.a, zAxisWcs: axes.b, originalOrigin: project([0, 0, 0]),
    planarDeviationM: deviationM, planarityToleranceM, coincidenceToleranceM, sizeM };
  if (segments.length > dxfLimits.segments) return { segments: [], curves, plane, issue: "segment-limit-exceeded" };
  if (deviationM > planarityToleranceM) {
    return { segments, curves, plane, issue: "non-coplanar", entityId: outOfPlaneId,
      witnesses: outOfPlane ? [project(outOfPlane)] : [] };
  }
  return { segments, plane, curves };
}
