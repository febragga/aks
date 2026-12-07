import { Vector3 } from "three";
import type { BufferGeometry, Matrix4 } from "three";

type Face = [Vector3, Vector3, Vector3];
const faceCache = new WeakMap<BufferGeometry, Face[]>();

function faces(geometry: BufferGeometry): Face[] {
  const existing = faceCache.get(geometry);
  if (existing) return existing;
  const position = geometry.getAttribute("position");
  const index = geometry.index;
  const result: Face[] = [];
  if (position) {
    const point = (i: number) => {
      const j = index ? index.getX(i) : i;
      return new Vector3(position.getX(j), position.getY(j), position.getZ(j));
    };
    const count = index?.count ?? position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      result.push([point(i), point(i + 1), point(i + 2)]);
    }
  }
  faceCache.set(geometry, result);
  return result;
}

function transform(face: Face, matrix: Matrix4): Face {
  return face.map((point) => point.clone().applyMatrix4(matrix)) as Face;
}

const asKey = (p: Vector3) => p.toArray().map((value) => value.toPrecision(15)).join(",");

export interface MeshMeasurement {
  readonly parts: readonly { readonly geometry: BufferGeometry; readonly local: Matrix4 }[];
  readonly rest: Matrix4;
}

const metricCache = new WeakMap<MeshMeasurement, ReturnType<typeof calculateMeshMetrics>>();

function measurePart(geometry: BufferGeometry, matrix: Matrix4) {
  const list = faces(geometry);
  const origin = list[0]?.[0].clone().applyMatrix4(matrix) ?? new Vector3();
  const edges = new Map<string, { count: number; direction: number }>();
  const cross = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  let areaM2 = 0;
  let signed = 0;
  for (const face of list) {
    const [a, b, c] = transform(face, matrix);
    const area = cross.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).length() / 2;
    if (area === 0) continue;
    areaM2 += area;
    const keys = face.map(asKey);
    for (let i = 0; i < 3; i++) {
      const from = keys[i];
      const to = keys[(i + 1) % 3];
      const forwards = from < to;
      const key = forwards ? from + "|" + to : to + "|" + from;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++;
      edge.direction += forwards ? 1 : -1;
      edges.set(key, edge);
    }
    signed += a.sub(origin).dot(cross.crossVectors(b.sub(origin), c.sub(origin))) / 6;
  }
  const closed =
    edges.size > 0 &&
    signed !== 0 &&
    [...edges.values()].every((edge) => edge.count === 2 && edge.direction === 0);
  return { areaM2, volumeM3: closed ? Math.abs(signed) : null };
}

const partMetrics = new WeakMap<BufferGeometry, Map<string, ReturnType<typeof measurePart>>>();

function calculateMeshMetrics(item: MeshMeasurement) {
  let areaM2 = 0;
  let volumeM3 = 0;
  let closed = item.parts.length > 0;
  for (const part of item.parts) {
    const matrix = item.rest.clone().multiply(part.local).setPosition(0, 0, 0);
    const key = matrix.elements.join(",");
    let variants = partMetrics.get(part.geometry);
    if (!variants) {
      variants = new Map();
      partMetrics.set(part.geometry, variants);
    }
    let metrics = variants.get(key);
    if (!metrics) {
      metrics = measurePart(part.geometry, matrix);
      if (variants.size < 128) variants.set(key, metrics);
    }
    areaM2 += metrics.areaM2;
    closed &&= metrics.volumeM3 !== null;
    volumeM3 += metrics.volumeM3 ?? 0;
  }
  return {
    areaM2: item.parts.length ? areaM2 : null,
    volumeM3: closed ? volumeM3 : null,
    volumeExclusion: item.parts.length ? "open-or-invalid-mesh" : "missing-geometry",
  };
}

export function meshMetrics(item: MeshMeasurement) {
  let metrics = metricCache.get(item);
  if (!metrics) {
    metrics = calculateMeshMetrics(item);
    metricCache.set(item, metrics);
  }
  return metrics;
}
