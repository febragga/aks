import { BufferGeometry, DoubleSide, ExtrudeGeometry, Group, LineBasicMaterial, LineLoop, LineSegments,
  Matrix4, Mesh, MeshBasicMaterial, Path, Shape, ShapeGeometry, Vector3, type Intersection, type Raycaster } from "three";
import { surfaceDomainPoints, surfaceMidOffset, throughOpenings } from "../../../lib/aks/structural/surfaces/geometry.ts";
import type { Point2 } from "../../../lib/aks/structural/model.ts";
import { layerIndex, type LayerKey } from "../state/dual-view.ts";
import { viewPosition, type StructuralScene } from "./structural-scene.ts";

function trace(path: Path, loop: readonly Point2[]) {
  path.moveTo(...loop[0]);
  for (const p of loop.slice(1)) path.lineTo(...p);
  path.closePath();
  return path;
}

export function surfaceDisplayShape(outer: readonly Point2[], holes: readonly (readonly Point2[])[]) {
  const shape = trace(new Shape(), outer) as Shape;
  shape.holes = holes.map((loop) => trace(new Path(), loop));
  return shape;
}

export function buildSurfaceLayer(data: StructuralScene, dark: boolean, axes: boolean) {
  const group = new Group();
  group.name = "structural-surfaces";
  const analytical: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  const physical: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  const decorations: (LineLoop<BufferGeometry, LineBasicMaterial> | LineSegments<BufferGeometry, LineBasicMaterial>)[] = [];
  const roles = new Map<string, { plane: Mesh<BufferGeometry, MeshBasicMaterial>; solid?: Mesh<BufferGeometry, MeshBasicMaterial>;
    outlines: LineLoop<BufferGeometry, LineBasicMaterial>[]; triad: LineSegments<BufferGeometry, LineBasicMaterial>[];
    originalColor: string; proposed: boolean }>();
  let chosen = new Set<string>();
  const surfaceColors = { selected: dark ? "#ffdc91" : "#225998", marked: dark ? "#ffae71" : "#a85116",
    regular: dark ? "#81c7f4" : "#22618f", proposed: dark ? "#f2bd79" : "#995217" };
  for (const { surface, section, material, centroid } of data.surfaces) {
    const { id, frame } = surface;
    const basis = new Matrix4().makeBasis(
      ...[frame.x, frame.y, frame.z].map((axis) => new Vector3(...viewPosition(axis, [0, 0, 0]))) as [Vector3, Vector3, Vector3],
    );
    basis.setPosition(new Vector3(...viewPosition(frame.origin, data.origin)));
    const item = new Group();
    item.matrixAutoUpdate = false;
    item.matrix.copy(basis);
    group.add(item);

    const holes = throughOpenings(surface).map(({ loop }) => loop);
    const shape = surfaceDisplayShape(surface.outer, holes);
    const proposed = surface.confirmation === "proposed";
    const color = proposed ? surfaceColors.proposed : surfaceColors.regular;
    const plane = new Mesh(new ShapeGeometry(shape), new MeshBasicMaterial({ color, side: DoubleSide,
      transparent: true, opacity: .22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    plane.layers.set(layerIndex.members);
    plane.userData.surfaceId = id;
    plane.renderOrder = 1;
    analytical.push(plane);
    item.add(plane);
    const role: NonNullable<ReturnType<typeof roles.get>> = { plane, outlines: [], triad: [], proposed,
      originalColor: material?.appearance?.colorHex ?? (dark ? "#a2b8c7" : "#7591a3") };
    roles.set(id, role);
    for (const loop of [surface.outer, ...holes]) {
      const stroke = new LineLoop(new BufferGeometry().setFromPoints(loop.map(([x, y]) => new Vector3(x, y, 0))),
        new LineBasicMaterial({ color }));
      stroke.layers.set(layerIndex.members);
      decorations.push(stroke);
      role.outlines.push(stroke);
      item.add(stroke);
    }
    {
      const length = .4;
      ([[1, 0, 0, "#ca493a"], [0, 1, 0, "#4a9c55"], [0, 0, 1, "#327fc9"]] as const).forEach(([x, y, z, axisColor]) => {
        const line = new LineSegments(new BufferGeometry().setFromPoints([
          new Vector3(...centroid, 0), new Vector3(centroid[0] + x * length, centroid[1] + y * length, z * length),
        ]), new LineBasicMaterial({ color: axisColor }));
        line.layers.set(layerIndex.axes);
        line.visible = axes;
        role.triad.push(line);
        decorations.push(line);
        item.add(line);
      });
    }
    for (const entry of [...surface.connections, ...surface.boundaries]) {
      const points = surfaceDomainPoints(entry.domain);
      const start = new Vector3(...points[0], 0);
      const end = points[1] ? new Vector3(...points[1], 0) : start.clone().add(new Vector3(0, 0, .15));
      const line = new LineSegments(new BufferGeometry().setFromPoints([start, end]),
        new LineBasicMaterial({ color: "target" in entry ? "#ac72cf" : "#459775" }));
      line.layers.set(layerIndex.supports);
      decorations.push(line);
      item.add(line);
    }
    const mid = surfaceMidOffset(surface, section);
    if (surface.confirmation === "confirmed" && section && section.thicknessM > 0 && mid !== undefined) {
      const geometry = new ExtrudeGeometry(shape, { depth: section.thicknessM, bevelEnabled: false, steps: 1 });
      geometry.translate(0, 0, mid - section.thicknessM / 2);
      const solid = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide, color: role.originalColor }));
      solid.layers.set(layerIndex.prisms);
      solid.userData.surfaceId = id;
      physical.push(solid);
      role.solid = solid;
      item.add(solid);
    }
  }
  group.updateMatrixWorld(true);
  return {
    group,
    highlight(selection: ReadonlySet<string>, diagnosticId?: string | null, hoveredId?: string | null) {
      const highlighted = new Set(selection);
      if (hoveredId) highlighted.add(hoveredId);
      if (diagnosticId) highlighted.add(diagnosticId);
      for (const id of new Set([...chosen, ...highlighted])) {
        const role = roles.get(id);
        if (!role) continue;
        const color = id === diagnosticId ? surfaceColors.marked : highlighted.has(id) ? surfaceColors.selected
          : role.proposed ? surfaceColors.proposed : surfaceColors.regular;
        role.plane.material.color.set(color);
        role.solid?.material.color.set(highlighted.has(id) ? color : role.originalColor);
        for (const line of role.outlines) line.material.color.set(color);
        for (const line of role.triad) line.visible = axes || highlighted.has(id);
      }
      chosen = highlighted;
    },
    pick(ray: Raycaster, role: "analytical" | "physical", accepts: (hit: Intersection, id: string, layer: LayerKey) => boolean) {
      for (const hit of ray.intersectObjects(role === "physical" ? physical : analytical, false)) {
        const id = String(hit.object.userData.surfaceId);
        if (accepts(hit, id, role === "physical" ? "prisms" : "members")) return id;
      }
      return null;
    },
    style(physicalOpacity: number, analyticalOpacity: number, xray: boolean) {
      for (const mesh of physical) {
        mesh.material.opacity = physicalOpacity;
        mesh.material.transparent = physicalOpacity < 1;
        mesh.material.depthWrite = physicalOpacity === 1;
      }
      for (const mesh of analytical) {
        mesh.material.opacity = (chosen.has(mesh.userData.surfaceId) ? .48 : .22) * analyticalOpacity;
        mesh.material.depthTest = !xray;
      }
      for (const line of decorations) line.material.depthTest = !xray;
    },
    dispose() {
      for (const object of [...analytical, ...physical, ...decorations]) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
      group.clear();
    },
  };
}
