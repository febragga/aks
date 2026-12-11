import {
  distance,
  dot,
  finiteVector,
  lerp,
  normalized,
  segmentSegmentClosestPoints,
  subtract,
} from "../geometry.ts";
import type { StructuralMember, StructuralModel, Vector } from "../model.ts";
import { stableHash } from "../validation/fingerprint.ts";
import { DEFAULT_VALIDATION_TOLERANCES, type ValidationTolerance } from "../validation/tolerances.ts";
import type { IntersectionClass, IntersectionGeometryKind, IntersectionRecord } from "./types.ts";

interface IndexedMemberSeg {
  readonly member: StructuralMember;
  readonly start: Vector;
  readonly end: Vector;
  readonly lengthM: number;
  readonly dir: Vector;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

function segment2DDistanceXY(a0: Vector, a1: Vector, b0: Vector, b1: Vector): number {
  const res = segmentSegmentClosestPoints(
    [a0[0], a0[1], 0],
    [a1[0], a1[1], 0],
    [b0[0], b0[1], 0],
    [b1[0], b1[1], 0],
  );
  return res.separationM;
}

/**
 * CON-05 — True 3D spatial-hash intersection detection and classification.
 * Distinguishes:
 * - End–end, end–interior, interior–interior 3D intersections
 * - Collinear partial & full overlaps
 * - Near-disconnected bars within proximity band
 * - Apparent XY plan crossings at different Z elevations (explicitly NOT auto-connected!)
 */
export function detectStructuralIntersections(
  model: StructuralModel,
  tolerances: ValidationTolerance = DEFAULT_VALIDATION_TOLERANCES,
  options?: {
    readonly includeApparentXYCrossings?: boolean;
    readonly nearDisconnectedFactor?: number;
  },
): readonly IntersectionRecord[] {
  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const segs: IndexedMemberSeg[] = [];

  for (const member of model.members) {
    const a = nodeById.get(member.startNodeId);
    const b = nodeById.get(member.endNodeId);
    if (!a || !b || !finiteVector(a.position) || !finiteVector(b.position)) continue;
    const lengthM = distance(a.position, b.position);
    if (lengthM <= tolerances.zeroLengthMemberM) continue;
    const dir = normalized(subtract(b.position, a.position));
    if (!dir) continue;
    segs.push({
      member,
      start: a.position,
      end: b.position,
      lengthM,
      dir,
      minX: Math.min(a.position[0], b.position[0]),
      maxX: Math.max(a.position[0], b.position[0]),
      minY: Math.min(a.position[1], b.position[1]),
      maxY: Math.max(a.position[1], b.position[1]),
      minZ: Math.min(a.position[2], b.position[2]),
      maxZ: Math.max(a.position[2], b.position[2]),
    });
  }

  if (segs.length < 2) return [];
  segs.sort((a, b) => a.member.id.localeCompare(b.member.id));

  const intersectionTol = tolerances.intersectionDistanceM;
  const nearFactor = options?.nearDisconnectedFactor ?? 10;
  const nearTol = Math.max(intersectionTol * nearFactor, 0.02);
  const pad = nearTol;

  const lengths = segs.map((s) => s.lengthM).sort((a, b) => a - b);
  const medianLen = lengths[Math.floor(lengths.length / 2)] ?? 1;
  const cellSize = Math.max(medianLen, pad * 5, 0.25);

  const buckets3D = new Map<string, number[]>();
  const bucketsXY = options?.includeApparentXYCrossings ? new Map<string, number[]>() : null;
  const largeIndices: number[] = [];

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const x0 = Math.floor((s.minX - pad) / cellSize);
    const x1 = Math.floor((s.maxX + pad) / cellSize);
    const y0 = Math.floor((s.minY - pad) / cellSize);
    const y1 = Math.floor((s.maxY + pad) / cellSize);
    const z0 = Math.floor((s.minZ - pad) / cellSize);
    const z1 = Math.floor((s.maxZ + pad) / cellSize);
    const cells3D = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (cells3D > 256) {
      largeIndices.push(i);
    } else {
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) {
            const key = `${x},${y},${z}`;
            let list = buckets3D.get(key);
            if (!list) { list = []; buckets3D.set(key, list); }
            list.push(i);
          }
        }
      }
    }
    if (bucketsXY && (x1 - x0 + 1) * (y1 - y0 + 1) <= 128) {
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          const key = `${x},${y}`;
          let list = bucketsXY.get(key);
          if (!list) { list = []; bucketsXY.set(key, list); }
          list.push(i);
        }
      }
    }
  }

  const seenPairs = new Set<string>();
  const records: IntersectionRecord[] = [];
  const endParamEps = 1e-4;

  const evaluatePair = (i: number, j: number, xyOnlyCandidate = false) => {
    const aIdx = i < j ? i : j;
    const bIdx = i < j ? j : i;
    if (aIdx === bIdx) return;
    const key = `${aIdx}:${bIdx}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);

    const a = segs[aIdx];
    const b = segs[bIdx];

    // Quick AABB rejection
    if (a.maxX + pad < b.minX || b.maxX + pad < a.minX || a.maxY + pad < b.minY || b.maxY + pad < a.minY) return;
    const zSeparated = a.maxZ + pad < b.minZ || b.maxZ + pad < a.minZ;
    if (zSeparated && !xyOnlyCandidate && !options?.includeApparentXYCrossings) return;

    const sharedNode =
      a.member.startNodeId === b.member.startNodeId || a.member.startNodeId === b.member.endNodeId
        ? a.member.startNodeId
        : a.member.endNodeId === b.member.startNodeId || a.member.endNodeId === b.member.endNodeId
          ? a.member.endNodeId
          : undefined;
    const sameTwoNodes =
      (a.member.startNodeId === b.member.startNodeId && a.member.endNodeId === b.member.endNodeId) ||
      (a.member.startNodeId === b.member.endNodeId && a.member.endNodeId === b.member.startNodeId);

    const cosAngle = Math.min(1, Math.max(-1, dot(a.dir, b.dir)));
    const angleRad = Math.acos(Math.abs(cosAngle));
    const parallel = angleRad <= tolerances.angularToleranceRad;

    const closest = segmentSegmentClosestPoints(a.start, a.end, b.start, b.end);
    const dist3D = closest.separationM;
    const distXY = segment2DDistanceXY(a.start, a.end, b.start, b.end);
    const deltaZ = Math.abs(closest.pointOnA[2] - closest.pointOnB[2]);
    const midpoint = lerp(closest.pointOnA, closest.pointOnB, 0.5);

    const aAtEnd = closest.tA <= endParamEps || closest.tA >= 1 - endParamEps;
    const bAtEnd = closest.tB <= endParamEps || closest.tB >= 1 - endParamEps;

    // 1. Check collinear / overlapping members
    if (parallel && dist3D <= tolerances.overlapDistanceM) {
      const b0Proj = dot(subtract(b.start, a.start), a.dir);
      const b1Proj = dot(subtract(b.end, a.start), a.dir);
      const lo = Math.max(0, Math.min(b0Proj, b1Proj));
      const hi = Math.min(a.lengthM, Math.max(b0Proj, b1Proj));
      const overlap = hi - lo;
      if (overlap > tolerances.zeroLengthMemberM) {
        const isFull = sameTwoNodes || (Math.abs(overlap - a.lengthM) <= tolerances.coincidentNodeM && Math.abs(overlap - b.lengthM) <= tolerances.coincidentNodeM);
        const geometryKind: IntersectionGeometryKind = isFull ? "full-overlap" : "collinear-overlap";
        const classification: IntersectionClass = "geometric-overlap";
        records.push({
          id: `ix:${stableHash(JSON.stringify([a.member.id, b.member.id, geometryKind]))}`,
          classification,
          geometryKind,
          memberAId: a.member.id,
          memberBId: b.member.id,
          pointA: closest.pointOnA,
          pointB: closest.pointOnB,
          midpoint,
          distance3DM: dist3D,
          distanceXYM: distXY,
          elevationDeltaZM: deltaZ,
          paramA: closest.tA,
          paramB: closest.tB,
          overlapLengthM: overlap,
          angleRad,
          existingSharedNodeId: sharedNode,
          canConnectAtomically: false,
        });
        return;
      }
    }

    // 2. Shared node (connected end-end) -> no disconnected issue unless collinear overlap (handled above)
    if (sharedNode) return;

    // 3. True 3D intersection within intersectionToleranceM
    if (dist3D <= intersectionTol) {
      const geometryKind: IntersectionGeometryKind =
        aAtEnd && bAtEnd ? "end-end" : aAtEnd || bAtEnd ? "end-interior" : "interior-interior";
      const classification: IntersectionClass =
        geometryKind === "end-end" ? "coincident-disconnected" : "potential-connection";
      records.push({
        id: `ix:${stableHash(JSON.stringify([a.member.id, b.member.id, geometryKind]))}`,
        classification,
        geometryKind,
        memberAId: a.member.id,
        memberBId: b.member.id,
        pointA: closest.pointOnA,
        pointB: closest.pointOnB,
        midpoint,
        distance3DM: dist3D,
        distanceXYM: distXY,
        elevationDeltaZM: deltaZ,
        paramA: closest.tA,
        paramB: closest.tB,
        angleRad,
        canConnectAtomically: geometryKind !== "end-end",
      });
      return;
    }

    // 4. Near-disconnected (within proximity band nearTol)
    if (dist3D <= nearTol) {
      records.push({
        id: `ix:${stableHash(JSON.stringify([a.member.id, b.member.id, "near-disconnected"]))}`,
        classification: "ambiguous",
        geometryKind: "near-disconnected",
        memberAId: a.member.id,
        memberBId: b.member.id,
        pointA: closest.pointOnA,
        pointB: closest.pointOnB,
        midpoint,
        distance3DM: dist3D,
        distanceXYM: distXY,
        elevationDeltaZM: deltaZ,
        paramA: closest.tA,
        paramB: closest.tB,
        angleRad,
        canConnectAtomically: false,
      });
      return;
    }

    // 5. Apparent XY crossing at different elevations (different planes)
    if (options?.includeApparentXYCrossings && distXY <= intersectionTol && deltaZ > nearTol) {
      records.push({
        id: `ix:${stableHash(JSON.stringify([a.member.id, b.member.id, "apparent-xy-crossing"]))}`,
        classification: "intentional-separation",
        geometryKind: parallel ? "different-planes" : "apparent-xy-crossing",
        memberAId: a.member.id,
        memberBId: b.member.id,
        pointA: closest.pointOnA,
        pointB: closest.pointOnB,
        midpoint,
        distance3DM: dist3D,
        distanceXYM: distXY,
        elevationDeltaZM: deltaZ,
        paramA: closest.tA,
        paramB: closest.tB,
        angleRad,
        canConnectAtomically: false,
      });
    }
  };

  for (const list of buckets3D.values()) {
    const cap = Math.min(list.length, 128);
    for (let x = 0; x < cap; x++) {
      for (let y = x + 1; y < cap; y++) {
        evaluatePair(list[x], list[y], false);
      }
    }
  }
  for (const large of largeIndices) {
    for (let other = 0; other < segs.length; other++) {
      if (other !== large) evaluatePair(large, other, false);
    }
  }
  if (bucketsXY) {
    for (const list of bucketsXY.values()) {
      const cap = Math.min(list.length, 64);
      for (let x = 0; x < cap; x++) {
        for (let y = x + 1; y < cap; y++) {
          evaluatePair(list[x], list[y], true);
        }
      }
    }
  }

  return records.sort((a, b) => a.id.localeCompare(b.id));
}
