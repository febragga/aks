import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Points,
  PointsMaterial,
  Vector3,
  type Intersection,
  type Raycaster,
} from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { buildCPlaneGridSegments, type ConstructionPlane } from "../../../lib/aks/structural/cplane";
import type { PreviewOverlayData } from "../../../lib/aks/structural/interaction";
import type { StructuralGridSettings, Vector } from "../../../lib/aks/structural/model";
import { structuralLineVisible, structuralMaterialColor, structuralSectionColor, visibleStructuralLines } from "./physical-sections-layer";
import { viewPosition, type StructuralScene, type StructuralViewOptions } from "./structural-scene";
import { layerIndex, type LayerKey } from "../state/dual-view";
import type { LabelCandidate } from "./label-layout";

function segments(coords: number[], color: string, width: number, opacity = 1) {
  if (!coords.length) return;
  const material = new LineMaterial({
    color,
    linewidth: width,
    transparent: opacity < 1,
    opacity,
  });
  return new LineSegments2(new LineSegmentsGeometry().setPositions(coords), material);
}

function markers(positions: readonly Vector[], color: string, size: number): Points<BufferGeometry, PointsMaterial> {
  return new Points(
    new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions.flat(), 3)),
    new PointsMaterial({ color, size, sizeAttenuation: false })
  );
}

export function buildStructuralLayer(data: StructuralScene, visibility: StructuralViewOptions, dark: boolean, fallback?: ReadonlySet<string>) {
  const group = new Group();
  const main = dark ? "#e5b2b3" : "#9e3b3e";
  const lists: LineSegments2[] = [];
  const points: Points<BufferGeometry, PointsMaterial>[] = [];
  const labels: LabelCandidate[] = [];
  const addLines = (line: LineSegments2 | undefined, layer: LayerKey) => {
    if (line) {
      line.layers.set(layerIndex[layer]);
      lists.push(line);
      group.add(line);
    }
    return line;
  };
  const addPoints = (marker: Points<BufferGeometry, PointsMaterial>) => {
    marker.layers.set(layerIndex.nodes);
    points.push(marker);
    group.add(marker);
    return marker;
  };
  const nodeMarkers =
    visibility.nodes && data.points.length
      ? addPoints(markers(data.points.map(({ position }) => position), main, 6))
      : undefined;
  const lines = visibleStructuralLines(data, visibility);
  const byColor = new Map<string, typeof data.lines>();
  for (const line of visibility.members ? lines : []) {
    if (fallback && !fallback.has(line.id)) continue;
    const color = visibility.materialColors ? structuralMaterialColor(line.material, dark) : fallback ? structuralSectionColor(undefined, dark)
      : visibility.sectionColors ? structuralSectionColor(line.section?.id, dark) : main;
    const rows = byColor.get(color);
    if (rows) rows.push(line);
    else byColor.set(color, [line]);
  }
  const members = new Map([...byColor].flatMap(([color, rows]) => {
    const object = addLines(segments(rows.flatMap((line) => [...line.start, ...line.end]), color, 2, fallback ? .75 : 1), "members");
    return object ? [[object, rows] as const] : [];
  }));
  addLines(segments(lines.flatMap(({ start, end, offsetGeometry }) => [
    ...(offsetGeometry?.start ? [...start, ...offsetGeometry.start] : []),
    ...(offsetGeometry?.end ? [...end, ...offsetGeometry.end] : []),
  ]), dark ? "#e0b368" : "#8a5a10", 2), "offsets");
  if (visibility.axes) {
    const colors = dark ? ["#ef989c", "#91cf9d", "#9ac2ff"] : ["#9e3b3e", "#287346", "#245fac"];
    for (let i = 0; i < 3; i++) {
      const axes = addLines(
        segments(
          lines.flatMap(({ start, end, directions, axisLength }) => {
            const middle = new Vector3(...start).lerp(new Vector3(...end), 0.5);
            return [
              ...middle.toArray(),
              ...middle.clone().addScaledVector(new Vector3(...directions[i]), axisLength).toArray(),
            ];
          }),
          colors[i],
          2
        ), "axes"
      );
      if (axes) {
        axes.renderOrder = 4;
        axes.material.depthTest = false;
      }
    }
  }
  if (visibility.labels || visibility.sectionLabels) {
    const identifiers = [
      ...(visibility.nodes && visibility.labels ? data.points.map((item) => ({ ...item, layer: "nodes" as const })) : []),
      ...(visibility.members
        ? lines.map((line) => ({
            ...line,
            layer: "members" as const,
            label: [visibility.labels ? line.label : undefined, visibility.sectionLabels ? line.section?.label ?? visibility.unassignedLabel : undefined]
              .filter(Boolean).join(" · "),
            position: new Vector3(...line.start).lerp(new Vector3(...line.end), 0.5).toArray() as Vector,
          }))
        : []),
    ];
    for (const { id, position, label, layer } of identifiers) if (label) labels.push({ id, position, value: label, layer, weight: 0 });
  }

  return {
    group, labels,
    style(xray: boolean, opacity: number) {
      for (const object of [...lists, ...points]) {
        const { material } = object;
        object.renderOrder = xray ? 12 : object.layers.isEnabled(layerIndex.axes) ? 4 : 0;
        material.depthTest = !xray;
        material.depthWrite = !xray && opacity === 1;
        const transparent = xray || opacity < 1 || Boolean(fallback);
        if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
        material.opacity = fallback ? opacity * .75 : opacity;
      }
    },
    syncResolution(width: number, height: number) {
      for (const line of lists) line.material.resolution.set(width, height);
    },
    pick(raycaster: Raycaster, width: number, height: number, worldPerPixel: number,
      accepts: (hit: Intersection, id: string, layer: LayerKey) => boolean = () => true) {
      group.updateMatrixWorld();
      raycaster.params.Points = { threshold: worldPerPixel * 7 };
      if (nodeMarkers) {
        for (const hit of raycaster.intersectObject(nodeMarkers, false)) {
          const id = hit.index === undefined ? undefined : data.points[hit.index]?.id;
          if (id && accepts(hit, id, "nodes")) return id;
        }
      }
      if (members.size) {
        for (const member of members.keys()) member.material.resolution.set(width, height);
        raycaster.params.Line2 = { threshold: 7 };
        for (const hit of raycaster.intersectObjects([...members.keys()], false)) {
          const id = hit.faceIndex == null ? undefined : members.get(hit.object as LineSegments2)?.[hit.faceIndex]?.id;
          if (id && accepts(hit, id, "members")) return id;
        }
      }
      return null;
    },
    dispose() {
      for (const object of [...lists, ...points]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    },
  };
}

export function structuralHighlightMany(
  data: StructuralScene,
  ids: readonly string[],
  color: string,
  kind: "selection" | "hover" | "diagnostic",
  visibility: StructuralViewOptions
) {
  if (!ids.length) return undefined;
  const nodePositions: Vector[] = [];
  const memberCoords: number[] = [];
  for (const id of ids) {
    const node = visibility.nodes ? data.byId.get(id) : undefined;
    if (node) nodePositions.push(node.position);
    const member = visibility.members ? data.linesById.get(id) : undefined;
    if (member && structuralLineVisible(member, visibility)) {
      memberCoords.push(...member.start, ...member.end);
    }
  }
  if (!nodePositions.length && !memberCoords.length) return undefined;

  const group = new Group();
  const disposables: { geometry: BufferGeometry; material: { dispose(): void } }[] = [];
  const width = kind === "selection" ? 5 : 3;
  const order = kind === "selection" ? 3 : kind === "hover" ? 2 : 1;

  if (nodePositions.length) {
    const pts = markers(nodePositions, color, width * 2.5);
    pts.renderOrder = order;
    pts.material.depthTest = false;
    group.add(pts);
    disposables.push(pts);
  }
  if (memberCoords.length) {
    const seg = segments(memberCoords, color, width);
    if (seg) {
      seg.renderOrder = order;
      seg.material.depthTest = false;
      group.add(seg);
      disposables.push(seg);
    }
  }
  return {
    object: group,
    dispose: () => {
      for (const item of disposables) {
        item.geometry.dispose();
        item.material.dispose();
      }
    },
  };
}

export function structuralHighlight(
  data: StructuralScene,
  id: string,
  color: string,
  kind: "selection" | "hover" | "diagnostic",
  visibility: StructuralViewOptions
) {
  return structuralHighlightMany(data, [id], color, kind, visibility);
}

/**
 * Builds the active CPlane-aligned Structural Grid (major/minor lines + U/V axes)
 */
export function buildCPlaneGridLayer(
  cplane: ConstructionPlane,
  grid: StructuralGridSettings,
  origin: Vector,
  dark: boolean
) {
  if (!grid.visible) return undefined;
  const group = new Group();
  const lists: LineSegments2[] = [];
  const data = buildCPlaneGridSegments(cplane, grid);

  const flatten = (pairs: readonly (readonly [Vector, Vector])[]) =>
    pairs.flatMap(([a, b]) => [...viewPosition(a, origin), ...viewPosition(b, origin)]);

  const minor = segments(flatten(data.minor), dark ? "#2a3138" : "#d9dee3", 1, 0.55);
  const major = segments(flatten(data.major), dark ? "#434f5a" : "#adb8c2", 1.25, 0.8);
  const uAxis = segments(flatten([data.uAxis]), dark ? "#e5b2b3" : "#9e3b3e", 2, 0.85);
  const vAxis = segments(flatten([data.vAxis]), dark ? "#86c896" : "#2f7a4d", 2, 0.85);

  for (const item of [minor, major, uAxis, vAxis]) {
    if (item) {
      item.material.depthWrite = false;
      item.material.polygonOffset = true;
      item.material.polygonOffsetFactor = 2;
      item.material.polygonOffsetUnits = 4;
      lists.push(item);
      group.add(item);
    }
  }

  return {
    group,
    syncResolution(width: number, height: number) {
      for (const line of lists) line.material.resolution.set(width, height);
    },
    dispose() {
      for (const line of lists) {
        line.geometry.dispose();
        line.material.dispose();
      }
    },
  };
}

/**
 * Builds non-mutating real-time dynamic preview overlay (rubber band, ghost transform, snap marker)
 */
export function buildPreviewLayer(preview: PreviewOverlayData, origin: Vector, dark: boolean) {
  const group = new Group();
  const disposables: { geometry: BufferGeometry; material: { dispose(): void } }[] = [];
  const lineRefs: LineSegments2[] = [];

  const accent = dark ? "#f0c7c8" : "#9e3b3e";
  const ghostColor = dark ? "#8fd3ff" : "#1f629c";
  const snapColor = dark ? "#ffd97d" : "#b45a00";

  const mapPt = (v: Vector) => viewPosition(v, origin);

  if (preview.segments.length) {
    const coords = preview.segments.flatMap(([a, b]) => [...mapPt(a), ...mapPt(b)]);
    const seg = segments(coords, accent, 3, 0.95);
    if (seg) {
      seg.renderOrder = 6;
      seg.material.depthTest = false;
      group.add(seg);
      lineRefs.push(seg);
      disposables.push(seg);
    }
  }

  if (preview.ghostSegments.length) {
    const coords = preview.ghostSegments.flatMap(([a, b]) => [...mapPt(a), ...mapPt(b)]);
    const seg = segments(coords, ghostColor, 2.5, 0.8);
    if (seg) {
      seg.renderOrder = 5;
      seg.material.depthTest = false;
      group.add(seg);
      lineRefs.push(seg);
      disposables.push(seg);
    }
  }

  if (preview.guideLine) {
    const [a, b] = preview.guideLine;
    const seg = segments([...mapPt(a), ...mapPt(b)], snapColor, 2, 0.85);
    if (seg) {
      seg.renderOrder = 5;
      seg.material.depthTest = false;
      group.add(seg);
      lineRefs.push(seg);
      disposables.push(seg);
    }
  }

  if (preview.points.length) {
    const pts = markers(preview.points.map(mapPt), accent, 10);
    pts.renderOrder = 7;
    pts.material.depthTest = false;
    group.add(pts);
    disposables.push(pts);
  }

  if (preview.ghostPoints.length) {
    const pts = markers(preview.ghostPoints.map(mapPt), ghostColor, 8);
    pts.renderOrder = 6;
    pts.material.depthTest = false;
    group.add(pts);
    disposables.push(pts);
  }

  if (preview.snapPoint) {
    const snapPt = markers([mapPt(preview.snapPoint)], snapColor, 13);
    snapPt.renderOrder = 8;
    snapPt.material.depthTest = false;
    group.add(snapPt);
    disposables.push(snapPt);
  }

  return {
    group,
    syncResolution(width: number, height: number) {
      for (const line of lineRefs) line.material.resolution.set(width, height);
    },
    dispose() {
      for (const item of disposables) {
        item.geometry.dispose();
        item.material.dispose();
      }
    },
  };
}
