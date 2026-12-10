import { Box3, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Vector3,
  type Intersection, type Raycaster } from "three";
import type { StructuralMaterial, StructuralSection } from "../../../lib/aks/structural/model.ts";
import type { StructuralScene, StructuralViewOptions } from "./structural-scene.ts";
import { GeometryResourceRegistry, prismGeometryKey } from "./geometry-resource-cache.ts";
import type { PhysicalShading } from "../state/dual-view.ts";

type Line = StructuralScene["lines"][number];

export function visibleStructuralLines(data: Pick<StructuralScene, "lines">, options: StructuralViewOptions) {
  return options.sectionFilter === undefined && options.materialFilter === undefined
    ? data.lines : data.lines.filter((line) => structuralLineVisible(line, options));
}
export function structuralLineVisible(line: Line, options: StructuralViewOptions) {
  return (options.sectionFilter === undefined || (line.section?.id ?? "") === options.sectionFilter)
    && (options.materialFilter === undefined || (line.material?.id ?? "") === options.materialFilter);
}

const sectionPalette = [
  ["#8d393a", "#eca9a9"], ["#285c90", "#8ab8ee"], ["#1f694e", "#92d3b1"],
  ["#805317", "#dfb982"], ["#674584", "#c1a6df"], ["#00676c", "#7fc8cd"],
];

export function structuralSectionColor(sectionId: string | undefined, dark: boolean) {
  if (!sectionId) return dark ? "#afbbc7" : "#5c6775";
  let hash = 0;
  for (const code of sectionId) hash = (Math.imul(hash, 31) + code.charCodeAt(0)) | 0;
  return sectionPalette[Math.abs(hash) % sectionPalette.length][dark ? 1 : 0];
}

const materialPalette = sectionPalette.slice(1);
export function structuralMaterialColor(material: StructuralMaterial | undefined, dark: boolean) {
  if (!material) return structuralSectionColor(undefined, dark);
  const color = material.appearance?.colorHex;
  if (color && /^#[0-9a-f]{6}$/i.test(color)) return color;
  let hash = 0;
  for (const char of material.id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  return materialPalette[Math.abs(hash) % materialPalette.length][dark ? 1 : 0];
}

interface Appearance { color: string; dark: boolean; wireframe: boolean; unlit: boolean; opacity: number; shading?: PhysicalShading; depthBias?: boolean }
type Paint = { mesh: InstancedMesh; colors: string[]; palette: Map<string, string>; key: string; selected?: ReadonlySet<string> };
type Batch = Paint & { rows: readonly Line[]; alternate?: Paint & { privateMatrix: InstancedBufferAttribute } };

export function createPhysicalSectionsLayer(scope: string) {
  const group = new Group();
  const registry = new GeometryResourceRegistry(scope);
  const batches = new Map<string, Batch>();
  const entries = new Map<InstancedMesh, Batch>();
  const slots = new Map<string, { mesh: InstancedMesh; index: number }>();
  const missing = new Set<string>();
  const stats = { matrixWrites: 0, colorWrites: 0, batchAllocations: 0 };
  const materials = new Map<string, MeshBasicMaterial | MeshStandardMaterial>();
  const color = new Color();
  const matrix = new Matrix4();
  const x = new Vector3(), y = new Vector3(), z = new Vector3(), rotatedY = new Vector3(), rotatedZ = new Vector3();

  function alternatePaint(batch: Batch) {
    if (batch.alternate) return batch.alternate;
    const base = batch.mesh;
    const mesh = new InstancedMesh(base.geometry, [], base.instanceMatrix.count);
    const privateMatrix = mesh.instanceMatrix;
    mesh.instanceMatrix = base.instanceMatrix;
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3), 3).setUsage(DynamicDrawUsage);
    mesh.layers.mask = base.layers.mask;
    mesh.count = base.count;
    mesh.boundingSphere = base.boundingSphere;
    mesh.boundingBox = base.boundingBox;
    group.add(mesh);
    batch.alternate = { mesh, privateMatrix, colors: [], palette: new Map(), key: "" };
    return batch.alternate;
  }

  function remove(key: string, batch: Batch) {
    group.remove(batch.mesh);
    if (batch.alternate) {
      const { mesh, privateMatrix } = batch.alternate;
      group.remove(mesh);
      mesh.instanceMatrix = privateMatrix;
      mesh.dispose();
    }
    entries.delete(batch.mesh);
    batches.delete(key);
    batch.mesh.dispose();
    registry.release(key);
  }

  function update(data: Pick<StructuralScene, "lines">, options: StructuralViewOptions) {
    const rowsByKey = new Map<string, { section: StructuralSection; reflected: boolean; rows: Line[] }>();
    const keys = new Map<StructuralSection, [string?, string?]>();
    missing.clear();
    slots.clear();
    for (const line of options.members ? visibleStructuralLines(data, options) : []) {
      const section = line.section;
      if (!section || !Number.isFinite(line.sectionRotationRad)) { missing.add(line.id); continue; }
      let variants = keys.get(section);
      if (!variants) { variants = []; keys.set(section, variants); }
      const reflected = line.sectionReflected;
      const key = variants[Number(reflected)] ??= prismGeometryKey(scope, section, reflected);
      let batch = rowsByKey.get(key);
      if (!batch) { batch = { section, reflected, rows: [] }; rowsByKey.set(key, batch); }
      batch.rows.push(line);
    }
    for (const [key, batch] of batches) if (!rowsByKey.has(key)) remove(key, batch);
    for (const [key, { section, reflected, rows }] of rowsByKey) {
      let batch = batches.get(key);
      if (!batch || batch.mesh.instanceMatrix.count < rows.length) {
        const geometry = registry.acquire(key, section, reflected);
        if (!geometry) { for (const line of rows) missing.add(line.id); continue; }
        if (batch) remove(key, batch);
        const capacity = 2 ** Math.ceil(Math.log2(rows.length));
        const mesh = new InstancedMesh(geometry, [], capacity);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
        batch = { mesh, rows: [], colors: [], palette: new Map(), key: "" };
        batches.set(key, batch);
        entries.set(mesh, batch);
        group.add(mesh);
        stats.batchAllocations++;
      }
      const { mesh, rows: previous } = batch;
      mesh.count = rows.length;
      let matrixChanged = rows.length !== previous.length;
      for (let index = 0; index < rows.length; index++) {
        const row = rows[index], old = previous[index];
        slots.set(row.id, { mesh, index });
        const { directions, sectionRotationRad: angle } = row;
        const { start, length } = row.physicalSpan ?? row;
        const previousSpan = old?.physicalSpan ?? old;
        if (old && previousSpan?.length === length && old.sectionRotationRad === angle && sameVector(previousSpan.start, start)
          && directions.every((axis, i) => sameVector(old.directions[i], axis))) continue;
        x.set(...directions[0]).multiplyScalar(length);
        y.set(...directions[1]);
        z.set(...directions[2]);
        const c = Math.cos(angle), s = Math.sin(angle);
        rotatedY.copy(y).multiplyScalar(c).addScaledVector(z, s);
        rotatedZ.copy(z).multiplyScalar(c).addScaledVector(y, -s);
        matrix.makeBasis(x, rotatedY, rotatedZ).setPosition(...start);
        mesh.setMatrixAt(index, matrix);
        queueRange(mesh.instanceMatrix, index * 16, 16);
        stats.matrixWrites++;
        matrixChanged = true;
      }
      if (matrixChanged) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.computeBoundingBox(); }
      if (batch.alternate) {
        batch.alternate.mesh.count = mesh.count;
        batch.alternate.mesh.boundingSphere = mesh.boundingSphere;
        batch.alternate.mesh.boundingBox = mesh.boundingBox;
        batch.alternate.key = "";
        batch.alternate.palette.clear();
      }
      batch.rows = rows;
      batch.key = "";
      batch.palette.clear();
    }
  }

  function style(appearance: Appearance, selected?: ReadonlySet<string>, variant: 0 | 1 = 0) {
    const nextKey = JSON.stringify([appearance.color, appearance.dark, appearance.shading]);
    const opacity = appearance.shading === "ghosted" ? Math.min(.28, appearance.opacity) : appearance.opacity;
    const wireframe = appearance.wireframe || appearance.shading === "wireframe";
    const unlit = appearance.unlit || appearance.shading === "monochrome";
    const depthBias = appearance.depthBias === true;
    const materialKey = `${wireframe}:${unlit}:${opacity < 1}:${depthBias}`;
    let material = materials.get(materialKey);
    if (!material) {
      const params = { wireframe, transparent: opacity < 1, depthWrite: opacity >= 1,
        polygonOffset: depthBias, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
      material = unlit ? new MeshBasicMaterial(params) : new MeshStandardMaterial({ ...params, roughness: .78 });
      materials.set(materialKey, material);
    }
    material.opacity = opacity;
    for (const batch of batches.values()) {
      const paint = variant === 1 ? alternatePaint(batch) : batch;
      const { mesh, colors, palette } = paint;
      const { rows } = batch;
      batch.mesh.visible = variant === 0;
      if (batch.alternate) batch.alternate.mesh.visible = variant === 1;
      mesh.material = material;
      if (paint.key === nextKey && selected === paint.selected) continue;
      paint.key = nextKey;
      paint.selected = selected;
      let changed = false;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const id = appearance.shading === "by-material" ? row.material?.id : appearance.shading === "by-section" ? row.section?.id : row.memberType;
        const key = `${appearance.shading}:${appearance.dark}:${id}:${row.material?.appearance?.colorHex}:${appearance.color}`;
        let hex = palette.get(key);
        if (!hex) {
          hex = appearance.shading === "by-material" ? structuralMaterialColor(row.material, appearance.dark)
            : appearance.shading === "by-section" || appearance.shading === "by-element-type" ? structuralSectionColor(id, appearance.dark)
            : appearance.color;
          palette.set(key, hex);
        }
        const value = selected?.has(row.id) ? (appearance.dark ? "#ffda91" : "#225998") : hex;
        if (colors[i] === value) continue;
        colors[i] = value;
        mesh.setColorAt(i, color.set(value));
        queueRange(mesh.instanceColor!, 3 * i, 3);
        stats.colorWrites++;
        changed = true;
      }
      if (changed) mesh.instanceColor!.needsUpdate = true;
    }
  }

  return {
    group, missing, update, style,
    bounds(ids?: readonly string[]) {
      const bounds = new Box3();
      if (!ids) {
        for (const { mesh } of batches.values()) if (mesh.boundingBox) bounds.union(mesh.boundingBox);
        return bounds;
      }
      const local = new Box3();
      for (const id of ids) {
        const slot = slots.get(id);
        if (!slot) continue;
        const { mesh, index } = slot;
        mesh.geometry.computeBoundingBox();
        mesh.getMatrixAt(index, matrix);
        bounds.union(local.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix));
      }
      return bounds;
    },
    stats: () => ({ ...stats, geometryBuilds: registry.builds, geometryDisposals: registry.disposals, geometries: registry.size }),
    pick(raycaster: Raycaster, accepts: (hit: Intersection, id: string) => boolean = () => true) {
      group.updateMatrixWorld(true);
      for (const hit of raycaster.intersectObjects([...entries.keys()], false)) {
        const id = hit.instanceId === undefined ? undefined : entries.get(hit.object as InstancedMesh)?.rows[hit.instanceId]?.id;
        if (id && accepts(hit, id)) return id;
      }
      return null;
    },
    dispose() {
      for (const [key, batch] of batches) remove(key, batch);
      for (const material of materials.values()) material.dispose();
      materials.clear();
      slots.clear();
    },
  };
}

function sameVector(a: readonly number[], b: readonly number[]) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function queueRange(attribute: InstancedBufferAttribute, start: number, count: number) {
  const last = attribute.updateRanges.at(-1);
  if (last && last.start + last.count === start) last.count += count;
  else if (attribute.updateRanges.length < 64) attribute.addUpdateRange(start, count);
  else {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, attribute.array.length);
  }
}

export function buildPhysicalSectionsLayer(data: Pick<StructuralScene, "lines">, options: StructuralViewOptions, appearance: Appearance) {
  const layer = createPhysicalSectionsLayer("standalone");
  layer.update(data, options);
  layer.style({ ...appearance, shading: options.materialColors ? "by-material" : options.sectionColors ? "by-section" : appearance.shading });
  return layer;
}
