import {
  add,
  cleanZero,
  distance,
  lerp,
  normalized,
  reflectPointAcrossPlane,
  rotatePointAroundAxis,
  subtract,
} from "./geometry.ts";
import type { ConstructionPlane } from "./cplane.ts";
import type { ModelerToolId } from "./command-bar.ts";
import { previewEntityTransform, type PolylinePointInput } from "./commands.ts";
import { previewGeneratedStructure, type GeneratorSpec } from "./generators.ts";
import type { StructuralModel, Vector } from "./model.ts";
import type { ResolvedPoint } from "./snap.ts";

export type InteractionPhase =
  | "Idle"
  | "Selecting"
  | "AwaitingFirstPoint"
  | "AwaitingSecondPoint"
  | "AwaitingReferencePoint"
  | "AwaitingNumericInput"
  | "Previewing"
  | "AwaitingConfirmation"
  | "Executing"
  | "Completed"
  | "Cancelled";

export interface PreviewOverlayData {
  readonly points: readonly Vector[];
  readonly segments: readonly [Vector, Vector][];
  readonly ghostPoints: readonly Vector[];
  readonly ghostSegments: readonly [Vector, Vector][];
  readonly guideLine?: readonly [Vector, Vector];
  readonly snapPoint?: Vector;
  readonly snapMode?: string;
  readonly dimensionLabel?: string;
}

export interface InteractionState {
  readonly tool: ModelerToolId;
  readonly phase: InteractionPhase;
  readonly anchorPoints: readonly PolylinePointInput[];
  readonly hoverPoint: ResolvedPoint | null;
  readonly lockedDirection?: { readonly unit: Vector };
  readonly repeatMode: boolean;
  readonly mirrorKeepOriginal: boolean;
  readonly rotateAngleDeg: number;
  readonly splitSegments: number;
  readonly generatorSpec: GeneratorSpec | null;
  readonly statusMessageKey: string;
}

export function createInitialInteractionState(): InteractionState {
  return {
    tool: "select",
    phase: "Idle",
    anchorPoints: [],
    hoverPoint: null,
    repeatMode: true,
    mirrorKeepOriginal: true,
    rotateAngleDeg: 90,
    splitSegments: 2,
    generatorSpec: null,
    statusMessageKey: "prompt.idle",
  };
}

export function startToolInteraction(
  current: InteractionState,
  tool: ModelerToolId,
  hasSelection: boolean
): InteractionState {
  if (tool === "select") {
    return {
      ...current,
      tool: "select",
      phase: "Idle",
      anchorPoints: [],
      hoverPoint: null,
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: "prompt.select",
    };
  }
  if (tool === "add-node") {
    return {
      ...current,
      tool,
      phase: "AwaitingFirstPoint",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: "prompt.addNode",
    };
  }
  if (tool === "add-member") {
    return {
      ...current,
      tool,
      phase: "AwaitingFirstPoint",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: "prompt.addMemberStart",
    };
  }
  if (tool === "polyline") {
    return {
      ...current,
      tool,
      phase: "AwaitingFirstPoint",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: "prompt.polylineStart",
    };
  }
  if (tool === "move" || tool === "copy") {
    return {
      ...current,
      tool,
      phase: hasSelection ? "AwaitingFirstPoint" : "Selecting",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: hasSelection ? "prompt.basePoint" : "prompt.selectFirst",
    };
  }
  if (tool === "rotate") {
    return {
      ...current,
      tool,
      phase: hasSelection ? "AwaitingReferencePoint" : "Selecting",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: hasSelection ? "prompt.rotateCenter" : "prompt.selectFirst",
    };
  }
  if (tool === "mirror") {
    return {
      ...current,
      tool,
      phase: hasSelection ? "AwaitingFirstPoint" : "Selecting",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: hasSelection ? "prompt.mirrorFirst" : "prompt.selectFirst",
    };
  }
  if (tool === "array" || tool === "split" || tool === "merge" || tool === "delete") {
    return {
      ...current,
      tool,
      phase: hasSelection ? "AwaitingConfirmation" : "Selecting",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: hasSelection ? `prompt.${tool}Confirm` : "prompt.selectFirst",
    };
  }
  if (tool === "cplane") {
    return {
      ...current,
      tool,
      phase: "AwaitingFirstPoint",
      anchorPoints: [],
      lockedDirection: undefined,
      generatorSpec: null,
      statusMessageKey: "prompt.cplaneOrigin",
    };
  }
  return {
    ...current,
    tool: "generator",
    phase: "Previewing",
    anchorPoints: [],
    lockedDirection: undefined,
    generatorSpec: current.generatorSpec ?? {
      kind: "portal-frame",
      origin: [0, 0, 0],
      spansX: 2,
      spanLengthM: 5,
      stories: 2,
      storyHeightM: 3.2,
    },
    statusMessageKey: "prompt.generatorPreview",
  };
}

export function cancelInteraction(current: InteractionState): InteractionState {
  return {
    ...current,
    tool: "select",
    phase: "Cancelled",
    anchorPoints: [],
    hoverPoint: null,
    lockedDirection: undefined,
    generatorSpec: null,
    statusMessageKey: "prompt.cancelled",
  };
}

export function undoLastPolylinePoint(current: InteractionState): InteractionState {
  if (current.tool !== "polyline" || current.anchorPoints.length === 0) return current;
  const nextAnchors = current.anchorPoints.slice(0, -1);
  return {
    ...current,
    anchorPoints: nextAnchors,
    phase: nextAnchors.length === 0 ? "AwaitingFirstPoint" : "AwaitingSecondPoint",
    statusMessageKey: nextAnchors.length === 0 ? "prompt.polylineStart" : "prompt.polylineNext",
  };
}

/**
 * Pure, non-mutating dynamic preview builder for viewport overlays & rubber bands.
 * Never mutates StructuralProject.
 */
export function buildInteractionPreview(
  state: InteractionState,
  model: StructuralModel | undefined,
  selectedIds: readonly string[],
  cplane: ConstructionPlane
): PreviewOverlayData | null {
  if (state.tool === "select" || state.phase === "Idle" || state.phase === "Cancelled") {
    return null;
  }

  const points: Vector[] = [];
  const segments: [Vector, Vector][] = [];
  const ghostPoints: Vector[] = [];
  const ghostSegments: [Vector, Vector][] = [];
  let guideLine: [Vector, Vector] | undefined;
  let dimensionLabel: string | undefined;

  const hover = state.hoverPoint;
  const snapPoint = hover?.snap?.point ?? hover?.point;
  const snapMode = hover?.snap?.mode;

  if (state.tool === "generator" && state.generatorSpec) {
    const gen = previewGeneratedStructure(state.generatorSpec);
    const byId = new Map(gen.nodes.map((n) => [n.tempId, n.position]));
    for (const n of gen.nodes) ghostPoints.push(n.position);
    for (const m of gen.members) {
      const s = byId.get(m.startTempId);
      const e = byId.get(m.endTempId);
      if (s && e) ghostSegments.push([s, e]);
    }
    return { points, segments, ghostPoints, ghostSegments };
  }

  if (state.tool === "add-node" && hover) {
    points.push(hover.point);
    return { points, segments, ghostPoints, ghostSegments, snapPoint, snapMode };
  }

  if (state.tool === "add-member") {
    if (state.anchorPoints.length === 1) {
      const a = state.anchorPoints[0].position;
      points.push(a);
      if (hover) {
        points.push(hover.point);
        segments.push([a, hover.point]);
        const len = distance(a, hover.point);
        dimensionLabel = `${len.toFixed(3)} m`;
      }
    } else if (hover) {
      points.push(hover.point);
    }
    return { points, segments, ghostPoints, ghostSegments, snapPoint, snapMode, dimensionLabel };
  }

  if (state.tool === "polyline") {
    for (const anchor of state.anchorPoints) points.push(anchor.position);
    for (let i = 0; i < state.anchorPoints.length - 1; i++) {
      segments.push([state.anchorPoints[i].position, state.anchorPoints[i + 1].position]);
    }
    if (hover) {
      points.push(hover.point);
      const last = state.anchorPoints[state.anchorPoints.length - 1];
      if (last) {
        segments.push([last.position, hover.point]);
        dimensionLabel = `${distance(last.position, hover.point).toFixed(3)} m`;
      }
    }
    return { points, segments, ghostPoints, ghostSegments, snapPoint, snapMode, dimensionLabel };
  }

  if ((state.tool === "move" || state.tool === "copy") && model && selectedIds.length > 0) {
    if (state.anchorPoints.length === 1 && hover) {
      const base = state.anchorPoints[0].position;
      const delta = cleanZero(subtract(hover.point, base));
      guideLine = [base, hover.point];
      dimensionLabel = `${distance(base, hover.point).toFixed(3)} m`;
      const preview = previewEntityTransform(model, selectedIds, (p) => cleanZero(add(p, delta)));
      for (const n of preview.nodes) ghostPoints.push(n.position);
      for (const m of preview.members) ghostSegments.push([m.start, m.end]);
    } else if (hover) {
      points.push(hover.point);
    }
    return { points, segments, ghostPoints, ghostSegments, guideLine, snapPoint, snapMode, dimensionLabel };
  }

  if (state.tool === "rotate" && model && selectedIds.length > 0) {
    if (state.anchorPoints.length === 1) {
      const center = state.anchorPoints[0].position;
      points.push(center);
      const angleRad = (state.rotateAngleDeg * Math.PI) / 180;
      const preview = previewEntityTransform(model, selectedIds, (p) =>
        rotatePointAroundAxis(p, center, cplane.normal, angleRad)
      );
      for (const n of preview.nodes) ghostPoints.push(n.position);
      for (const m of preview.members) ghostSegments.push([m.start, m.end]);
      if (hover) guideLine = [center, hover.point];
      dimensionLabel = `${state.rotateAngleDeg.toFixed(1)}°`;
    } else if (hover) {
      points.push(hover.point);
    }
    return { points, segments, ghostPoints, ghostSegments, guideLine, snapPoint, snapMode, dimensionLabel };
  }

  if (state.tool === "mirror" && model && selectedIds.length > 0) {
    if (state.anchorPoints.length === 1 && hover) {
      const p0 = state.anchorPoints[0].position;
      const p1 = hover.point;
      guideLine = [p0, p1];
      const lineDir = normalized(subtract(p1, p0));
      if (lineDir) {
        // Plane normal perpendicular to mirror line and CPlane normal
        const normal = normalized([
          cplane.normal[1] * lineDir[2] - cplane.normal[2] * lineDir[1],
          cplane.normal[2] * lineDir[0] - cplane.normal[0] * lineDir[2],
          cplane.normal[0] * lineDir[1] - cplane.normal[1] * lineDir[0],
        ]);
        if (normal) {
          const preview = previewEntityTransform(model, selectedIds, (p) =>
            reflectPointAcrossPlane(p, p0, normal)
          );
          for (const n of preview.nodes) ghostPoints.push(n.position);
          for (const m of preview.members) ghostSegments.push([m.start, m.end]);
        }
      }
    } else if (hover) {
      points.push(hover.point);
    }
    return { points, segments, ghostPoints, ghostSegments, guideLine, snapPoint, snapMode };
  }

  if (state.tool === "split" && model && selectedIds.length === 1) {
    const member = model.members.find((m) => m.id === selectedIds[0]);
    if (member) {
      const s = model.nodes.find((n) => n.id === member.startNodeId);
      const e = model.nodes.find((n) => n.id === member.endNodeId);
      if (s && e) {
        const count = Math.max(2, Math.min(50, state.splitSegments));
        for (let i = 1; i < count; i++) {
          points.push(lerp(s.position, e.position, i / count));
        }
        return { points, segments, ghostPoints, ghostSegments };
      }
    }
  }

  if (state.tool === "cplane") {
    for (const a of state.anchorPoints) points.push(a.position);
    if (hover) {
      points.push(hover.point);
      if (state.anchorPoints.length >= 1) {
        guideLine = [state.anchorPoints[0].position, hover.point];
      }
    }
    return { points, segments, ghostPoints, ghostSegments, guideLine, snapPoint, snapMode };
  }

  return null;
}
