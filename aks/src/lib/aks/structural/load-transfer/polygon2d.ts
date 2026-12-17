import { add, cross, scale, subtract } from "../geometry.ts";
import type { Frame, Point2, Vector } from "../model.ts";
import {
  locateSurfacePoint,
  onSurfaceSegment,
  orientSurfaceLoop,
  surfaceLoopProperties,
  surfaceLoopSegments,
  surfaceSegmentsIntersect,
  surfaceToWorld,
} from "../surfaces/geometry.ts";
import type { Resultant } from "../loads/resultants.ts";
import type { Triangle2D } from "./contracts.ts";

const EPS = 1e-12;

export function cross2(a: Point2, b: Point2, c: Point2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

export function dist2(a: Point2, b: Point2): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function dot2(a: Point2, b: Point2): number {
  return a[0] * b[0] + a[1] * b[1];
}

export function triangleSignedArea(t: Triangle2D): number {
  return 0.5 * cross2(t.a, t.b, t.c);
}

export function cleanLoop(loop: readonly Point2[], tol: number): Point2[] {
  const out: Point2[] = [];
  for (const p of loop) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const prev = out[out.length - 1];
    if (!prev || dist2(prev, p) > tol) out.push([p[0], p[1]]);
  }
  while (out.length >= 2 && dist2(out[0], out[out.length - 1]) <= tol) out.pop();
  // Remove collinear interior vertices
  let changed = true;
  while (changed && out.length >= 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const len = dist2(a, c);
      if (len <= tol || Math.abs(cross2(a, b, c)) <= tol * Math.max(len, dist2(a, b), dist2(b, c))) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

export function isSimplePolygon(loop: readonly Point2[], tol: number): boolean {
  if (loop.length < 3 || loop.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return false;
  const props = surfaceLoopProperties(loop);
  if (!Number.isFinite(props.signedArea) || Math.abs(props.signedArea) <= tol * Math.max(props.perimeter, tol) * 0.5) {
    return false;
  }
  const segs = surfaceLoopSegments(loop);
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i];
    if (dist2(a, b) <= tol) return false;
    for (let j = i + 2; j < segs.length; j++) {
      if (i === 0 && j === segs.length - 1) continue;
      const [c, d] = segs[j];
      if (surfaceSegmentsIntersect(a, b, c, d, tol)) return false;
    }
  }
  return true;
}

export function isConvexPolygon(loop: readonly Point2[], tol: number): boolean {
  if (loop.length < 3) return false;
  let sign = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const c = loop[(i + 2) % loop.length];
    const z = cross2(a, b, c);
    if (Math.abs(z) <= tol * Math.max(1, dist2(a, b) * dist2(b, c))) continue;
    const s = z > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return sign !== 0;
}

function pointInTriangleInclusive(p: Point2, a: Point2, b: Point2, c: Point2, eps: number): boolean {
  const c1 = cross2(a, b, p);
  const c2 = cross2(b, c, p);
  const c3 = cross2(c, a, p);
  return c1 >= -eps && c2 >= -eps && c3 >= -eps;
}

/**
 * Bridges a single CW hole into a CCW outer loop deterministically using the
 * rightmost hole vertex and horizontal ray intersection (Eberly's algorithm).
 */
function bridgeHoleIntoLoop(outer: Point2[], holeCW: Point2[], tol: number): Point2[] {
  if (holeCW.length < 3) return outer;
  // Find rightmost vertex M of hole
  let mIdx = 0;
  for (let i = 1; i < holeCW.length; i++) {
    if (holeCW[i][0] > holeCW[mIdx][0] || (holeCW[i][0] === holeCW[mIdx][0] && holeCW[i][1] > holeCW[mIdx][1])) {
      mIdx = i;
    }
  }
  const m = holeCW[mIdx];
  // Cast +X ray from M to find closest intersection I on outer edges
  let bestX = Infinity;
  let bestEdge = -1;
  let hitVertex = -1;
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    if (Math.abs(a[1] - m[1]) <= tol && a[0] >= m[0] - tol && a[0] < bestX) {
      bestX = a[0];
      bestEdge = i;
      hitVertex = i;
    }
    if ((a[1] <= m[1] && b[1] > m[1]) || (b[1] <= m[1] && a[1] > m[1])) {
      const t = (m[1] - a[1]) / (b[1] - a[1]);
      const ix = a[0] + t * (b[0] - a[0]);
      if (ix >= m[0] - tol && ix < bestX) {
        bestX = ix;
        bestEdge = i;
        hitVertex = -1;
      }
    }
  }
  if (bestEdge < 0) return outer;

  let connectIdx: number;
  if (hitVertex >= 0) {
    connectIdx = hitVertex;
  } else {
    const a = outer[bestEdge];
    const b = outer[(bestEdge + 1) % outer.length];
    const pIdx = a[0] >= b[0] ? bestEdge : (bestEdge + 1) % outer.length;
    const p = outer[pIdx];
    const intersection: Point2 = [bestX, m[1]];
    // Check if any reflex vertex of outer lies inside triangle (M, I, P)
    let bestReflex = -1;
    let bestAngle = Infinity;
    let bestDist = Infinity;
    for (let i = 0; i < outer.length; i++) {
      if (i === pIdx) continue;
      const v = outer[i];
      if (v[0] < m[0] - tol) continue;
      const prev = outer[(i - 1 + outer.length) % outer.length];
      const next = outer[(i + 1) % outer.length];
      // Reflex vertex on CCW polygon has cross2(prev, v, next) < 0
      if (cross2(prev, v, next) >= tol * tol) continue;
      // Check triangle M-I-P (orient CCW for test)
      const area = cross2(m, intersection, p);
      const inside = area >= 0
        ? pointInTriangleInclusive(v, m, intersection, p, tol)
        : pointInTriangleInclusive(v, m, p, intersection, tol);
      if (!inside) continue;
      const dx = v[0] - m[0];
      const dy = Math.abs(v[1] - m[1]);
      const d = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, Math.max(dx, EPS));
      if (angle < bestAngle - 1e-12 || (Math.abs(angle - bestAngle) <= 1e-12 && d < bestDist)) {
        bestAngle = angle;
        bestDist = d;
        bestReflex = i;
      }
    }
    connectIdx = bestReflex >= 0 ? bestReflex : pIdx;
  }

  // Splice hole into outer at connectIdx <-> mIdx
  const rotatedHole: Point2[] = [];
  for (let i = 0; i < holeCW.length; i++) {
    rotatedHole.push(holeCW[(mIdx + i) % holeCW.length]);
  }
  return [
    ...outer.slice(0, connectIdx + 1),
    ...rotatedHole,
    rotatedHole[0],
    outer[connectIdx],
    ...outer.slice(connectIdx + 1),
  ];
}

/**
 * Deterministic ear-clipping triangulation for any simple polygon (convex or concave)
 * with optional non-overlapping CW holes.
 */
export function triangulatePolygon(
  outerRaw: readonly Point2[],
  holesRaw: readonly (readonly Point2[])[] = [],
  tol = 1e-8,
): Triangle2D[] {
  const outerCCW = [...orientSurfaceLoop(outerRaw, true)];
  if (outerCCW.length < 3) return [];

  // Sort holes by descending max-X so rightmost holes are bridged first
  const holesCW = holesRaw
    .filter((h) => h.length >= 3)
    .map((h) => [...orientSurfaceLoop(h, false)])
    .sort((a, b) => Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0])));

  let poly: Point2[] = outerCCW;
  for (const hole of holesCW) {
    poly = bridgeHoleIntoLoop(poly, hole, tol);
  }

  const triangles: Triangle2D[] = [];
  const verts = poly.map((p, idx) => ({ p, idx }));
  const epsArea = Math.max(tol * tol, 1e-14);
  let guard = verts.length * verts.length + 16;

  while (verts.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < verts.length; i++) {
      const prev = verts[(i - 1 + verts.length) % verts.length].p;
      const curr = verts[i].p;
      const next = verts[(i + 1) % verts.length].p;
      const area2 = cross2(prev, curr, next);
      if (area2 <= epsArea) continue;

      let containsOther = false;
      for (let j = 0; j < verts.length; j++) {
        if (j === i || j === (i - 1 + verts.length) % verts.length || j === (i + 1) % verts.length) continue;
        const test = verts[j].p;
        if (dist2(test, prev) <= tol || dist2(test, curr) <= tol || dist2(test, next) <= tol) continue;
        if (pointInTriangleInclusive(test, prev, curr, next, tol * 1e-2)) {
          containsOther = true;
          break;
        }
      }
      if (containsOther) continue;

      triangles.push({ a: prev, b: curr, c: next });
      verts.splice(i, 1);
      clipped = true;
      break;
    }

    if (!clipped) {
      // Remove any zero-area sliver vertex (from bridge coincidences) to make progress
      let removed = false;
      for (let i = 0; i < verts.length; i++) {
        const prev = verts[(i - 1 + verts.length) % verts.length].p;
        const curr = verts[i].p;
        const next = verts[(i + 1) % verts.length].p;
        if (Math.abs(cross2(prev, curr, next)) <= epsArea * 10 || dist2(prev, curr) <= tol) {
          verts.splice(i, 1);
          removed = true;
          break;
        }
      }
      if (!removed) break;
    }
  }

  if (verts.length === 3) {
    const t = { a: verts[0].p, b: verts[1].p, c: verts[2].p };
    if (triangleSignedArea(t) > epsArea * 0.5) triangles.push(t);
  }
  return triangles;
}

/**
 * Clips a polygon against a single half-plane `nx * x + ny * y + c >= 0`.
 */
export function clipPolygonByHalfPlane(
  poly: readonly Point2[],
  nx: number,
  ny: number,
  c: number,
  tol = 1e-10,
): Point2[] {
  if (poly.length < 3) return [];
  const out: Point2[] = [];
  const evalPt = (p: Point2) => nx * p[0] + ny * p[1] + c;

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = evalPt(a);
    const db = evalPt(b);
    const aIn = da >= -tol;
    const bIn = db >= -tol;

    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = da - db;
      if (Math.abs(denom) > EPS) {
        const t = Math.max(0, Math.min(1, da / denom));
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    } else if (!aIn && bIn) {
      const denom = da - db;
      if (Math.abs(denom) > EPS) {
        const t = Math.max(0, Math.min(1, da / denom));
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
      out.push(b);
    }
  }
  return cleanLoop(out, Math.max(tol, 1e-11));
}

/**
 * Clips a subject polygon against a convex CCW clip polygon (Sutherland-Hodgman).
 */
export function clipPolygonByConvex(
  subject: readonly Point2[],
  clipCCW: readonly Point2[],
  tol = 1e-10,
): Point2[] {
  let current: Point2[] = [...subject];
  for (let i = 0; i < clipCCW.length && current.length >= 3; i++) {
    const a = clipCCW[i];
    const b = clipCCW[(i + 1) % clipCCW.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len <= tol) continue;
    // Inward normal for CCW edge a->b is (-dy, dx) / len
    const nx = -dy / len;
    const ny = dx / len;
    const c = -(nx * a[0] + ny * a[1]);
    current = clipPolygonByHalfPlane(current, nx, ny, c, tol);
  }
  return current;
}

export function fanTriangulateConvex(poly: readonly Point2[], areaTol = 1e-12): Triangle2D[] {
  if (poly.length < 3) return [];
  const out: Triangle2D[] = [];
  for (let i = 1; i + 1 < poly.length; i++) {
    const t: Triangle2D = { a: poly[0], b: poly[i], c: poly[i + 1] };
    if (triangleSignedArea(t) > areaTol) out.push(t);
  }
  return out;
}

/**
 * Clips a set of triangles against a half-plane `nx * x + ny * y + c >= 0`.
 */
export function clipTrianglesByHalfPlane(
  triangles: readonly Triangle2D[],
  nx: number,
  ny: number,
  c: number,
  tol = 1e-10,
): Triangle2D[] {
  const out: Triangle2D[] = [];
  const areaTol = Math.max(tol * tol, 1e-13);
  for (const t of triangles) {
    const clipped = clipPolygonByHalfPlane([t.a, t.b, t.c], nx, ny, c, tol);
    if (clipped.length >= 3) {
      out.push(...fanTriangulateConvex(clipped, areaTol));
    }
  }
  return out;
}

/**
 * Intersects two triangle sets (handles arbitrary convex/concave polygons with holes).
 */
export function intersectTriangleSets(
  setA: readonly Triangle2D[],
  setB: readonly Triangle2D[],
  tol = 1e-10,
): Triangle2D[] {
  const out: Triangle2D[] = [];
  const areaTol = Math.max(tol * tol, 1e-13);
  for (const ta of setA) {
    const minAx = Math.min(ta.a[0], ta.b[0], ta.c[0]) - tol;
    const maxAx = Math.max(ta.a[0], ta.b[0], ta.c[0]) + tol;
    const minAy = Math.min(ta.a[1], ta.b[1], ta.c[1]) - tol;
    const maxAy = Math.max(ta.a[1], ta.b[1], ta.c[1]) + tol;
    for (const tb of setB) {
      const minBx = Math.min(tb.a[0], tb.b[0], tb.c[0]);
      const maxBx = Math.max(tb.a[0], tb.b[0], tb.c[0]);
      const minBy = Math.min(tb.a[1], tb.b[1], tb.c[1]);
      const maxBy = Math.max(tb.a[1], tb.b[1], tb.c[1]);
      if (maxAx < minBx || maxBx < minAx || maxAy < minBy || maxBy < minAy) continue;
      const poly = clipPolygonByConvex([ta.a, ta.b, ta.c], [tb.a, tb.b, tb.c], tol);
      if (poly.length >= 3) {
        out.push(...fanTriangulateConvex(poly, areaTol));
      }
    }
  }
  return out;
}

/**
 * Subtracts a convex CCW polygon from a triangle set by sequentially slicing off
 * the regions outside each clip edge and discarding the strictly interior remainder.
 */
export function subtractConvexFromTriangles(
  triangles: readonly Triangle2D[],
  clipCCW: readonly Point2[],
  tol = 1e-10,
): Triangle2D[] {
  const result: Triangle2D[] = [];
  const areaTol = Math.max(tol * tol, 1e-13);
  for (const tri of triangles) {
    let remaining: Point2[] = [tri.a, tri.b, tri.c];
    for (let i = 0; i < clipCCW.length && remaining.length >= 3; i++) {
      const a = clipCCW[i];
      const b = clipCCW[(i + 1) % clipCCW.length];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len <= tol) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const c = -(nx * a[0] + ny * a[1]);
      // Outside half-plane (-nx, -ny, -c) is guaranteed outside the convex clip polygon
      const outside = clipPolygonByHalfPlane(remaining, -nx, -ny, -c, tol);
      if (outside.length >= 3) {
        result.push(...fanTriangulateConvex(outside, areaTol));
      }
      // Continue clipping only the part inside this half-plane
      remaining = clipPolygonByHalfPlane(remaining, nx, ny, c, tol);
    }
  }
  return result;
}

/**
 * Subtracts a set of triangles (e.g. triangulated openings or already-assigned regions)
 * from a subject triangle set.
 */
export function subtractTriangleSets(
  subject: readonly Triangle2D[],
  subtractors: readonly Triangle2D[],
  tol = 1e-10,
): Triangle2D[] {
  let current: Triangle2D[] = [...subject];
  for (const sub of subtractors) {
    if (!current.length) break;
    current = subtractConvexFromTriangles(current, [sub.a, sub.b, sub.c], tol);
  }
  return current;
}

/**
 * Exact integration of constant or linear vector pressure `p(u,v)` over a set of 2D triangles.
 * Uses 3-point edge-midpoint Gauss quadrature (exact for all polynomials up to degree 2:
 * linear pressure × linear lever arm = quadratic moment!).
 * Uses Neumaier compensated summation for large-coordinate stability.
 */
export function integratePressureOverTriangles(
  triangles: readonly Triangle2D[],
  frame: Frame,
  evalPressureGlobal: (local: Point2) => Vector,
  referenceOrigin: Vector,
): { readonly areaM2: number; readonly centroidLocal: Point2; readonly centroidGlobal: Vector; readonly resultant: Resultant } {
  let areaSum = 0;
  let areaCorr = 0;
  let mxLocal = 0;
  let myLocal = 0;
  const fSum = [0, 0, 0];
  const fCorr = [0, 0, 0];
  const mSum = [0, 0, 0];
  const mCorr = [0, 0, 0];

  const neumaierAdd = (sums: number[], corrs: number[], idx: number, value: number) => {
    const s = sums[idx] + value;
    corrs[idx] += Math.abs(sums[idx]) >= Math.abs(value) ? (sums[idx] - s) + value : (value - s) + sums[idx];
    sums[idx] = s;
  };

  for (const t of triangles) {
    const area = triangleSignedArea(t);
    if (area <= 0) continue;
    const sA = areaSum + area;
    areaCorr += Math.abs(areaSum) >= Math.abs(area) ? (areaSum - sA) + area : (area - sA) + areaSum;
    areaSum = sA;
    mxLocal += area * (t.a[0] + t.b[0] + t.c[0]) / 3;
    myLocal += area * (t.a[1] + t.b[1] + t.c[1]) / 3;

    // 3-point edge-midpoint rule (weights = 1/3 each, exact for degree <= 2)
    const mids: readonly Point2[] = [
      [(t.a[0] + t.b[0]) * 0.5, (t.a[1] + t.b[1]) * 0.5],
      [(t.b[0] + t.c[0]) * 0.5, (t.b[1] + t.c[1]) * 0.5],
      [(t.c[0] + t.a[0]) * 0.5, (t.c[1] + t.a[1]) * 0.5],
    ];
    const w = area / 3;
    for (const mid of mids) {
      const p = evalPressureGlobal(mid);
      const dF = scale(p, w);
      const worldPt = surfaceToWorld(frame, mid);
      const arm = subtract(worldPt, referenceOrigin);
      const dM = cross(arm, dF);
      for (let k = 0; k < 3; k++) {
        neumaierAdd(fSum, fCorr, k, dF[k]);
        neumaierAdd(mSum, mCorr, k, dM[k]);
      }
    }
  }

  const areaM2 = areaSum + areaCorr;
  const centroidLocal: Point2 = areaM2 > 0 ? [mxLocal / areaM2, myLocal / areaM2] : [0, 0];
  const centroidGlobal = surfaceToWorld(frame, centroidLocal);
  const forceN: Vector = [fSum[0] + fCorr[0], fSum[1] + fCorr[1], fSum[2] + fCorr[2]];
  const momentNm: Vector = [mSum[0] + mCorr[0], mSum[1] + mCorr[1], mSum[2] + mCorr[2]];
  return { areaM2, centroidLocal, centroidGlobal, resultant: { forceN, momentNm } };
}

/**
 * Clips a 2D line segment [start, end] against a valid planar surface domain
 * (inside outer loop and outside all confirmed through openings).
 * Returns disjoint normalized parameter intervals [t0, t1] in [0, 1].
 */
export function clipSegmentToSurfaceDomain(
  start: Point2,
  end: Point2,
  outer: readonly Point2[],
  holes: readonly (readonly Point2[])[],
  tol: number,
): readonly (readonly [number, number])[] {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const len = Math.hypot(dx, dy);
  if (len <= tol) return [];

  const cuts = [0, 1];
  const addCut = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    if (!cuts.some((existing) => Math.abs(existing - clamped) <= tol / len)) cuts.push(clamped);
  };

  for (const loop of [outer, ...holes]) {
    for (const [a, b] of surfaceLoopSegments(loop)) {
      if (onSurfaceSegment(a, start, end, tol)) {
        addCut(((a[0] - start[0]) * dx + (a[1] - start[1]) * dy) / (len * len));
      }
      if (onSurfaceSegment(b, start, end, tol)) {
        addCut(((b[0] - start[0]) * dx + (b[1] - start[1]) * dy) / (len * len));
      }
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const denom = dx * ey - dy * ex;
      if (Math.abs(denom) > EPS) {
        const t = ((a[0] - start[0]) * ey - (a[1] - start[1]) * ex) / denom;
        const u = ((a[0] - start[0]) * dy - (a[1] - start[1]) * dx) / denom;
        if (t >= -tol / len && t <= 1 + tol / len && u >= -tol / Math.max(Math.hypot(ex, ey), tol) && u <= 1 + tol / Math.max(Math.hypot(ex, ey), tol)) {
          addCut(t);
        }
      }
    }
  }

  cuts.sort((a, b) => a - b);
  const intervals: [number, number][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const t0 = cuts[i];
    const t1 = cuts[i + 1];
    if ((t1 - t0) * len <= tol) continue;
    const mid: Point2 = [start[0] + dx * (t0 + t1) * 0.5, start[1] + dy * (t0 + t1) * 0.5];
    const inOuter = locateSurfacePoint(mid, outer, tol) !== "outside";
    if (!inOuter) continue;
    const inHole = holes.some((hole) => locateSurfacePoint(mid, hole, tol) === "inside");
    if (inHole) continue;
    const prev = intervals[intervals.length - 1];
    if (prev && Math.abs(prev[1] - t0) <= tol / len) prev[1] = t1;
    else intervals.push([t0, t1]);
  }
  return intervals;
}

export interface ProjectedLineSlice {
  readonly u0: number;
  readonly u1: number;
  readonly startForceNPerM: Vector;
  readonly endForceNPerM: Vector;
  readonly startMomentNmPerM: Vector;
  readonly endMomentNmPerM: Vector;
}

/**
 * Exact projection of a triangulated 2D loaded region onto a receiver line
 * `P(u) = lineOrigin + u * axisUnit` (with perpendicular normal `perpUnit = (-axisUnit[1], axisUnit[0])`).
 *
 * Slices the triangle set at every unique vertex u-coordinate so that on each
 * interval [u_i, u_{i+1}], the chord width is strictly linear in u. For any constant
 * or linear pressure field (and optional linear lever-arm weight `weight(v)` along perp),
 * computes the exact equivalent linear force intensity w(u) on [u_i, u_{i+1}] that
 * preserves BOTH total force AND first moment along the line axis (exact to IEEE-754!).
 */
export function projectTrianglesOntoMemberAxis(
  triangles: readonly Triangle2D[],
  lineOrigin: Point2,
  axisUnit: Point2,
  uMin: number,
  uMax: number,
  frame: Frame,
  evalWeightedPressureGlobal: (local: Point2) => Vector,
  tol: number,
): ProjectedLineSlice[] {
  if (!triangles.length || uMax - uMin <= tol) return [];
  const toU = (p: Point2) => (p[0] - lineOrigin[0]) * axisUnit[0] + (p[1] - lineOrigin[1]) * axisUnit[1];

  // Collect all unique u-breakpoints within [uMin, uMax]
  const rawBreaks: number[] = [uMin, uMax];
  for (const t of triangles) {
    for (const p of [t.a, t.b, t.c]) {
      const u = toU(p);
      if (u > uMin + tol && u < uMax - tol) rawBreaks.push(u);
    }
  }
  rawBreaks.sort((a, b) => a - b);
  const breaks: number[] = [];
  for (const u of rawBreaks) {
    if (!breaks.length || u - breaks[breaks.length - 1] > tol) breaks.push(u);
  }
  if (breaks.length < 2) return [];

  const slices: ProjectedLineSlice[] = [];
  const zeroV: Vector = [0, 0, 0];

  for (let i = 0; i + 1 < breaks.length; i++) {
    const u0 = breaks[i];
    const u1 = breaks[i + 1];
    const du = u1 - u0;
    if (du <= tol) continue;

    // Clip triangles to strip u0 <= axisUnit · (p - lineOrigin) <= u1
    const cMin = -(axisUnit[0] * lineOrigin[0] + axisUnit[1] * lineOrigin[1]) - u0;
    const cMax = (axisUnit[0] * lineOrigin[0] + axisUnit[1] * lineOrigin[1]) + u1;
    let strip = clipTrianglesByHalfPlane(triangles, axisUnit[0], axisUnit[1], cMin, tol * 0.1);
    if (!strip.length) continue;
    strip = clipTrianglesByHalfPlane(strip, -axisUnit[0], -axisUnit[1], cMax, tol * 0.1);
    if (!strip.length) continue;

    // Integrate force F = ∫ w(u) du and first moment M_u = ∫ (u - u0) w(u) du exactly over the strip
    // using 3-point edge-midpoint quadrature (exact for quadratic integrand!).
    const F = [0, 0, 0];
    const Mu = [0, 0, 0];
    for (const t of strip) {
      const area = triangleSignedArea(t);
      if (area <= 0) continue;
      const mids: readonly Point2[] = [
        [(t.a[0] + t.b[0]) * 0.5, (t.a[1] + t.b[1]) * 0.5],
        [(t.b[0] + t.c[0]) * 0.5, (t.b[1] + t.c[1]) * 0.5],
        [(t.c[0] + t.a[0]) * 0.5, (t.c[1] + t.a[1]) * 0.5],
      ];
      const w = area / 3;
      for (const mid of mids) {
        const q = evalWeightedPressureGlobal(mid);
        const relU = toU(mid) - u0;
        for (let k = 0; k < 3; k++) {
          const dF = q[k] * w;
          F[k] += dF;
          Mu[k] += dF * relU;
        }
      }
    }

    const fNorm = Math.hypot(F[0], F[1], F[2]);
    if (fNorm <= 1e-12) continue;

    // Recover unique linear distribution w(s) = w0 + (w1 - w0)*(s/du) satisfying:
    //   ∫_0^du w(s) ds = (w0 + w1) * du / 2 = F
    //   ∫_0^du s w(s) ds = (w0 / 6 + w1 / 3) * du^2 = Mu
    // Solving the 2x2 system:
    //   w0 = (4 * F / du) - (6 * Mu / du^2)
    //   w1 = (6 * Mu / du^2) - (2 * F / du)
    const w0: Vector = [
      (4 * F[0]) / du - (6 * Mu[0]) / (du * du),
      (4 * F[1]) / du - (6 * Mu[1]) / (du * du),
      (4 * F[2]) / du - (6 * Mu[2]) / (du * du),
    ];
    const w1: Vector = [
      (6 * Mu[0]) / (du * du) - (2 * F[0]) / du,
      (6 * Mu[1]) / (du * du) - (2 * F[1]) / du,
      (6 * Mu[2]) / (du * du) - (2 * F[2]) / du,
    ];

    // Zero tiny floating-point dust around 0
    const cleanVec = (v: Vector): Vector => [
      Math.abs(v[0]) < fNorm * 1e-12 / du ? 0 : v[0],
      Math.abs(v[1]) < fNorm * 1e-12 / du ? 0 : v[1],
      Math.abs(v[2]) < fNorm * 1e-12 / du ? 0 : v[2],
    ];
    const startF = cleanVec(w0);
    const endF = cleanVec(w1);

    // Merge adjacent slices if collinear (same slope and continuous values within 1e-6)
    const prev = slices[slices.length - 1];
    if (prev && Math.abs(prev.u1 - u0) <= tol) {
      const prevLen = prev.u1 - prev.u0;
      const continuous = Math.hypot(
        prev.endForceNPerM[0] - startF[0],
        prev.endForceNPerM[1] - startF[1],
        prev.endForceNPerM[2] - startF[2],
      ) <= Math.max(1e-6, fNorm / du * 1e-6);
      const prevSlope = scale(subtract(prev.endForceNPerM, prev.startForceNPerM), 1 / prevLen);
      const currSlope = scale(subtract(endF, startF), 1 / du);
      const sameSlope = Math.hypot(
        prevSlope[0] - currSlope[0],
        prevSlope[1] - currSlope[1],
        prevSlope[2] - currSlope[2],
      ) <= Math.max(1e-6, Math.hypot(...prevSlope, ...currSlope) * 1e-5);
      if (continuous && sameSlope) {
        slices[slices.length - 1] = {
          u0: prev.u0,
          u1,
          startForceNPerM: prev.startForceNPerM,
          endForceNPerM: endF,
          startMomentNmPerM: prev.startMomentNmPerM,
          endMomentNmPerM: zeroV,
        };
        continue;
      }
    }

    slices.push({
      u0,
      u1,
      startForceNPerM: startF,
      endForceNPerM: endF,
      startMomentNmPerM: zeroV,
      endMomentNmPerM: zeroV,
    });
  }

  // Suppress unused warning on frame if not needed in this helper (reserved for future curvature)
  void frame;
  return slices;
}

/**
 * Reconstructs a clean convex hull or outer boundary for visualization from a triangle set.
 * For convex polygons (strips, 45° triangles/trapezoids), returns exact CCW loop.
 */
export function boundaryPolygonFromTriangles(triangles: readonly Triangle2D[], tol = 1e-7): Point2[] {
  if (!triangles.length) return [];
  // Collect boundary half-edges (edges whose reverse does not appear)
  const keyPt = (p: Point2) => `${Math.round(p[0] / tol)},${Math.round(p[1] / tol)}`;
  const edgeMap = new Map<string, { a: Point2; b: Point2 }>();
  for (const t of triangles) {
    const edges: readonly [Point2, Point2][] = [[t.a, t.b], [t.b, t.c], [t.c, t.a]];
    for (const [a, b] of edges) {
      const ka = keyPt(a);
      const kb = keyPt(b);
      if (ka === kb) continue;
      const rev = kb + "->" + ka;
      if (edgeMap.has(rev)) edgeMap.delete(rev);
      else edgeMap.set(ka + "->" + kb, { a, b });
    }
  }
  if (!edgeMap.size) return [];
  // Chain edges into largest outer CCW loop
  const outgoing = new Map<string, { a: Point2; b: Point2; key: string }[]>();
  for (const [key, e] of edgeMap) {
    const ka = keyPt(e.a);
    const list = outgoing.get(ka) ?? [];
    list.push({ ...e, key });
    outgoing.set(ka, list);
  }
  const used = new Set<string>();
  let bestLoop: Point2[] = [];
  let bestArea = -Infinity;
  for (const [key, e] of edgeMap) {
    if (used.has(key)) continue;
    const loop: Point2[] = [e.a];
    used.add(key);
    let curr = e.b;
    let guard = edgeMap.size + 2;
    while (guard-- > 0) {
      if (keyPt(curr) === keyPt(e.a)) break;
      loop.push(curr);
      const candidates = outgoing.get(keyPt(curr))?.filter((c) => !used.has(c.key));
      if (!candidates?.length) break;
      used.add(candidates[0].key);
      curr = candidates[0].b;
    }
    const cleaned = cleanLoop(loop, tol);
    if (cleaned.length >= 3) {
      const area = surfaceLoopProperties(cleaned).signedArea;
      if (area > bestArea) {
        bestArea = area;
        bestLoop = cleaned;
      }
    }
  }
  return bestLoop;
}

export function addVectors(a: Vector, b: Vector): Vector {
  return add(a, b);
}
