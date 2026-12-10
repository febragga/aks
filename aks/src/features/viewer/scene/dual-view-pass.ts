import { Box3, Plane, Vector3, Vector4, type Camera, type Object3D } from "three";
import { layerIndex, layerKeys, type DualPane, type LayerKey } from "../state/dual-view.ts";
import type { Vector } from "../../../lib/aks/structural/model.ts";

export function maskForPane(pane: DualPane) {
  let mask = 1;
  for (const layer of layerKeys) if (pane.layers[layer]) mask |= 1 << layerIndex[layer];
  return mask;
}

export function assignLayer(root: Object3D, layer: LayerKey) {
  root.traverse((object) => object.layers.set(layerIndex[layer]));
}

export function visualClipping(pane: DualPane, shared: Plane[], origin: Vector) {
  const clip = pane.clipping;
  if (clip.mode === "shared") return shared;
  if (!clip.enabled || !clip.normal.every(Number.isFinite) || !Number.isFinite(clip.position)) return [];
  const normal = new Vector3(clip.normal[0], clip.normal[2], -clip.normal[1]);
  if (normal.lengthSq() < 1e-12) return [];
  normal.normalize();
  const constant = new Vector3(...origin).dot(normal) - clip.position;
  const side = clip.inverted ? -1 : 1;
  return [new Plane(normal.multiplyScalar(side), constant * side)];
}

export function boundsInsidePlanes(box: Box3, planes: readonly Plane[]) {
  if (!planes.length || box.isEmpty()) return box;
  const hull = [...planes,
    new Plane(new Vector3(1, 0, 0), -box.min.x), new Plane(new Vector3(-1, 0, 0), box.max.x),
    new Plane(new Vector3(0, 1, 0), -box.min.y), new Plane(new Vector3(0, -1, 0), box.max.y),
    new Plane(new Vector3(0, 0, 1), -box.min.z), new Plane(new Vector3(0, 0, -1), box.max.z)];
  const result = new Box3();
  for (let i = 0; i < hull.length; i++) for (let j = i + 1; j < hull.length; j++) for (let k = j + 1; k < hull.length; k++) {
    const a = hull[i], b = hull[j], c = hull[k];
    const bc = new Vector3().crossVectors(b.normal, c.normal);
    const determinant = a.normal.dot(bc);
    if (Math.abs(determinant) < 1e-12) continue;
    const point = bc.multiplyScalar(-a.constant).addScaledVector(new Vector3().crossVectors(c.normal, a.normal), -b.constant)
      .addScaledVector(new Vector3().crossVectors(a.normal, b.normal), -c.constant).divideScalar(determinant);
    if (hull.every((plane) => plane.distanceToPoint(point) >= -1e-8)) result.expandByPoint(point);
  }
  return result;
}

export function visibleSegment(start: Vector, end: Vector, planes: readonly Plane[]) {
  const a = new Vector3(...start), b = new Vector3(...end);
  for (const plane of planes) {
    const da = plane.distanceToPoint(a), db = plane.distanceToPoint(b);
    if (da < 0 && db < 0) return null;
    if (da < 0) a.lerp(b, da / (da - db));
    else if (db < 0) b.lerp(a, db / (db - da));
  }
  return [a, b] as const;
}

export function structuralBoxHit(start: Vector, end: Vector, camera: Camera,
  box: { left: number; right: number; top: number; bottom: number }, window: boolean, planes: readonly Plane[]) {
  const segment = visibleSegment(start, end, planes);
  if (!segment) return false;
  const [a, b] = segment.map(({ x, y, z }) => new Vector4(x, y, z, 1)
    .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix));
  const left = box.left * 2 - 1, right = box.right * 2 - 1, bottom = 1 - box.bottom * 2, top = 1 - box.top * 2;
  // Test the segment before the perspective divide, including points behind the camera.
  const limit = ({ x, y, z, w }: Vector4) => [x - left * w, right * w - x, y - bottom * w, top * w - y, z + w, w - z];
  const firstPoint = limit(a), lastPoint = limit(b);
  if (window) return firstPoint.every((value, index) => value >= 0 && lastPoint[index] >= 0);
  let first = 0, last = 1;
  for (const [index, x] of firstPoint.entries()) {
    const y = lastPoint[index];
    if (x < 0 && y < 0) return false;
    if (x < 0) first = Math.max(first, x / (x - y));
    else if (y < 0) last = Math.min(last, x / (x - y));
  }
  return first <= last;
}
