import { stableHash } from "../validation/fingerprint.ts";
import type { Frame, Point2, Vector } from "../model.ts";
import type {
  LoadTransferDiagnostic,
  SupportingMemberRef,
  Triangle2D,
  TributaryRegion,
} from "./contracts.ts";
import {
  boundaryPolygonFromTriangles,
  clipTrianglesByHalfPlane,
  cross2,
  dist2,
  dot2,
  fanTriangulateConvex,
  integratePressureOverTriangles,
  intersectTriangleSets,
  subtractTriangleSets,
  triangleSignedArea,
} from "./polygon2d.ts";
import { scaleAwareAreaTolerance, scaleAwareGeometricTolerance, type LoadTransferTolerancePolicy } from "./tolerances.ts";

export interface OneWaySpanBand {
  readonly leftSupport: SupportingMemberRef;
  readonly rightSupport: SupportingMemberRef;
  readonly sLeft: number;
  readonly sRight: number;
  readonly spanLengthM: number;
  readonly bandTriangles: readonly Triangle2D[];
}

export interface OneWayPartitionResult {
  readonly spanDir: Point2;
  readonly perpDir: Point2;
  readonly bands: readonly OneWaySpanBand[];
  readonly tributaryRegions: readonly TributaryRegion[];
  readonly unassignedTriangles: readonly Triangle2D[];
  readonly diagnostics: readonly LoadTransferDiagnostic[];
}

export interface TwoWayRectangleGeometry {
  readonly origin: Point2;
  readonly uAxis: Point2;
  readonly vAxis: Point2;
  readonly lu: number;
  readonly lv: number;
  readonly edgeSupports: {
    readonly bottom: SupportingMemberRef;
    readonly right: SupportingMemberRef;
    readonly top: SupportingMemberRef;
    readonly left: SupportingMemberRef;
  };
}

export interface TwoWayPartitionResult {
  readonly valid: boolean;
  readonly rectangle?: TwoWayRectangleGeometry;
  readonly tributaryRegions: readonly TributaryRegion[];
  readonly unassignedTriangles: readonly Triangle2D[];
  readonly diagnostics: readonly LoadTransferDiagnostic[];
}

function unit2(v: Point2): Point2 | undefined {
  const len = Math.hypot(v[0], v[1]);
  return Number.isFinite(len) && len > 1e-12 ? [v[0] / len, v[1] / len] : undefined;
}

/**
 * Classifies a 2D convex polygon's geometric shape for clear reporting.
 */
function classifyShapeKind(poly: readonly Point2[], tol: number): "rectangle" | "triangle" | "trapezoid" | "polygon" {
  if (poly.length === 3) return "triangle";
  if (poly.length === 4) {
    const e0 = [poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]] as Point2;
    const e1 = [poly[2][0] - poly[1][0], poly[2][1] - poly[1][1]] as Point2;
    const e2 = [poly[3][0] - poly[2][0], poly[3][1] - poly[2][1]] as Point2;
    const e3 = [poly[0][0] - poly[3][0], poly[0][1] - poly[3][1]] as Point2;
    const u0 = unit2(e0), u1 = unit2(e1), u2 = unit2(e2), u3 = unit2(e3);
    if (u0 && u1 && u2 && u3) {
      const p02 = Math.abs(u0[0] * u2[1] - u0[1] * u2[0]) <= tol;
      const p13 = Math.abs(u1[0] * u3[1] - u1[1] * u3[0]) <= tol;
      const ortho = Math.abs(dot2(u0, u1)) <= tol;
      if (p02 && p13 && ortho) return "rectangle";
      if (p02 || p13) return "trapezoid";
    }
  }
  return "polygon";
}

function makeRegionId(surfaceId: string, loadId: string, receiverMemberId: string | null, index: number): string {
  return "trib:" + stableHash(`${surfaceId}|${loadId}|${receiverMemberId ?? "unassigned"}|${index}`);
}

/**
 * Builds a deterministic, non-overlapping one-way tributary partition along `spanDirectionLocal`.
 * Supports multiple parallel lines (including internal supports) and explicitly isolates
 * overhangs/cantilevers outside the outer support lines as unassigned regions.
 */
export function buildOneWayTributaryPartition(input: {
  readonly surfaceId: string;
  readonly loadId: string;
  readonly frame: Frame;
  readonly loadedTriangles: readonly Triangle2D[];
  readonly evalPressureGlobal: (local: Point2) => Vector;
  readonly referenceOrigin: Vector;
  readonly supports: readonly SupportingMemberRef[];
  readonly spanDirectionLocal: Point2;
  readonly policy: LoadTransferTolerancePolicy;
}): OneWayPartitionResult {
  const diagnostics: LoadTransferDiagnostic[] = [];
  const spanDir = unit2(input.spanDirectionLocal) ?? [1, 0];
  const perpDir: Point2 = [-spanDir[1], spanDir[0]]; // direction along supporting beams
  const tol = scaleAwareGeometricTolerance(input.policy, 10);
  const areaTol = scaleAwareAreaTolerance(input.policy, 1);

  // Filter supporting members perpendicular to the spanning direction (parallel to perpDir)
  const parallelSupports: { ref: SupportingMemberRef; s: number }[] = [];
  for (const sup of input.supports) {
    const alignment = Math.abs(dot2(sup.axisLocal, spanDir));
    if (alignment <= Math.sin(input.policy.angleRad) * 10 + 1e-3) {
      const sStart = dot2(sup.startLocal, spanDir);
      const sEnd = dot2(sup.endLocal, spanDir);
      const s = 0.5 * (sStart + sEnd);
      parallelSupports.push({ ref: sup, s });
    }
  }

  // Group collinear supports by s-coordinate within tolerance (in case a beam line is split into multiple members)
  parallelSupports.sort((a, b) => a.s - b.s || a.ref.memberId.localeCompare(b.ref.memberId));
  const supportLines: { s: number; members: SupportingMemberRef[] }[] = [];
  for (const item of parallelSupports) {
    const last = supportLines[supportLines.length - 1];
    if (last && Math.abs(last.s - item.s) <= tol * 10) {
      last.members.push(item.ref);
    } else {
      supportLines.push({ s: item.s, members: [item.ref] });
    }
  }

  if (supportLines.length < 2) {
    diagnostics.push({
      code: supportLines.length === 0 ? "ltr-no-supporting-members" : "ltr-unsupported-one-way-geometry",
      severity: "error",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: supportLines.length === 0
        ? "No confirmed supporting members perpendicular to the one-way spanning direction were found."
        : "One-way simply supported transfer requires at least two opposing supporting lines perpendicular to the span direction.",
      metrics: { supportLineCount: supportLines.length },
    });
    const unassignedInt = integratePressureOverTriangles(input.loadedTriangles, input.frame, input.evalPressureGlobal, input.referenceOrigin);
    const unassignedRegion: TributaryRegion = {
      id: makeRegionId(input.surfaceId, input.loadId, null, 0),
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      receiverMemberId: null,
      kind: "unassigned",
      polygonLocal: boundaryPolygonFromTriangles(input.loadedTriangles, tol),
      trianglesLocal: input.loadedTriangles,
      areaM2: unassignedInt.areaM2,
      centroidLocal: unassignedInt.centroidLocal,
      centroidGlobal: unassignedInt.centroidGlobal,
      resultant: unassignedInt.resultant,
      method: "one-way",
    };
    return {
      spanDir,
      perpDir,
      bands: [],
      tributaryRegions: [unassignedRegion],
      unassignedTriangles: input.loadedTriangles,
      diagnostics,
    };
  }

  const clipBand = (tris: readonly Triangle2D[], sMin: number, sMax: number): Triangle2D[] => {
    const a = clipTrianglesByHalfPlane(tris, spanDir[0], spanDir[1], -sMin, tol * 0.1);
    if (!a.length) return [];
    return clipTrianglesByHalfPlane(a, -spanDir[0], -spanDir[1], sMax, tol * 0.1);
  };

  // Detect unsupported cantilevers / overhangs outside [firstLine.s, lastLine.s]
  const firstS = supportLines[0].s;
  const lastS = supportLines[supportLines.length - 1].s;
  const leftOverhang = clipTrianglesByHalfPlane(input.loadedTriangles, -spanDir[0], -spanDir[1], firstS, tol * 0.1);
  const rightOverhang = clipTrianglesByHalfPlane(input.loadedTriangles, spanDir[0], spanDir[1], -lastS, tol * 0.1);
  const unassignedTriangles: Triangle2D[] = [...leftOverhang, ...rightOverhang];

  const overhangArea = unassignedTriangles.reduce((sum, t) => sum + Math.max(0, triangleSignedArea(t)), 0);
  if (overhangArea > areaTol) {
    diagnostics.push({
      code: "ltr-unsupported-cantilever",
      severity: "warning",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Loaded region extends beyond the outer supporting members (cantilever overhang); cantilever load is left unassigned rather than extrapolated.",
      metrics: { overhangAreaM2: Number(overhangArea.toFixed(6)) },
    });
  }

  // Build span bands between consecutive support lines
  const bands: OneWaySpanBand[] = [];
  const memberTriangles = new Map<string, Triangle2D[]>();
  const regionList: TributaryRegion[] = [];

  for (let i = 0; i + 1 < supportLines.length; i++) {
    const leftLine = supportLines[i];
    const rightLine = supportLines[i + 1];
    const spanLen = rightLine.s - leftLine.s;
    if (spanLen <= tol) continue;

    const fullBand = clipBand(input.loadedTriangles, leftLine.s, rightLine.s);
    if (!fullBand.length) continue;

    // For each member pair spanning this bay, intersect along perpDir coverage
    const sMid = 0.5 * (leftLine.s + rightLine.s);
    const leftHalf = clipBand(fullBand, leftLine.s, sMid);
    const rightHalf = clipBand(fullBand, sMid, rightLine.s);

    // Clip each half against actual member longitudinal extents along perpDir
    const clipToMembers = (halfTris: readonly Triangle2D[], members: readonly SupportingMemberRef[]) => {
      let remaining = [...halfTris];
      for (const m of members) {
        const u0 = Math.min(dot2(m.startLocal, perpDir), dot2(m.endLocal, perpDir));
        const u1 = Math.max(dot2(m.startLocal, perpDir), dot2(m.endLocal, perpDir));
        const mTris = clipTrianglesByHalfPlane(
          clipTrianglesByHalfPlane(remaining, perpDir[0], perpDir[1], -u0, tol * 0.1),
          -perpDir[0], -perpDir[1], u1, tol * 0.1,
        );
        if (mTris.length) {
          const existing = memberTriangles.get(m.memberId) ?? [];
          existing.push(...mTris);
          memberTriangles.set(m.memberId, existing);
          remaining = subtractTriangleSets(remaining, mTris, tol * 0.1);
        }
      }
      if (remaining.length) unassignedTriangles.push(...remaining);
    };

    clipToMembers(leftHalf, leftLine.members);
    clipToMembers(rightHalf, rightLine.members);

    // Pair primary spans for exact lever-arm projection (when single member per line or overlapping perp interval)
    for (const lm of leftLine.members) {
      const lu0 = Math.min(dot2(lm.startLocal, perpDir), dot2(lm.endLocal, perpDir));
      const lu1 = Math.max(dot2(lm.startLocal, perpDir), dot2(lm.endLocal, perpDir));
      for (const rm of rightLine.members) {
        const ru0 = Math.min(dot2(rm.startLocal, perpDir), dot2(rm.endLocal, perpDir));
        const ru1 = Math.max(dot2(rm.startLocal, perpDir), dot2(rm.endLocal, perpDir));
        const u0 = Math.max(lu0, ru0);
        const u1 = Math.min(lu1, ru1);
        if (u1 - u0 <= tol) continue;
        const bayTris = clipTrianglesByHalfPlane(
          clipTrianglesByHalfPlane(fullBand, perpDir[0], perpDir[1], -u0, tol * 0.1),
          -perpDir[0], -perpDir[1], u1, tol * 0.1,
        );
        if (bayTris.length) {
          bands.push({
            leftSupport: lm,
            rightSupport: rm,
            sLeft: leftLine.s,
            sRight: rightLine.s,
            spanLengthM: spanLen,
            bandTriangles: bayTris,
          });
        }
      }
    }
  }

  let regIndex = 0;
  for (const [memberId, tris] of memberTriangles) {
    const integrated = integratePressureOverTriangles(tris, input.frame, input.evalPressureGlobal, input.referenceOrigin);
    if (integrated.areaM2 <= input.policy.areaAbsoluteM2) continue;
    const poly = boundaryPolygonFromTriangles(tris, tol);
    regionList.push({
      id: makeRegionId(input.surfaceId, input.loadId, memberId, regIndex++),
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      receiverMemberId: memberId,
      kind: "tributary",
      polygonLocal: poly,
      trianglesLocal: tris,
      areaM2: integrated.areaM2,
      centroidLocal: integrated.centroidLocal,
      centroidGlobal: integrated.centroidGlobal,
      resultant: integrated.resultant,
      method: "one-way",
      shapeKind: classifyShapeKind(poly, 1e-3),
    });
  }

  const unassignedInt = integratePressureOverTriangles(unassignedTriangles, input.frame, input.evalPressureGlobal, input.referenceOrigin);
  if (unassignedInt.areaM2 > input.policy.areaAbsoluteM2) {
    const poly = boundaryPolygonFromTriangles(unassignedTriangles, tol);
    regionList.push({
      id: makeRegionId(input.surfaceId, input.loadId, null, regIndex++),
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      receiverMemberId: null,
      kind: "unassigned",
      polygonLocal: poly,
      trianglesLocal: unassignedTriangles,
      areaM2: unassignedInt.areaM2,
      centroidLocal: unassignedInt.centroidLocal,
      centroidGlobal: unassignedInt.centroidGlobal,
      resultant: unassignedInt.resultant,
      method: "one-way",
      shapeKind: classifyShapeKind(poly, 1e-3),
    });
  }

  return {
    spanDir,
    perpDir,
    bands,
    tributaryRegions: regionList,
    unassignedTriangles,
    diagnostics,
  };
}

/**
 * Validates whether a planar surface outer loop is a true rectangle with confirmed
 * supporting members along all 4 perimeter edges (prerequisite for LTR-09 45° tributary).
 */
export function detectRectangularPanelWithPerimeterSupports(
  outerCCW: readonly Point2[],
  supports: readonly SupportingMemberRef[],
  policy: LoadTransferTolerancePolicy,
): TwoWayRectangleGeometry | undefined {
  if (outerCCW.length !== 4) return undefined;
  const [p0, p1, p2, p3] = outerCCW;
  const e01: Point2 = [p1[0] - p0[0], p1[1] - p0[1]];
  const e12: Point2 = [p2[0] - p1[0], p2[1] - p1[1]];
  const e23: Point2 = [p3[0] - p2[0], p3[1] - p2[1]];
  const e30: Point2 = [p0[0] - p3[0], p0[1] - p3[1]];

  const lu = Math.hypot(e01[0], e01[1]);
  const lv = Math.hypot(e12[0], e12[1]);
  const lu2 = Math.hypot(e23[0], e23[1]);
  const lv2 = Math.hypot(e30[0], e30[1]);
  const tol = scaleAwareGeometricTolerance(policy, Math.max(lu, lv, 1));

  if (lu <= tol || lv <= tol) return undefined;
  if (Math.abs(lu - lu2) > tol * 10 || Math.abs(lv - lv2) > tol * 10) return undefined;

  const uAxis: Point2 = [e01[0] / lu, e01[1] / lu];
  const vAxis: Point2 = [e12[0] / lv, e12[1] / lv];
  // Must be orthogonal and right-handed CCW: u · v ≈ 0 and u × v ≈ +1
  if (Math.abs(dot2(uAxis, vAxis)) > policy.angleRad * 10) return undefined;
  if (Math.abs(cross2([0, 0], uAxis, vAxis) - 1) > policy.angleRad * 10) return undefined;

  const matchEdge = (a: Point2, b: Point2): SupportingMemberRef | undefined => {
    const edgeLen = dist2(a, b);
    return supports.find((sup) => {
      const d1 = dist2(sup.startLocal, a) <= tol * 10 && dist2(sup.endLocal, b) <= tol * 10;
      const d2 = dist2(sup.startLocal, b) <= tol * 10 && dist2(sup.endLocal, a) <= tol * 10;
      return (d1 || d2) && Math.abs(sup.lengthM - edgeLen) <= tol * 10;
    });
  };

  const bottom = matchEdge(p0, p1);
  const right = matchEdge(p1, p2);
  const top = matchEdge(p2, p3);
  const left = matchEdge(p3, p0);
  if (!bottom || !right || !top || !left) return undefined;

  // Ensure 4 distinct supporting members
  if (new Set([bottom.memberId, right.memberId, top.memberId, left.memberId]).size !== 4) return undefined;

  return { origin: p0, uAxis, vAxis, lu, lv, edgeSupports: { bottom, right, top, left } };
}

/**
 * Builds the conventional 45-degree two-way tributary partition for a validated rectangular
 * planar panel with 4 perimeter supports (LTR-09), clipped against the actual loaded domain
 * (respecting openings and regional loads). Never extrapolates to concave/irregular panels.
 */
export function buildTwoWay45TributaryPartition(input: {
  readonly surfaceId: string;
  readonly loadId: string;
  readonly frame: Frame;
  readonly outerCCW: readonly Point2[];
  readonly loadedTriangles: readonly Triangle2D[];
  readonly evalPressureGlobal: (local: Point2) => Vector;
  readonly referenceOrigin: Vector;
  readonly supports: readonly SupportingMemberRef[];
  readonly policy: LoadTransferTolerancePolicy;
}): TwoWayPartitionResult {
  const diagnostics: LoadTransferDiagnostic[] = [];
  const rect = detectRectangularPanelWithPerimeterSupports(input.outerCCW, input.supports, input.policy);
  if (!rect) {
    diagnostics.push({
      code: "ltr-unsupported-two-way-geometry",
      severity: "error",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Approximate 45-degree two-way tributary distribution requires a rectangular planar panel with four confirmed perimeter supporting members.",
    });
    const unassignedInt = integratePressureOverTriangles(input.loadedTriangles, input.frame, input.evalPressureGlobal, input.referenceOrigin);
    const tol = scaleAwareGeometricTolerance(input.policy, 10);
    return {
      valid: false,
      tributaryRegions: [{
        id: makeRegionId(input.surfaceId, input.loadId, null, 0),
        surfaceId: input.surfaceId,
        loadId: input.loadId,
        receiverMemberId: null,
        kind: "unassigned",
        polygonLocal: boundaryPolygonFromTriangles(input.loadedTriangles, tol),
        trianglesLocal: input.loadedTriangles,
        areaM2: unassignedInt.areaM2,
        centroidLocal: unassignedInt.centroidLocal,
        centroidGlobal: unassignedInt.centroidGlobal,
        resultant: unassignedInt.resultant,
        method: "two-way-tributary",
      }],
      unassignedTriangles: input.loadedTriangles,
      diagnostics,
    };
  }

  const { origin, uAxis, vAxis, lu, lv, edgeSupports } = rect;
  const tol = scaleAwareGeometricTolerance(input.policy, Math.max(lu, lv));
  const pt = (u: number, v: number): Point2 => [
    origin[0] + uAxis[0] * u + vAxis[0] * v,
    origin[1] + uAxis[1] * u + vAxis[1] * v,
  ];

  // Construct exact 45-degree tributary polygons in CCW order:
  // If lu >= lv: ridge is horizontal at v = lv/2 from u = lv/2 to u = lu - lv/2
  //   bottom & top are trapezoids (or triangles if lu == lv); left & right are triangles
  // If lv > lu: ridge is vertical at u = lu/2 from v = lu/2 to v = lv - lu/2
  //   left & right are trapezoids; bottom & top are triangles
  let bottomPoly: Point2[];
  let rightPoly: Point2[];
  let topPoly: Point2[];
  let leftPoly: Point2[];

  if (Math.abs(lu - lv) <= tol) {
    const c = pt(lu / 2, lv / 2);
    bottomPoly = [pt(0, 0), pt(lu, 0), c];
    rightPoly = [pt(lu, 0), pt(lu, lv), c];
    topPoly = [pt(lu, lv), pt(0, lv), c];
    leftPoly = [pt(0, lv), pt(0, 0), c];
  } else if (lu > lv) {
    const h = lv / 2;
    const r1 = pt(h, h);
    const r2 = pt(lu - h, h);
    bottomPoly = [pt(0, 0), pt(lu, 0), r2, r1];
    rightPoly = [pt(lu, 0), pt(lu, lv), r2];
    topPoly = [pt(lu, lv), pt(0, lv), r1, r2];
    leftPoly = [pt(0, lv), pt(0, 0), r1];
  } else {
    const h = lu / 2;
    const r1 = pt(h, h);
    const r2 = pt(h, lv - h);
    bottomPoly = [pt(0, 0), pt(lu, 0), r1];
    rightPoly = [pt(lu, 0), pt(lu, lv), r2, r1];
    topPoly = [pt(lu, lv), pt(0, lv), r2];
    leftPoly = [pt(0, lv), pt(0, 0), r1, r2];
  }

  const rawQuads: readonly { sup: SupportingMemberRef; poly: Point2[] }[] = [
    { sup: edgeSupports.bottom, poly: bottomPoly },
    { sup: edgeSupports.right, poly: rightPoly },
    { sup: edgeSupports.top, poly: topPoly },
    { sup: edgeSupports.left, poly: leftPoly },
  ];

  const tributaryRegions: TributaryRegion[] = [];
  let assignedTris: Triangle2D[] = [];
  let regIdx = 0;

  for (const { sup, poly } of rawQuads) {
    const quadTris = fanTriangulateConvex(poly, input.policy.areaAbsoluteM2 * 0.01);
    const clippedTris = intersectTriangleSets(input.loadedTriangles, quadTris, tol * 0.1);
    if (!clippedTris.length) continue;
    const integrated = integratePressureOverTriangles(clippedTris, input.frame, input.evalPressureGlobal, input.referenceOrigin);
    if (integrated.areaM2 <= input.policy.areaAbsoluteM2) continue;
    assignedTris = [...assignedTris, ...clippedTris];
    const boundary = boundaryPolygonFromTriangles(clippedTris, tol);
    tributaryRegions.push({
      id: makeRegionId(input.surfaceId, input.loadId, sup.memberId, regIdx++),
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      receiverMemberId: sup.memberId,
      kind: "tributary",
      polygonLocal: boundary.length >= 3 ? boundary : poly,
      trianglesLocal: clippedTris,
      areaM2: integrated.areaM2,
      centroidLocal: integrated.centroidLocal,
      centroidGlobal: integrated.centroidGlobal,
      resultant: integrated.resultant,
      method: "two-way-tributary",
      shapeKind: classifyShapeKind(boundary.length >= 3 ? boundary : poly, 1e-3),
    });
  }

  const unassignedTriangles = subtractTriangleSets(input.loadedTriangles, assignedTris, tol * 0.1);
  const unassignedInt = integratePressureOverTriangles(unassignedTriangles, input.frame, input.evalPressureGlobal, input.referenceOrigin);
  if (unassignedInt.areaM2 > input.policy.areaAbsoluteM2) {
    const poly = boundaryPolygonFromTriangles(unassignedTriangles, tol);
    tributaryRegions.push({
      id: makeRegionId(input.surfaceId, input.loadId, null, regIdx++),
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      receiverMemberId: null,
      kind: "unassigned",
      polygonLocal: poly,
      trianglesLocal: unassignedTriangles,
      areaM2: unassignedInt.areaM2,
      centroidLocal: unassignedInt.centroidLocal,
      centroidGlobal: unassignedInt.centroidGlobal,
      resultant: unassignedInt.resultant,
      method: "two-way-tributary",
    });
  }

  diagnostics.push({
    code: "ltr-two-way-approximation",
    severity: "info",
    surfaceId: input.surfaceId,
    loadId: input.loadId,
    message: "Two-way 45-degree tributary method is a geometric approximation for rectangular slabs, not an elastic plate bending solution.",
    metrics: { aspectRatio: Number((Math.max(lu, lv) / Math.min(lu, lv)).toFixed(4)) },
  });

  return {
    valid: true,
    rectangle: rect,
    tributaryRegions,
    unassignedTriangles,
    diagnostics,
  };
}

/**
 * Checks pairwise geometric overlap area among assigned tributary regions (LTR-07 / LTR-13).
 */
export function computeTributaryOverlapArea(
  regions: readonly TributaryRegion[],
  tol: number,
): number {
  const assigned = regions.filter((r) => r.kind === "tributary");
  let overlap = 0;
  for (let i = 0; i < assigned.length; i++) {
    for (let j = i + 1; j < assigned.length; j++) {
      const inter = intersectTriangleSets(assigned[i].trianglesLocal, assigned[j].trianglesLocal, tol);
      for (const t of inter) overlap += Math.max(0, triangleSignedArea(t));
    }
  }
  return overlap;
}
