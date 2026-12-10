import { Vector3, type Camera, type Plane } from "three";
import type { Vector } from "../../../lib/aks/structural/model.ts";
import type { LabelMode, LayerKey } from "../state/dual-view.ts";
import type { ViewRegion } from "./camera-state.ts";

export interface LabelCandidate {
  id: string;
  position: Vector;
  value: string;
  weight: number;
  layer: LayerKey;
}

interface Rectangle { x: number; y: number; width: number; height: number }

export function layoutLabels(candidates: readonly LabelCandidate[], camera: Camera, region: Pick<ViewRegion, "width" | "height">,
  mode: LabelMode, budget: number, accepts: (label: LabelCandidate) => boolean,
  selected: ReadonlySet<string>, hovered: string | null, planes: readonly Plane[], measure: (value: string) => number) {
  if (mode === "none") return [];
  const vector = new Vector3();
  const rectangles: (Rectangle & { label: LabelCandidate; priority: number; depth: number })[] = [];
  for (const label of candidates) {
    if (!accepts(label)) continue;
    vector.fromArray(label.position);
    if (planes.some((plane) => plane.distanceToPoint(vector) < 0)) continue;
    vector.project(camera);
    if (Math.abs(vector.x) > 1 || Math.abs(vector.y) > 1 || Math.abs(vector.z) > 1) continue;
    const width = measure(label.value) + 10, height = 20;
    if (width > region.width || height > region.height) continue;
    const x = Math.min(region.width - width, (vector.x + 1) * region.width / 2 + 5);
    const y = Math.min(region.height - height, Math.max(0, (1 - vector.y) * region.height / 2 - height / 2));
    const priority = label.id === hovered ? 3 : selected.has(label.id) ? 2 : label.layer === "discrepancies" ? 1 : 0;
    rectangles.push({ label, x, y, width, height, priority, depth: vector.z });
  }
  rectangles.sort((a, b) => b.priority - a.priority || b.label.weight - a.label.weight || a.depth - b.depth);
  if (mode === "all") return rectangles.slice(0, Math.max(budget, 200));
  const cell = 48;
  const grid = new Map<number, Rectangle[]>();
  const stride = Math.ceil(region.width / cell) + 1;
  const result: typeof rectangles = [];
  for (const item of rectangles) {
    const keys: number[] = [];
    for (let y = Math.floor(item.y / cell); y <= Math.floor((item.y + item.height) / cell); y++) {
      for (let x = Math.floor(item.x / cell); x <= Math.floor((item.x + item.width) / cell); x++) keys.push(y * stride + x);
    }
    if (keys.some((key) => grid.get(key)?.some((other) => item.x < other.x + other.width && item.x + item.width > other.x
      && item.y < other.y + other.height && item.y + item.height > other.y))) continue;
    for (const key of keys) {
      const bucket = grid.get(key);
      if (bucket) bucket.push(item);
      else grid.set(key, [item]);
    }
    result.push(item);
    if (result.length >= budget) break;
  }
  return result;
}

export function createLabelOverlay(parent: HTMLElement) {
  const host = document.createElement("div");
  host.className = "aks-screen-labels";
  host.setAttribute("aria-hidden", "true");
  parent.append(host);
  const measureContext = document.createElement("canvas").getContext("2d");
  if (measureContext) measureContext.font = "600 11px system-ui";
  const sizes = new Map<string, number>();
  const panes = new Map<number, { element: HTMLElement; labels: HTMLElement[] }>();
  const measure = (value: string) => {
    const cached = sizes.get(value);
    if (cached !== undefined) return cached;
    const width = Math.ceil(measureContext?.measureText(value).width ?? value.length * 7);
    if (sizes.size >= 2048) sizes.clear();
    sizes.set(value, width);
    return width;
  };
  return {
    begin() { for (const { element } of panes.values()) element.hidden = true; },
    draw(region: ViewRegion, camera: Camera, candidates: readonly LabelCandidate[], mode: LabelMode, budget: number,
      accepts: (label: LabelCandidate) => boolean, selected: ReadonlySet<string>, hovered: string | null, planes: readonly Plane[]) {
      const visible = layoutLabels(candidates, camera, region, mode, budget, accepts, selected, hovered, planes, measure);
      let pane = panes.get(region.slot);
      if (!pane) {
        pane = { element: document.createElement("div"), labels: [] };
        host.append(pane.element);
        panes.set(region.slot, pane);
      }
      pane.element.hidden = false;
      pane.element.style.cssText = `left:${region.x}px;top:${region.y}px;width:${region.width}px;height:${region.height}px`;
      pane.element.dataset.labelCount = String(visible.length);
      pane.element.dataset.labelTotal = String(candidates.length);
      for (const [index, { label, x, y }] of visible.entries()) {
        let element = pane.labels[index];
        if (!element) {
          element = document.createElement("span");
          pane.labels.push(element);
          pane.element.append(element);
        }
        element.hidden = false;
        element.style.transform = `translate(${x}px,${y}px)`;
        if (element.textContent !== label.value) element.textContent = label.value;
        element.dataset.layer = label.layer;
      }
      while (pane.labels.length > Math.max(visible.length, 200)) pane.labels.pop()?.remove();
      for (let i = visible.length; i < pane.labels.length; i++) pane.labels[i].hidden = true;
    },
    dispose() { host.remove(); },
  };
}
