import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import type { Point2, StructuralSection } from "../../../lib/aks/structural/model.ts";
import { evaluateSection } from "../../../lib/aks/structural/sections/engine.ts";

type PrismBuffers = { positions: readonly number[]; indices: readonly number[] };
const buffers = new WeakMap<StructuralSection, Map<boolean, PrismBuffers>>();

function buildPrism(section: StructuralSection, reflected: boolean): PrismBuffers | undefined {
  const evaluated = evaluateSection(section);
  if (evaluated.status !== "valid" && evaluated.status !== "partial") return;
  const { contours, insertion } = evaluated;
  const placement = section.placement;
  const c = Math.cos(placement?.rotationRad ?? 0), s = Math.sin(placement?.rotationRad ?? 0);
  const transform = (loop: readonly Point2[]) => {
    const points = loop.map(([rawY, rawZ]) => {
      const y = rawY - insertion[0], z = rawZ - insertion[1];
      const u = c*y - s*z + (placement?.originM[0] ?? 0);
      const v = s*y + c*z + (placement?.originM[1] ?? 0);
      return new Vector2(reflected ? -u : u, v);
    });
    return reflected ? points.reverse() : points;
  };
  const loops = [transform(contours.outer), ...contours.holes.map(transform)];
  const vertices = loops.flat();
  const n = vertices.length;
  const faces = ShapeUtils.triangulateShape(loops[0], loops.slice(1));
  const expectedTriangles = n + 2 * contours.holes.length - 2;
  // Earcut can legitimately omit collinear vertices. Check the enclosed area as well.
  if (!faces.length || faces.length > expectedTriangles) return;
  const positions = [0, 1].flatMap((x) => vertices.flatMap(({ x: y, y: z }) => [x, y, z]));
  const indices: number[] = [];
  let area = 0;
  for (const [a, b, c] of faces) {
    const p = vertices[a], q = vertices[b], r = vertices[c];
    const signed = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    if (!signed) continue;
    area += Math.abs(signed) / 2;
    if (signed > 0) indices.push(a, c, b, a + n, b + n, c + n);
    else indices.push(a, b, c, a + n, c + n, b + n);
  }
  const polygonArea = loops.reduce((sum, loop) => sum + ShapeUtils.area(loop), 0);
  if (!(polygonArea > 0) || Math.abs(area - polygonArea) > polygonArea * 1e-7) return;
  let offset = 0;
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const a = offset + i, b = offset + (i + 1) % loop.length;
      indices.push(a, b, a + n, b, b + n, a + n);
    }
    offset += loop.length;
  }
  return { positions, indices };
}

export function sectionPrism(section: StructuralSection, reflected = false) {
  let byReflection = buffers.get(section);
  if (!byReflection) { byReflection = new Map(); buffers.set(section, byReflection); }
  let data = byReflection.get(reflected);
  if (!data) {
    data = buildPrism(section, reflected);
    if (!data) return;
    byReflection.set(reflected, data);
  }
  const indexed = new BufferGeometry();
  indexed.setAttribute("position", new Float32BufferAttribute(data.positions, 3));
  indexed.setIndex([...data.indices]);
  const geometry = indexed.toNonIndexed();
  indexed.dispose();
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
