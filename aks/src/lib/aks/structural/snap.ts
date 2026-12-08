import {
  add,
  cleanZero,
  distance,
  dot,
  lerp,
  magnitude,
  normalized,
  projectPointOnSegment,
  scale,
  segmentSegmentClosestPoints,
  subtract,
} from "./geometry.ts";
import {
  cplaneLocalToGlobal,
  globalToCPlaneLocal,
  projectPointOntoCPlane,
  snapGlobalPointToCPlaneGrid,
  type ConstructionPlane,
} from "./cplane.ts";
import {
  geometryToleranceM,
  type StructuralGridSettings,
  type StructuralModel,
  type Vector,
} from "./model.ts";
import type { IncrementalStructuralIndex } from "./spatial-index.ts";

export type StructuralSnapMode =
  | "node"
  | "endpoint"
  | "midpoint"
  | "intersection"
  | "nearest"
  | "perpendicular"
  | "grid"
  | "origin";

export type ConnectivityPolicy = "connect-existing" | "independent-node" | "split-and-connect";

export type AxisLock = "none" | "x" | "y" | "z" | "u" | "v" | "n";

export interface StructuralSnapSettings {
  readonly enabled: boolean;
  readonly modes: readonly StructuralSnapMode[];
  readonly pixelTolerance: number;
  readonly modelToleranceM: number;
  readonly ortho: boolean;
  readonly polar: boolean;
  readonly polarIncrementDeg: number;
  readonly axisLock: AxisLock;
  readonly planeLock: boolean;
  readonly connectivityPolicy: ConnectivityPolicy;
}

export const defaultSnapSettings: StructuralSnapSettings = {
  enabled: true,
  modes: ["node", "endpoint", "midpoint", "intersection", "perpendicular", "nearest", "grid", "origin"],
  pixelTolerance: 14,
  modelToleranceM: 0.35,
  ortho: false,
  polar: false,
  polarIncrementDeg: 45,
  axisLock: "none",
  planeLock: false,
  connectivityPolicy: "connect-existing",
};

export interface ScreenProjection {
  readonly project: (point: Vector) => readonly [number, number] | null;
  readonly cursorPx: readonly [number, number];
}

export interface SnapCandidate {
  readonly mode: StructuralSnapMode;
  readonly point: Vector;
  readonly entityId?: string;
  readonly secondaryEntityId?: string;
  readonly parameterT?: number;
  readonly screenDistancePx?: number;
  readonly modelDistanceM: number;
  readonly priority: number;
}

export interface ResolvedPoint {
  readonly point: Vector;
  readonly rawPoint: Vector;
  readonly snap: SnapCandidate | null;
  readonly constraintApplied: "none" | "ortho" | "polar" | "axis-lock" | "plane-lock" | "direction-lock";
  readonly constraintAxis?: Vector;
  readonly apparentCrossingRejected?: boolean;
  readonly connectivityHint: {
    readonly policy: ConnectivityPolicy;
    readonly existingNodeId?: string;
    readonly splitMemberId?: string;
    readonly splitParameterT?: number;
  };
}

const MODE_PRIORITY: Record<StructuralSnapMode, number> = {
  node: 1,
  endpoint: 1,
  origin: 2,
  intersection: 3,
  midpoint: 4,
  perpendicular: 5,
  nearest: 6,
  grid: 7,
};

function resolveAxisVector(lock: AxisLock, cplane: ConstructionPlane): Vector | undefined {
  switch (lock) {
    case "x": return [1, 0, 0];
    case "y": return [0, 1, 0];
    case "z": return [0, 0, 1];
    case "u": return cplane.u;
    case "v": return cplane.v;
    case "n": return cplane.normal;
    default: return undefined;
  }
}

export function applyDirectionConstraints(
  rawPoint: Vector,
  anchor: Vector | undefined,
  cplane: ConstructionPlane,
  settings: Pick<StructuralSnapSettings, "ortho" | "polar" | "polarIncrementDeg" | "axisLock" | "planeLock">,
  lockedDirection?: { readonly unit: Vector; readonly distanceM?: number }
): {
  point: Vector;
  applied: ResolvedPoint["constraintApplied"];
  axis?: Vector;
} {
  let point = rawPoint;
  let applied: ResolvedPoint["constraintApplied"] = "none";
  let axis: Vector | undefined;

  if (anchor && lockedDirection) {
    const unit = normalized(lockedDirection.unit);
    if (unit) {
      const dist =
        lockedDirection.distanceM !== undefined && Number.isFinite(lockedDirection.distanceM)
          ? lockedDirection.distanceM
          : dot(subtract(point, anchor), unit);
      return {
        point: cleanZero(add(anchor, scale(unit, dist))),
        applied: "direction-lock",
        axis: unit,
      };
    }
  }

  if (settings.planeLock) {
    point = projectPointOntoCPlane(cplane, point);
    applied = "plane-lock";
  }

  if (!anchor) {
    return { point: cleanZero(point), applied, axis };
  }

  const lockedAxis = resolveAxisVector(settings.axisLock, cplane);
  if (lockedAxis) {
    const delta = subtract(point, anchor);
    const proj = dot(delta, lockedAxis);
    return {
      point: cleanZero(add(anchor, scale(lockedAxis, proj))),
      applied: "axis-lock",
      axis: lockedAxis,
    };
  }

  if (settings.ortho) {
    const delta = subtract(point, anchor);
    const du = dot(delta, cplane.u);
    const dv = dot(delta, cplane.v);
    const dn = settings.planeLock ? 0 : dot(delta, cplane.normal);
    const au = Math.abs(du);
    const av = Math.abs(dv);
    const an = Math.abs(dn);
    if (au >= av && au >= an) {
      return { point: cleanZero(add(anchor, scale(cplane.u, du))), applied: "ortho", axis: cplane.u };
    }
    if (av >= au && av >= an) {
      return { point: cleanZero(add(anchor, scale(cplane.v, dv))), applied: "ortho", axis: cplane.v };
    }
    return { point: cleanZero(add(anchor, scale(cplane.normal, dn))), applied: "ortho", axis: cplane.normal };
  }

  if (settings.polar && settings.polarIncrementDeg > 0) {
    const localAnchor = globalToCPlaneLocal(cplane, anchor);
    const localPoint = globalToCPlaneLocal(cplane, point);
    const du = localPoint[0] - localAnchor[0];
    const dv = localPoint[1] - localAnchor[1];
    const radius = Math.hypot(du, dv);
    if (radius > 1e-6) {
      const stepRad = (settings.polarIncrementDeg * Math.PI) / 180;
      const angle = Math.atan2(dv, du);
      const snappedAngle = Math.round(angle / stepRad) * stepRad;
      const angularTol = (6 * Math.PI) / 180;
      if (Math.abs(angle - snappedAngle) <= angularTol) {
        const su = Math.cos(snappedAngle);
        const sv = Math.sin(snappedAngle);
        const snappedLocal: Vector = [
          localAnchor[0] + su * radius,
          localAnchor[1] + sv * radius,
          settings.planeLock ? 0 : localPoint[2],
        ];
        const dirGlobal = normalized(add(scale(cplane.u, su), scale(cplane.v, sv)));
        return {
          point: cplaneLocalToGlobal(cplane, snappedLocal),
          applied: "polar",
          axis: dirGlobal,
        };
      }
    }
  }

  return { point: cleanZero(point), applied, axis };
}

export function resolveStructuralPoint(params: {
  readonly model: StructuralModel;
  readonly rawPoint: Vector;
  readonly cplane: ConstructionPlane;
  readonly grid: StructuralGridSettings;
  readonly settings: StructuralSnapSettings;
  readonly index?: IncrementalStructuralIndex;
  readonly anchor?: Vector;
  readonly screen?: ScreenProjection;
  readonly lockedDirection?: { readonly unit: Vector; readonly distanceM?: number };
  readonly toleranceM?: number;
}): ResolvedPoint {
  const {
    model,
    rawPoint,
    cplane,
    grid,
    settings,
    index,
    anchor,
    screen,
    lockedDirection,
    toleranceM = geometryToleranceM,
  } = params;

  const modes = new Set(settings.enabled ? settings.modes : []);
  const candidates: SnapCandidate[] = [];
  let apparentCrossingRejected = false;

  const evaluateDistance = (pt: Vector): { within: boolean; screenDistancePx?: number; modelDistanceM: number } => {
    const modelDistanceM = distance(pt, rawPoint);
    if (screen) {
      const projected = screen.project(pt);
      if (!projected) return { within: false, modelDistanceM };
      const px = Math.hypot(projected[0] - screen.cursorPx[0], projected[1] - screen.cursorPx[1]);
      return { within: px <= settings.pixelTolerance, screenDistancePx: px, modelDistanceM };
    }
    return { within: modelDistanceM <= settings.modelToleranceM, modelDistanceM };
  };

  if (settings.enabled) {
    const searchRadius = Math.max(settings.modelToleranceM * 3, 2);
    const nearbyNodes = index && !screen ? index.queryNodesNear(rawPoint, searchRadius) : model.nodes;
    const nodeById = index ? index.nodes : new Map(model.nodes.map((n) => [n.id, n]));
    const nearbyMembers = index && !screen ? index.queryMembersNear(rawPoint, searchRadius) : model.members;

    // 1. Origin snap
    if (modes.has("origin")) {
      const origin = cplane.origin;
      const d = evaluateDistance(origin);
      if (d.within) {
        candidates.push({
          mode: "origin",
          point: cleanZero(origin),
          screenDistancePx: d.screenDistancePx,
          modelDistanceM: d.modelDistanceM,
          priority: MODE_PRIORITY.origin,
        });
      }
    }

    // 2. Node / Endpoint snaps
    if (modes.has("node") || modes.has("endpoint")) {
      for (const node of nearbyNodes) {
        const d = evaluateDistance(node.position);
        if (d.within) {
          candidates.push({
            mode: modes.has("node") ? "node" : "endpoint",
            point: cleanZero(node.position),
            entityId: node.id,
            screenDistancePx: d.screenDistancePx,
            modelDistanceM: d.modelDistanceM,
            priority: MODE_PRIORITY.node,
          });
        }
      }
    }

    // 3. Midpoint, Perpendicular, Nearest on members
    const checkMid = modes.has("midpoint");
    const checkPerp = modes.has("perpendicular") && Boolean(anchor);
    const checkNearest = modes.has("nearest");

    if (checkMid || checkPerp || checkNearest) {
      for (const member of nearbyMembers) {
        const start = nodeById.get(member.startNodeId);
        const end = nodeById.get(member.endNodeId);
        if (!start || !end) continue;

        if (checkMid) {
          const mid = lerp(start.position, end.position, 0.5);
          const d = evaluateDistance(mid);
          if (d.within) {
            candidates.push({
              mode: "midpoint",
              point: cleanZero(mid),
              entityId: member.id,
              parameterT: 0.5,
              screenDistancePx: d.screenDistancePx,
              modelDistanceM: d.modelDistanceM,
              priority: MODE_PRIORITY.midpoint,
            });
          }
        }

        if (checkPerp && anchor) {
          const proj = projectPointOnSegment(anchor, start.position, end.position);
          if (proj.t > 1e-6 && proj.t < 1 - 1e-6 && proj.distanceM > toleranceM) {
            const d = evaluateDistance(proj.point);
            if (d.within) {
              candidates.push({
                mode: "perpendicular",
                point: cleanZero(proj.point),
                entityId: member.id,
                parameterT: proj.clampedT,
                screenDistancePx: d.screenDistancePx,
                modelDistanceM: d.modelDistanceM,
                priority: MODE_PRIORITY.perpendicular,
              });
            }
          }
        }

        if (checkNearest) {
          const proj = projectPointOnSegment(rawPoint, start.position, end.position);
          const d = evaluateDistance(proj.point);
          if (d.within) {
            candidates.push({
              mode: "nearest",
              point: cleanZero(proj.point),
              entityId: member.id,
              parameterT: proj.clampedT,
              screenDistancePx: d.screenDistancePx,
              modelDistanceM: d.modelDistanceM,
              priority: MODE_PRIORITY.nearest,
            });
          }
        }
      }
    }

    // 4. True 3D Segment-Segment Intersection (strictly rejects skew / projected crossings)
    if (modes.has("intersection")) {
      const capped = nearbyMembers.slice(0, 64);
      for (let i = 0; i < capped.length; i++) {
        const mA = capped[i];
        const a1 = nodeById.get(mA.startNodeId);
        const a2 = nodeById.get(mA.endNodeId);
        if (!a1 || !a2) continue;
        for (let j = i + 1; j < capped.length; j++) {
          const mB = capped[j];
          // Skip pairs that only share an endpoint node (already handled by node snap)
          if (
            mA.startNodeId === mB.startNodeId ||
            mA.startNodeId === mB.endNodeId ||
            mA.endNodeId === mB.startNodeId ||
            mA.endNodeId === mB.endNodeId
          ) {
            continue;
          }
          const b1 = nodeById.get(mB.startNodeId);
          const b2 = nodeById.get(mB.endNodeId);
          if (!b1 || !b2) continue;
          const res = segmentSegmentClosestPoints(a1.position, a2.position, b1.position, b2.position, toleranceM);
          if (res.intersects && res.point) {
            const d = evaluateDistance(res.point);
            if (d.within) {
              candidates.push({
                mode: "intersection",
                point: cleanZero(res.point),
                entityId: mA.id,
                secondaryEntityId: mB.id,
                parameterT: res.tA,
                screenDistancePx: d.screenDistancePx,
                modelDistanceM: d.modelDistanceM,
                priority: MODE_PRIORITY.intersection,
              });
            }
          } else if (!res.parallel && res.separationM > Math.max(toleranceM, 1e-7)) {
            // Check whether both closest points project near cursor (apparent 2D crossing of skew 3D members)
            const dA = evaluateDistance(res.pointOnA);
            const dB = evaluateDistance(res.pointOnB);
            if (dA.within && dB.within) {
              apparentCrossingRejected = true;
            }
          }
        }
      }
    }

    // 5. Grid snap
    if (modes.has("grid") && grid.snapEnabled) {
      const gridPt = snapGlobalPointToCPlaneGrid(rawPoint, cplane, grid);
      const d = evaluateDistance(gridPt);
      if (d.within || !screen) {
        candidates.push({
          mode: "grid",
          point: cleanZero(gridPt),
          screenDistancePx: d.screenDistancePx,
          modelDistanceM: d.modelDistanceM,
          priority: MODE_PRIORITY.grid,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const da = a.screenDistancePx ?? a.modelDistanceM;
    const db = b.screenDistancePx ?? b.modelDistanceM;
    return da - db;
  });

  const bestSnap = candidates[0] ?? null;

  // Apply direction constraints if no exact entity snap overrides (except grid/nearest which yield to constraints)
  const hardEntitySnap =
    bestSnap &&
    (bestSnap.mode === "node" ||
      bestSnap.mode === "endpoint" ||
      bestSnap.mode === "midpoint" ||
      bestSnap.mode === "intersection" ||
      bestSnap.mode === "origin");

  let finalPoint = bestSnap ? bestSnap.point : rawPoint;
  let constraintApplied: ResolvedPoint["constraintApplied"] = "none";
  let constraintAxis: Vector | undefined;

  if (!hardEntitySnap || lockedDirection || settings.axisLock !== "none") {
    const constrained = applyDirectionConstraints(
      bestSnap ? bestSnap.point : rawPoint,
      anchor,
      cplane,
      settings,
      lockedDirection
    );
    finalPoint = constrained.point;
    constraintApplied = constrained.applied;
    constraintAxis = constrained.axis;
    // If grid snap is active and we constrained onto an axis/ortho line without hard entity snap, quantize along grid
    if (
      !hardEntitySnap &&
      !lockedDirection?.distanceM &&
      constraintApplied !== "none" &&
      modes.has("grid") &&
      grid.snapEnabled &&
      magnitude(subtract(finalPoint, rawPoint)) < settings.modelToleranceM * 4
    ) {
      const snappedGrid = snapGlobalPointToCPlaneGrid(finalPoint, cplane, grid);
      if (constraintApplied === "ortho" || constraintApplied === "plane-lock") {
        finalPoint = snappedGrid;
      }
    }
  }

  const connectivityHint: ResolvedPoint["connectivityHint"] = {
    policy: settings.connectivityPolicy,
    existingNodeId:
      bestSnap && (bestSnap.mode === "node" || bestSnap.mode === "endpoint") ? bestSnap.entityId : undefined,
    splitMemberId:
      bestSnap &&
      (bestSnap.mode === "midpoint" ||
        bestSnap.mode === "nearest" ||
        bestSnap.mode === "perpendicular" ||
        bestSnap.mode === "intersection")
        ? bestSnap.entityId
        : undefined,
    splitParameterT: bestSnap?.parameterT,
  };

  return {
    point: cleanZero(finalPoint),
    rawPoint: cleanZero(rawPoint),
    snap: bestSnap,
    constraintApplied,
    constraintAxis,
    apparentCrossingRejected: apparentCrossingRejected || undefined,
    connectivityHint,
  };
}
