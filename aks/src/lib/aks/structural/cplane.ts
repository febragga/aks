import {
  add,
  cleanZero,
  cross,
  dot,
  finiteVector,
  magnitude,
  normalized,
  scale,
  subtract,
} from "./geometry.ts";
import {
  geometryToleranceM,
  type ConstructionPlaneData,
  type CPlanePreset,
  type Frame,
  type StructuralGridSettings,
  type Vector,
} from "./model.ts";

export type ConstructionPlane = ConstructionPlaneData;

export const defaultGridSettings: StructuralGridSettings = {
  visible: true,
  snapEnabled: true,
  majorSpacingM: 1,
  minorSpacingM: 0.25,
  subdivisions: 4,
  extentM: 20,
};

const PRESET_BASES: Record<Exclude<CPlanePreset, "custom">, { label: string; u: Vector; v: Vector; normal: Vector }> = {
  "world-xy": { label: "World XY", u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] },
  "world-xz": { label: "World XZ", u: [1, 0, 0], v: [0, 0, 1], normal: [0, -1, 0] },
  "world-yz": { label: "World YZ", u: [0, 1, 0], v: [0, 0, 1], normal: [1, 0, 0] },
  top: { label: "Top (XY)", u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] },
  bottom: { label: "Bottom (XY-)", u: [1, 0, 0], v: [0, -1, 0], normal: [0, 0, -1] },
  front: { label: "Front (XZ)", u: [1, 0, 0], v: [0, 0, 1], normal: [0, -1, 0] },
  back: { label: "Back (XZ-)", u: [-1, 0, 0], v: [0, 0, 1], normal: [0, 1, 0] },
  right: { label: "Right (YZ)", u: [0, 1, 0], v: [0, 0, 1], normal: [1, 0, 0] },
  left: { label: "Left (YZ-)", u: [0, -1, 0], v: [0, 0, 1], normal: [-1, 0, 0] },
};

export function createPresetCPlane(preset: Exclude<CPlanePreset, "custom">, origin: Vector = [0, 0, 0]): ConstructionPlane {
  const base = PRESET_BASES[preset];
  return {
    id: `cplane-${preset}`,
    label: base.label,
    preset,
    origin: [...origin],
    u: base.u,
    v: base.v,
    normal: base.normal,
  };
}

export const defaultCPlane: ConstructionPlane = createPresetCPlane("world-xy");

export function isValidCPlane(cplane: ConstructionPlane, eps = 1e-6): boolean {
  if (!finiteVector(cplane.origin) || !finiteVector(cplane.u) || !finiteVector(cplane.v) || !finiteVector(cplane.normal)) {
    return false;
  }
  const lu = magnitude(cplane.u);
  const lv = magnitude(cplane.v);
  const ln = magnitude(cplane.normal);
  if (Math.abs(lu - 1) > eps || Math.abs(lv - 1) > eps || Math.abs(ln - 1) > eps) return false;
  if (Math.abs(dot(cplane.u, cplane.v)) > eps) return false;
  if (Math.abs(dot(cplane.u, cplane.normal)) > eps) return false;
  if (Math.abs(dot(cplane.v, cplane.normal)) > eps) return false;
  const computedNormal = cross(cplane.u, cplane.v);
  return Math.abs(dot(computedNormal, cplane.normal) - 1) <= eps;
}

export function createCPlaneFromThreePoints(
  origin: Vector,
  xPoint: Vector,
  yPoint: Vector,
  label = "Custom CPlane",
  toleranceM = geometryToleranceM
): { ok: true; cplane: ConstructionPlane } | { ok: false; error: "invalid-points" | "collinear-points" } {
  if (!finiteVector(origin) || !finiteVector(xPoint) || !finiteVector(yPoint)) {
    return { ok: false, error: "invalid-points" };
  }
  const uRaw = subtract(xPoint, origin);
  const uLen = magnitude(uRaw);
  const u = normalized(uRaw);
  if (!u || uLen <= toleranceM) return { ok: false, error: "collinear-points" };

  const vRaw = subtract(yPoint, origin);
  const nRaw = cross(u, vRaw);
  const nLen = magnitude(nRaw);
  const normal = normalized(nRaw);
  if (!normal || nLen <= toleranceM * Math.max(1, magnitude(vRaw))) {
    return { ok: false, error: "collinear-points" };
  }
  const v = normalized(cross(normal, u));
  if (!v) return { ok: false, error: "collinear-points" };

  return {
    ok: true,
    cplane: {
      id: "cplane-custom",
      label,
      preset: "custom",
      origin: cleanZero(origin),
      u: cleanZero(u),
      v: cleanZero(v),
      normal: cleanZero(normal),
    },
  };
}

export function offsetCPlane(cplane: ConstructionPlane, distanceM: number, label?: string): ConstructionPlane {
  if (!Number.isFinite(distanceM)) return cplane;
  return {
    ...cplane,
    id: `cplane-offset-${Math.round(distanceM * 1000)}`,
    label: label ?? `${cplane.label} (${distanceM >= 0 ? "+" : ""}${distanceM} m)`,
    preset: "custom",
    origin: cleanZero(add(cplane.origin, scale(cplane.normal, distanceM))),
  };
}

export function alignCPlaneToNode(cplane: ConstructionPlane, position: Vector, label?: string): ConstructionPlane {
  if (!finiteVector(position)) return cplane;
  return {
    ...cplane,
    id: "cplane-node-aligned",
    label: label ?? `${cplane.label} @ Node`,
    preset: "custom",
    origin: cleanZero(position),
  };
}

export function alignCPlaneToMember(
  start: Vector,
  end: Vector,
  frame?: Frame,
  label = "Member CPlane"
): { ok: true; cplane: ConstructionPlane } | { ok: false; error: "collinear-points" } {
  if (frame) {
    return {
      ok: true,
      cplane: {
        id: "cplane-member-aligned",
        label,
        preset: "custom",
        origin: cleanZero(start),
        u: cleanZero(frame.x),
        v: cleanZero(frame.y),
        normal: cleanZero(frame.z),
      },
    };
  }
  const u = normalized(subtract(end, start));
  if (!u) return { ok: false, error: "collinear-points" };
  const ref: Vector = Math.abs(dot(u, [0, 0, 1])) < 0.99 ? [0, 0, 1] : [0, 1, 0];
  const v = normalized(cross(ref, u));
  if (!v) return { ok: false, error: "collinear-points" };
  const normal = normalized(cross(u, v));
  if (!normal) return { ok: false, error: "collinear-points" };
  return {
    ok: true,
    cplane: {
      id: "cplane-member-aligned",
      label,
      preset: "custom",
      origin: cleanZero(start),
      u: cleanZero(u),
      v: cleanZero(v),
      normal: cleanZero(normal),
    },
  };
}

export function cplaneLocalToGlobal(cplane: ConstructionPlane, local: Vector): Vector {
  return cleanZero(
    add(
      cplane.origin,
      add(add(scale(cplane.u, local[0]), scale(cplane.v, local[1])), scale(cplane.normal, local[2]))
    )
  );
}

export function globalToCPlaneLocal(cplane: ConstructionPlane, globalPoint: Vector): Vector {
  const rel = subtract(globalPoint, cplane.origin);
  return cleanZero([dot(rel, cplane.u), dot(rel, cplane.v), dot(rel, cplane.normal)]);
}

export function projectPointOntoCPlane(cplane: ConstructionPlane, globalPoint: Vector): Vector {
  const [u, v] = globalToCPlaneLocal(cplane, globalPoint);
  return cplaneLocalToGlobal(cplane, [u, v, 0]);
}

export type RayPlaneIntersection =
  | { readonly status: "hit"; readonly point: Vector; readonly local: Vector; readonly t: number }
  | { readonly status: "parallel" | "behind" | "invalid" };

export function intersectRayWithCPlane(
  rayOrigin: Vector,
  rayDirection: Vector,
  cplane: ConstructionPlane,
  minCosAngle = 1e-3,
  maxDistanceM = 1e6
): RayPlaneIntersection {
  if (!finiteVector(rayOrigin) || !finiteVector(rayDirection)) return { status: "invalid" };
  const dir = normalized(rayDirection);
  if (!dir) return { status: "invalid" };
  const denom = dot(dir, cplane.normal);
  if (Math.abs(denom) < minCosAngle) {
    return { status: "parallel" };
  }
  const t = dot(subtract(cplane.origin, rayOrigin), cplane.normal) / denom;
  if (!Number.isFinite(t) || t < 0) {
    return { status: "behind" };
  }
  if (t > maxDistanceM) {
    return { status: "parallel" };
  }
  const point = cleanZero(add(rayOrigin, scale(dir, t)));
  const local = globalToCPlaneLocal(cplane, point);
  return { status: "hit", point, local: [local[0], local[1], 0], t };
}

export function snapGlobalPointToCPlaneGrid(
  point: Vector,
  cplane: ConstructionPlane,
  grid: StructuralGridSettings
): Vector {
  const step = grid.minorSpacingM > 0 ? grid.minorSpacingM : grid.majorSpacingM;
  if (!Number.isFinite(step) || step <= 0) return point;
  const [u, v, w] = globalToCPlaneLocal(cplane, point);
  const su = Math.round(u / step) * step;
  const sv = Math.round(v / step) * step;
  const sw = Math.abs(w) <= 1e-9 ? 0 : Math.round(w / step) * step;
  return cplaneLocalToGlobal(cplane, [su, sv, sw]);
}

export function computeEffectiveVisualSpacing(grid: StructuralGridSettings, viewSpanM?: number): {
  majorM: number;
  minorM: number;
} {
  const baseMajor = Math.max(grid.majorSpacingM, 1e-4);
  const subs = Math.max(1, Math.round(grid.subdivisions));
  if (!viewSpanM || !Number.isFinite(viewSpanM) || viewSpanM <= 0) {
    return { majorM: baseMajor, minorM: baseMajor / subs };
  }
  let majorM = baseMajor;
  while (viewSpanM / majorM > 60) majorM *= 5;
  while (viewSpanM / majorM < 4 && majorM > 0.05) majorM /= 2;
  return { majorM, minorM: majorM / subs };
}

export interface GridSegments {
  readonly major: readonly [Vector, Vector][];
  readonly minor: readonly [Vector, Vector][];
  readonly uAxis: readonly [Vector, Vector];
  readonly vAxis: readonly [Vector, Vector];
}

export function buildCPlaneGridSegments(
  cplane: ConstructionPlane,
  grid: StructuralGridSettings,
  viewSpanM?: number
): GridSegments {
  const extent = Math.max(1, Math.min(grid.extentM, 2000));
  const { majorM, minorM } = computeEffectiveVisualSpacing(grid, viewSpanM);
  const major: [Vector, Vector][] = [];
  const minor: [Vector, Vector][] = [];
  const count = Math.min(240, Math.floor(extent / minorM));
  const maxCoord = count * minorM;
  const subs = Math.max(1, Math.round(majorM / minorM));

  for (let i = -count; i <= count; i++) {
    if (i === 0) continue;
    const coord = i * minorM;
    const target = i % subs === 0 ? major : minor;
    target.push([
      cplaneLocalToGlobal(cplane, [coord, -maxCoord, 0]),
      cplaneLocalToGlobal(cplane, [coord, maxCoord, 0]),
    ]);
    target.push([
      cplaneLocalToGlobal(cplane, [-maxCoord, coord, 0]),
      cplaneLocalToGlobal(cplane, [maxCoord, coord, 0]),
    ]);
  }

  return {
    major,
    minor,
    uAxis: [
      cplaneLocalToGlobal(cplane, [-maxCoord, 0, 0]),
      cplaneLocalToGlobal(cplane, [maxCoord, 0, 0]),
    ],
    vAxis: [
      cplaneLocalToGlobal(cplane, [0, -maxCoord, 0]),
      cplaneLocalToGlobal(cplane, [0, maxCoord, 0]),
    ],
  };
}
