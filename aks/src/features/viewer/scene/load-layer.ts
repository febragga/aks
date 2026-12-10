import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments, type Intersection, type Raycaster } from "three";
import { layerIndex, type LayerKey } from "../state/dual-view.ts";
import type { LabelCandidate } from "./label-layout.ts";
import { add, cross, magnitude, normalized, scale, subtract, vectorAxes } from "../../../lib/aks/structural/geometry.ts";
import { validLoadFrame } from "../../../lib/aks/structural/loads/coordinates.ts";
import type { ActionEvaluation } from "../../../lib/aks/structural/loads/query";
import type { MemberRelease, StructuralModel, StructuralSupport, Vector } from "../../../lib/aks/structural/model";
import { viewPosition } from "./structural-scene.ts";

type Entry = { readonly evaluation: ActionEvaluation; readonly factor: number; readonly label?: string };
export interface LoadSceneInput {
  readonly actions: readonly Entry[];
  readonly supports: readonly StructuralSupport[];
  readonly releases: readonly MemberRelease[];
  readonly model: StructuralModel;
  readonly scale: number;
  readonly labels: boolean;
  readonly combined: boolean;
  readonly cacheKey?: string;
  readonly actionLabels?: ReadonlyMap<string, string>;
}

function lineBuffer() {
  let values = new Float32Array(0);
  let length = 0;
  return {
    push(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
      if (length + 6 > values.length) {
        const next = new Float32Array(Math.max(768, values.length * 2));
        next.set(values);
        values = next;
      }
      values[length++] = ax; values[length++] = ay; values[length++] = az;
      values[length++] = bx; values[length++] = by; values[length++] = bz;
    },
    get length() { return length; },
    finish() {
      const final = values.length === length ? values : values.slice(0, length);
      values = new Float32Array(0);
      return final;
    },
  };
}
export function buildLoadLayer(input: LoadSceneInput, origin: Vector, modelSpan: number, dark: boolean) {
  const group = new Group();
  const size = Math.max(0.02, Math.min(modelSpan * 0.055, 1.8)) * input.scale;
  const colors = dark ? ["#72cbe8", "#c9b2f0", "#99bcc7", "#f2a663", "#e8c482", "#7ad6ae"]
    : ["#1f6e8c", "#5a3e85", "#4a6670", "#b85d19", "#795516", "#2c7a5b"];
  const purposes = ["loads", "supports", "releases", "previews"] as const;
  const buffers = purposes.flatMap((layer) => colors.map((color) => ({ layer, color, vertices: lineBuffer(), ids: [] as string[] })));
  let purpose = 0;
  const labels: LabelCandidate[] = [];
  const nodes = new Map(input.supports.length || input.releases.length ? input.model.nodes.map(({ id, position }) => [id, position]) : []);
  const members = new Map(input.releases.length ? input.model.members.map((member) => [member.id, member]) : []);
  function line(a: Vector, b: Vector, color: number, id: string) {
    const buffer = buffers[(id.startsWith("preview-") ? 3 : purpose) * colors.length + color];
    const ax = a[0] - origin[0], ay = a[2] - origin[1], az = -a[1] - origin[2];
    const bx = b[0] - origin[0], by = b[2] - origin[1], bz = -b[1] - origin[2];
    if (!Number.isFinite(Math.fround(Math.max(Math.abs(ax), Math.abs(ay), Math.abs(az), Math.abs(bx), Math.abs(by), Math.abs(bz))))) return;
    if (id.startsWith("preview-")) {
      for (const [from, to] of [[0, .23], [.33, .56], [.66, 1]]) {
        const p = add(scale(a, 1 - from), scale(b, from));
        const q = add(scale(a, 1 - to), scale(b, to));
        buffer.vertices.push(...viewPosition(p, origin), ...viewPosition(q, origin));
        buffer.ids.push(id);
      }
      return;
    }
    buffer.vertices.push(ax, ay, az, bx, by, bz);
    buffer.ids.push(id);
  }
  function arrowOffsets(force: Vector, length: number) {
    const direction = normalized(force);
    if (!direction || !length) return;
    const fin = normalized(cross(direction, Math.abs(direction[2]) > 0.8 ? vectorAxes[0] : vectorAxes[2]))!;
    const fin2 = cross(direction, fin);
    const neck = scale(direction, -length * 0.22);
    const width = length * 0.13;
    return { tail: scale(direction, -length),
      head: [add(neck, scale(fin, width)), add(neck, scale(fin, -width)), add(neck, scale(fin2, width)), add(neck, scale(fin2, -width))] };
  }
  function drawArrow(point: Vector, offsets: ReturnType<typeof arrowOffsets>, color: number, id: string) {
    if (!offsets) return point;
    const tail = add(point, offsets.tail);
    line(tail, point, color, id);
    for (const tip of offsets.head) line(point, add(point, tip), color, id);
    return tail;
  }
  function arc(center: Vector, normal: Vector, radius: number, color: number, id: string, full = false) {
    const axis = normalized(normal);
    if (!axis) return;
    const u = normalized(cross(axis, Math.abs(axis[2]) > 0.8 ? vectorAxes[0] : vectorAxes[2]))!;
    const v = cross(axis, u);
    const sweep = (full ? 2 : 1.65) * Math.PI;
    const circle = (angle: number) => add(center, add(scale(u, Math.cos(angle) * radius), scale(v, Math.sin(angle) * radius)));
    for (let i = 0; i < 12; i++) line(circle(sweep * i / 12), circle(sweep * (i + 1) / 12), color, id);
    if (!full) {
      const tangent = add(scale(u, -Math.sin(sweep)), scale(v, Math.cos(sweep)));
      drawArrow(circle(sweep), arrowOffsets(tangent, radius * 0.7), color, id);
    }
  }
  const addLabel = (id: string, position: Vector, value: string | undefined, weight: number) => {
    if (!value) return;
    labels.push({ id, position: viewPosition(add(position, [0, 0, size * .28]), origin),
      value: value.length > 38 ? value.slice(0, 37) + "…" : value, weight, layer: purposes[id.startsWith("preview-") ? 3 : purpose] });
  };

  for (const { evaluation, factor, label: explicitLabel } of input.actions) {
    const { graphic, loadId } = evaluation;
    if (!graphic || !Number.isFinite(factor) || factor === 0) continue;
    const label = explicitLabel ?? input.actionLabels?.get(loadId);
    const color = graphic.kind === "thermal" ? 3 : graphic.kind === "line" && graphic.selfWeight ? 2 : input.combined ? 1 : 0;
    if (graphic.kind === "point") {
      const tail = drawArrow(graphic.point, arrowOffsets(scale(graphic.force, factor), size), color, loadId);
      arc(graphic.point, scale(graphic.moment, factor), size * 0.42, input.combined ? 1 : 5, loadId);
      addLabel(loadId, tail, label, Math.abs(factor) * magnitude(graphic.force));
    } else if (graphic.kind === "line") {
      const [startForce, endForce] = graphic.forces;
      const uniform = startForce.every((value, component) => value === endForce[component]);
      const max = Math.max(magnitude(startForce), magnitude(endForce));
      const offsets = uniform ? arrowOffsets(scale(startForce, factor), size) : undefined;
      const moments = graphic.moments.some((moment) => moment.some((component) => component !== 0));
      let last: Vector | undefined;
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const point = add(scale(graphic.start, 1 - t), scale(graphic.end, t));
        const force = uniform ? startForce : add(scale(startForce, 1 - t), scale(endForce, t));
        const value = uniform ? max : magnitude(force);
        const arrow = uniform ? offsets : arrowOffsets(scale(force, factor), value > 0 ? size * Math.max(0.18, value / max) : 0);
        const tail = drawArrow(point, arrow, color, loadId);
        if (last && max > 0) line(last, tail, color, loadId);
        if (i === 2) addLabel(loadId, tail, label, Math.abs(factor) * max);
        last = tail;
        if (moments) {
          const moment = add(scale(graphic.moments[0], 1 - t), scale(graphic.moments[1], t));
          arc(point, scale(moment, factor), size * 0.25, input.combined ? 1 : 5, loadId);
        }
      }
    } else {
      const along = subtract(graphic.end, graphic.start);
      const axis = normalized(along);
      if (!axis) continue;
      const side = normalized(cross(axis, Math.abs(axis[2]) > 0.8 ? vectorAxes[0] : vectorAxes[2]))!;
      let last = graphic.start;
      const sign = Math.sign(graphic.gradientZPerM || graphic.gradientYPerM || graphic.changeK) || 1;
      for (let i = 1; i < 13; i++) {
        const point = add(add(graphic.start, scale(along, i / 12)), scale(side, Math.sin(i * Math.PI / 2) * size * 0.26 * sign));
        line(last, point, color, loadId); last = point;
      }
      addLabel(loadId, add(graphic.start, scale(along, 0.5)), label, Math.abs(graphic.changeK * factor));
    }
  }
  purpose = 1;
  for (const support of input.supports) {
    const point = nodes.get(support.target.id);
    if (!point || support.target.kind !== "node") continue;
    const frame = support.frame && validLoadFrame(support.frame) ? support.frame : undefined;
    const x = frame?.x ?? vectorAxes[0], y = frame?.y ?? vectorAxes[1], z = frame?.z ?? vectorAxes[2];
    const pivot = (ox: number, depth: number, oy = 0) => add(point, add(add(scale(x, size * ox), scale(y, size * oy)), scale(z, size * depth)));
    const fixed = Object.values(support.conditions).filter(({ type }) => type === "fixed").length;
    const spring = Object.values(support.conditions).some(({ type }) => type === "spring");
    const id = support.id, color = 4;
    if (Object.values(support.conditions).some(({ type }) => type === "unknown") || support.frame && !frame) {
      line(pivot(-0.25, -0.2), pivot(0.25, -0.6), color, id);
      line(pivot(0.25, -0.2), pivot(-0.25, -0.6), color, id);
    } else if (spring) {
      let last = point;
      for (let i = 1; i < 7; i++) {
        const next = pivot(i === 6 ? 0 : (i % 2 ? -0.19 : 0.19), -i * 0.10);
        line(last, next, color, id); last = next;
      }
    } else if (fixed === 6) {
      line(pivot(-0.5, 0), pivot(0.5, 0), color, id);
      line(pivot(0, 0, -0.5), pivot(0, 0, 0.5), color, id);
      for (let i = -2; i <= 2; i++) {
        line(pivot(i * 0.17, 0), pivot(i * 0.17 - 0.12, -0.26), color, id);
        line(pivot(0, 0, i * 0.17), pivot(0, -0.26, i * 0.17 - 0.12), color, id);
      }
    } else {
      const a = pivot(-0.42, -0.45), b = pivot(0.42, -0.45);
      const c = pivot(0, -0.45, -0.42), d = pivot(0, -0.45, 0.42);
      line(point, a, color, id); line(point, b, color, id); line(a, b, color, id);
      line(point, c, color, id); line(point, d, color, id); line(c, d, color, id);
      if (fixed < 3) for (const sign of [-1, 1]) {
        arc(pivot(sign * 0.21, -0.56), y, size * 0.095, color, id, true);
      }
    }
    addLabel(support.id, pivot(0, -0.7), support.label, 0);
  }
  purpose = 2;
  for (const release of input.releases) {
    const member = members.get(release.memberId);
    if (!member) continue;
    const a = nodes.get(member.startNodeId), b = nodes.get(member.endNodeId);
    const axis = a && b && normalized(subtract(b, a));
    if (!a || !b || !axis) continue;
    const point = release.end === "start" ? add(a, scale(axis, size * 0.22)) : add(b, scale(axis, -size * 0.22));
    arc(point, axis, size * 0.22, 1, release.id, true);
    addLabel(release.id, point, release.label, 0);
  }
  const lines: LineSegments[] = [];
  for (let i = 0; i < buffers.length; i++) {
    const batch = buffers[i];
    if (!batch.vertices.length) continue;
    const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(batch.vertices.finish(), 3));
    const object = new LineSegments(geometry, new LineBasicMaterial({ color: batch.color, depthTest: false }));
    object.userData.loadLayerIndex = i;
    object.layers.set(layerIndex[batch.layer]);
    object.renderOrder = 20;
    lines.push(object);
    group.add(object);
  }
  const { segments, estimatedBytes } = buffers.reduce((total, batch) => ({
    segments: total.segments + batch.ids.length,
    estimatedBytes: total.estimatedBytes + batch.vertices.length * 4 + batch.ids.length * 8,
  }), { segments: 0, estimatedBytes: labels.reduce((bytes, label) => bytes + 80 + 2 * label.value.length, 0) });
  let disposed = false;
  return { group, segments, estimatedBytes, labels,
    style(xray: boolean, opacity: number) {
      for (const object of lines) {
        const material = object.material as LineBasicMaterial;
        material.depthTest = !xray;
        material.depthWrite = !xray && opacity === 1;
        if (material.transparent !== (opacity < 1 || xray)) {
          material.transparent = opacity < 1 || xray;
          material.needsUpdate = true;
        }
        material.opacity = opacity;
      }
    },
    pick(raycaster: Raycaster, threshold: number,
      accepts: (hit: Intersection, id: string, layer: LayerKey) => boolean = () => true) {
      const previous = raycaster.params.Line;
      raycaster.params.Line = { threshold };
      try {
        for (const hit of raycaster.intersectObjects(lines, false)) {
          if (hit.index === undefined) continue;
          const batch = buffers[hit.object.userData.loadLayerIndex];
          const id = batch.ids[Math.floor(hit.index / 2)];
          if (id && accepts(hit, id, batch.layer)) return id;
        }
      } finally {
        raycaster.params.Line = previous;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const item of lines) { item.geometry.dispose(); (item.material as LineBasicMaterial).dispose(); }
      group.clear();
    },
  };
}
