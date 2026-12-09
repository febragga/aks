import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Sprite, SpriteMaterial,
  type Raycaster } from "three";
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
}
export function buildLoadLayer(input: LoadSceneInput, origin: Vector, modelSpan: number, dark: boolean) {
  const group = new Group();
  const size = Math.max(0.02, Math.min(modelSpan * 0.055, 1.8)) * input.scale;
  const colors = dark ? ["#72cbe8", "#c9b2f0", "#99bcc7", "#f2a663", "#e8c482", "#7ad6ae"]
    : ["#1f6e8c", "#5a3e85", "#4a6670", "#b85d19", "#795516", "#2c7a5b"];
  const buffers = colors.map(() => ({ vertices: [] as number[], ids: [] as string[] }));
  const labels: { position: Vector; value: string; color: string }[] = [];
  const nodes = new Map(input.model.nodes.map(({ id, position }) => [id, position]));
  const members = new Map(input.model.members.map((member) => [member.id, member]));
  function line(a: Vector, b: Vector, color: number, id: string) {
    const points = [...viewPosition(a, origin), ...viewPosition(b, origin)];
    if (points.some((value) => !Number.isFinite(Math.fround(value)))) return;
    if (id.startsWith("preview-")) {
      for (const [from, to] of [[0, .23], [.33, .56], [.66, 1]]) {
        const p = add(scale(a, 1 - from), scale(b, from));
        const q = add(scale(a, 1 - to), scale(b, to));
        buffers[color].vertices.push(...viewPosition(p, origin), ...viewPosition(q, origin));
        buffers[color].ids.push(id);
      }
      return;
    }
    buffers[color].vertices.push(...points);
    buffers[color].ids.push(id);
  }
  function arrow(point: Vector, force: Vector, length: number, color: number, id: string) {
    const direction = normalized(force);
    if (!direction || !length) return point;
    const fin = normalized(cross(direction, Math.abs(direction[2]) > 0.8 ? vectorAxes[0] : vectorAxes[2]))!;
    const fin2 = cross(direction, fin);
    const tail = add(point, scale(direction, -length));
    const neck = add(point, scale(direction, -length * 0.22));
    line(tail, point, color, id);
    line(point, add(neck, scale(fin, length * 0.13)), color, id);
    line(point, add(neck, scale(fin, -length * 0.13)), color, id);
    line(point, add(neck, scale(fin2, length * 0.13)), color, id);
    line(point, add(neck, scale(fin2, -length * 0.13)), color, id);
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
      arrow(circle(sweep), tangent, radius * 0.7, color, id);
    }
  }
  const addLabel = (position: Vector, value: string | undefined, color: number) => {
    if (input.labels && value && labels.length < 60) labels.push({ position, value, color: colors[color] });
  };

  for (const { evaluation, factor, label } of input.actions) {
    const { graphic, loadId } = evaluation;
    if (!graphic || !Number.isFinite(factor) || factor === 0) continue;
    const color = graphic.kind === "thermal" ? 3 : graphic.kind === "line" && graphic.selfWeight ? 2 : input.combined ? 1 : 0;
    if (graphic.kind === "point") {
      const tail = arrow(graphic.point, scale(graphic.force, factor), size, color, loadId);
      arc(graphic.point, scale(graphic.moment, factor), size * 0.42, input.combined ? 1 : 5, loadId);
      addLabel(tail, label, color);
    } else if (graphic.kind === "line") {
      const max = Math.max(...graphic.forces.map(magnitude));
      let last: Vector | undefined;
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const point = add(scale(graphic.start, 1 - t), scale(graphic.end, t));
        const force = add(scale(graphic.forces[0], 1 - t), scale(graphic.forces[1], t));
        const moment = add(scale(graphic.moments[0], 1 - t), scale(graphic.moments[1], t));
        const tail = arrow(point, scale(force, factor), max > 0 && magnitude(force) > 0
          ? size * Math.max(0.18, magnitude(force) / max) : 0, color, loadId);
        if (last && max > 0) line(last, tail, color, loadId);
        if (i === 2) addLabel(tail, label, color);
        last = tail;
        arc(point, scale(moment, factor), size * 0.25, input.combined ? 1 : 5, loadId);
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
      addLabel(add(graphic.start, scale(along, 0.5)), label, color);
    }
  }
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
    addLabel(pivot(0, -0.7), support.label, color);
  }
  for (const release of input.releases) {
    const member = members.get(release.memberId);
    if (!member) continue;
    const a = nodes.get(member.startNodeId), b = nodes.get(member.endNodeId);
    const axis = a && b && normalized(subtract(b, a));
    if (!a || !b || !axis) continue;
    const point = release.end === "start" ? add(a, scale(axis, size * 0.22)) : add(b, scale(axis, -size * 0.22));
    arc(point, axis, size * 0.22, 1, release.id, true);
    addLabel(point, release.label, 1);
  }
  const lines: LineSegments[] = [];
  for (let i = 0; i < buffers.length; i++) {
    const batch = buffers[i];
    if (!batch.vertices.length) continue;
    const geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(batch.vertices, 3));
    const object = new LineSegments(geometry, new LineBasicMaterial({ color: colors[i], depthTest: false }));
    object.userData.loadLayerIndex = i;
    object.renderOrder = 20;
    lines.push(object);
    group.add(object);
  }
  const sprites: Sprite[] = [];
  if (typeof document !== "undefined") for (const { position, value, color } of labels) {
    const canvas = document.createElement("canvas");
    canvas.width = 288; canvas.height = 40;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.font = "600 23px system-ui";
    ctx.textBaseline = "middle";
    const text = value.length > 23 ? value.slice(0, 22) + "…" : value;
    ctx.fillStyle = dark ? "#1a2430" : "#fff";
    ctx.fillRect(0, 1, Math.min(canvas.width, ctx.measureText(text).width + 14), 38);
    ctx.fillStyle = color;
    ctx.fillText(text, 7, 20, canvas.width - 14);
    const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), depthTest: false, transparent: true }));
    const offset = add(position, [0, 0, size * 0.28]);
    sprite.position.set(...viewPosition(offset, origin));
    sprite.center.set(0, 0.5);
    sprite.scale.set(size * 1.5, size * 0.21, 1);
    sprite.renderOrder = 21;
    sprites.push(sprite);
    group.add(sprite);
  }
  return { group, segments: buffers.reduce((count, batch) => count + batch.ids.length, 0),
    pick(raycaster: Raycaster, threshold: number) {
      const previous = raycaster.params.Line;
      raycaster.params.Line = { threshold };
      const hit = raycaster.intersectObjects(lines, false)[0];
      raycaster.params.Line = previous;
      return hit?.index === undefined ? undefined : buffers[hit.object.userData.loadLayerIndex].ids[Math.floor(hit.index / 2)];
    },
    dispose() {
      for (const item of lines) { item.geometry.dispose(); (item.material as LineBasicMaterial).dispose(); }
      for (const sprite of sprites) { sprite.material.map?.dispose(); sprite.material.dispose(); }
      group.clear();
    },
  };
}
