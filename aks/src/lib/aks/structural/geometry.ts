import type { Frame, StructuralSection, Vector } from "./model.ts";
import { geometryToleranceM } from "./model.ts";

export const vectorAxes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;
export const zero: Vector = [0, 0, 0];
export const finiteVector = (v: Vector) => v.every(Number.isFinite);
export const add = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (v: Vector, k: number): Vector => [v[0] * k, v[1] * k, v[2] * k];
export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
export const magnitude = (v: Vector) => Math.hypot(...v);
export const distance = (a: Vector, b: Vector) => magnitude(subtract(a, b));
export const negate = (v: Vector): Vector => [-v[0], -v[1], -v[2]];
export const lerp = (a: Vector, b: Vector, t: number): Vector => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function normalized(v: Vector): Vector | undefined {
  const length = magnitude(v);
  return Number.isFinite(length) && length > 0 ? [v[0] / length, v[1] / length, v[2] / length] : undefined;
}

export function cleanZero(v: Vector, eps = 1e-15): Vector {
  return [
    Math.abs(v[0]) < eps ? 0 : v[0],
    Math.abs(v[1]) < eps ? 0 : v[1],
    Math.abs(v[2]) < eps ? 0 : v[2],
  ];
}

export function rotateVectorAroundAxis(v: Vector, axisUnit: Vector, angleRad: number): Vector {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const kCrossV = cross(axisUnit, v);
  const kDotV = dot(axisUnit, v);
  return cleanZero([
    v[0] * cos + kCrossV[0] * sin + axisUnit[0] * kDotV * (1 - cos),
    v[1] * cos + kCrossV[1] * sin + axisUnit[1] * kDotV * (1 - cos),
    v[2] * cos + kCrossV[2] * sin + axisUnit[2] * kDotV * (1 - cos),
  ]);
}

export function rotatePointAroundAxis(point: Vector, center: Vector, axisUnit: Vector, angleRad: number): Vector {
  return cleanZero(add(center, rotateVectorAroundAxis(subtract(point, center), axisUnit, angleRad)));
}

export function reflectVectorAcrossPlane(v: Vector, planeNormalUnit: Vector): Vector {
  const d = dot(v, planeNormalUnit);
  return cleanZero(subtract(v, scale(planeNormalUnit, 2 * d)));
}

export function reflectPointAcrossPlane(point: Vector, planeOrigin: Vector, planeNormalUnit: Vector): Vector {
  const rel = subtract(point, planeOrigin);
  return cleanZero(add(planeOrigin, reflectVectorAcrossPlane(rel, planeNormalUnit)));
}

export function projectPointOnSegment(point: Vector, start: Vector, end: Vector): {
  point: Vector;
  t: number;
  clampedT: number;
  distanceM: number;
} {
  const ab = subtract(end, start);
  const lenSq = dot(ab, ab);
  if (lenSq <= 0) {
    return { point: start, t: 0, clampedT: 0, distanceM: distance(point, start) };
  }
  const t = dot(subtract(point, start), ab) / lenSq;
  const clampedT = Math.max(0, Math.min(1, t));
  const projected = lerp(start, end, clampedT);
  return { point: projected, t, clampedT, distanceM: distance(point, projected) };
}

export interface SegmentIntersectionResult {
  readonly intersects: boolean;
  readonly parallel: boolean;
  readonly point?: Vector;
  readonly pointOnA: Vector;
  readonly pointOnB: Vector;
  readonly tA: number;
  readonly tB: number;
  readonly separationM: number;
}

export function segmentSegmentClosestPoints(
  a1: Vector,
  a2: Vector,
  b1: Vector,
  b2: Vector,
  toleranceM = geometryToleranceM
): SegmentIntersectionResult {
  const u = subtract(a2, a1);
  const v = subtract(b2, b1);
  const w = subtract(a1, b1);
  const a = dot(u, u);
  const b = dot(u, v);
  const c = dot(v, v);
  const d = dot(u, w);
  const e = dot(v, w);
  const denom = a * c - b * b;
  const parallel = denom <= 1e-16 * Math.max(a * c, 1);

  let sN: number;
  let sD = denom;
  let tN: number;
  let tD = denom;

  if (parallel) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c > 0 ? c : 1;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }

  if (tN < 0) {
    tN = 0;
    if (-d < 0) sN = 0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) sN = 0;
    else if (-d + b > a) sN = sD;
    else {
      sN = -d + b;
      sD = a;
    }
  }

  const tA = Math.abs(sD) < 1e-18 ? 0 : Math.max(0, Math.min(1, sN / sD));
  const tB = Math.abs(tD) < 1e-18 ? 0 : Math.max(0, Math.min(1, tN / tD));
  const pointOnA = lerp(a1, a2, tA);
  const pointOnB = lerp(b1, b2, tB);
  const separationM = distance(pointOnA, pointOnB);
  const intersects = !parallel && separationM <= Math.max(toleranceM, 1e-7);

  return {
    intersects,
    parallel,
    point: intersects ? lerp(pointOnA, pointOnB, 0.5) : undefined,
    pointOnA,
    pointOnB,
    tA,
    tB,
    separationM,
  };
}

export function memberGeometry(start: Vector, end: Vector, referenceZ?: Vector, rollRad = 0, toleranceM = geometryToleranceM) {
  const delta = subtract(end, start);
  const lengthM = magnitude(delta);
  const x = normalized(delta);
  if (!x || lengthM <= toleranceM || !Number.isFinite(rollRad)) return { lengthM, frame: undefined, rejectedReference: false };
  const reference = referenceZ && normalized(referenceZ);
  const declared = reference && cross(reference, x);
  const usable = declared && magnitude(declared) > 1e-8;
  const fallback = vectorAxes.reduce<Vector>((best, axis) => Math.abs(dot(x, axis)) < Math.abs(dot(x, best)) ? axis : best, vectorAxes[2]);
  const y0 = normalized(usable ? declared : cross(fallback, x))!;
  const z0 = cross(x, y0);
  const cos = Math.cos(rollRad), sin = Math.sin(rollRad);
  const y = add(scale(y0, cos), scale(z0, sin));
  const frame: Frame = { origin: start, x, y, z: cross(x, y), basis: usable ? "declared" : "derived" };
  return { lengthM, frame, rejectedReference: Boolean(referenceZ && !usable) };
}

export function transformDirection(frame: Frame, v: Vector): Vector {
  return add(add(scale(frame.x, v[0]), scale(frame.y, v[1])), scale(frame.z, v[2]));
}

export function transformPoint(frame: Frame, v: Vector): Vector {
  return add(frame.origin, transformDirection(frame, v));
}

const factors = {
  length: { m: 1, cm: 1e-2, mm: 1e-3 },
  area: { "m²": 1, "cm²": 1e-4, "mm²": 1e-6 },
  volume: { "m³": 1, "cm³": 1e-6, "mm³": 1e-9 },
  inertia: { "m⁴": 1, "cm⁴": 1e-8, "mm⁴": 1e-12 },
  force: { N: 1, kN: 1e3 },
  stress: { Pa: 1, kPa: 1e3, MPa: 1e6, GPa: 1e9 },
} as const;

export function toSI<D extends keyof typeof factors>(dimension: D, value: number, unit: keyof (typeof factors)[D]) {
  const factor = factors[dimension][unit];
  const result = value * Number(factor);
  if (!Number.isFinite(result)) throw new RangeError("invalid-unit-value");
  return result;
}

export function rectangularSection(widthM: number, heightM: number): Pick<StructuralSection, "dimensionsM" | "properties"> {
  const areaM2 = widthM * heightM;
  const iyM4 = widthM * heightM ** 3 / 12;
  const izM4 = heightM * widthM ** 3 / 12;
  if (![widthM, heightM, areaM2, iyM4, izM4].every((value) => Number.isFinite(value) && value > 0)) {
    throw new RangeError("invalid-section-dimensions");
  }
  return { dimensionsM: { width: widthM, height: heightM }, properties: { areaM2, centroidM: [0, 0], iyM4, izM4, iyzM4: 0 } };
}
