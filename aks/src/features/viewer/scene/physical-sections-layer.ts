import { Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Raycaster } from "three";
import type { StructuralMaterial, StructuralSection } from "../../../lib/aks/structural/model.ts";
import type { StructuralScene, StructuralViewOptions } from "./structural-scene.ts";
import { sectionPrism } from "./section-prism.ts";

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

export function buildPhysicalSectionsLayer(
  data: Pick<StructuralScene, "lines">,
  options: StructuralViewOptions,
  appearance: { color: string; dark: boolean; wireframe: boolean; unlit: boolean; opacity: number },
) {
  const group = new Group();
  const entries = new Map<InstancedMesh, Line[]>();
  const batches = new Map<StructuralSection, { regular: Line[]; reflected: Line[] }>();
  const missing = new Set<string>();
  const color = new Color(appearance.color);
  const params = { color: options.sectionColors || options.materialColors ? 0xffffff : color, wireframe: appearance.wireframe,
    opacity: appearance.opacity, transparent: appearance.opacity < 1, depthWrite: appearance.opacity >= 1 };
  const material = appearance.unlit ? new MeshBasicMaterial(params) : new MeshStandardMaterial({ ...params, roughness: .78 });
  for (const line of options.members ? visibleStructuralLines(data, options) : []) {
    if (!line.section || !Number.isFinite(line.sectionRotationRad)) { missing.add(line.id); continue; }
    let batch = batches.get(line.section);
    if (!batch) { batch = { regular: [], reflected: [] }; batches.set(line.section, batch); }
    (line.sectionReflected ? batch.reflected : batch.regular).push(line);
  }
  const matrix = new Matrix4();
  const x = new Vector3(), y = new Vector3(), z = new Vector3(), rotatedY = new Vector3(), rotatedZ = new Vector3();
  for (const [section, batch] of batches) {
    for (const reflected of [false, true]) {
      const rows = reflected ? batch.reflected : batch.regular;
      if (!rows.length) continue;
      const geometry = sectionPrism(section, reflected);
      if (!geometry) { for (const line of rows) missing.add(line.id); continue; }
      const mesh = new InstancedMesh(geometry, material, rows.length);
      const category = new Color(structuralSectionColor(section.id, appearance.dark));
      for (let index = 0; index < rows.length; index++) {
        const { start, directions, length, sectionRotationRad: angle } = rows[index];
        x.set(...directions[0]).multiplyScalar(length);
        y.set(...directions[1]);
        z.set(...directions[2]);
        const c = Math.cos(angle), s = Math.sin(angle);
        rotatedY.copy(y).multiplyScalar(c).addScaledVector(z, s);
        rotatedZ.copy(z).multiplyScalar(c).addScaledVector(y, -s);
        matrix.makeBasis(x, rotatedY, rotatedZ).setPosition(...start);
        mesh.setMatrixAt(index, matrix);
        if (options.materialColors) mesh.setColorAt(index, color.set(structuralMaterialColor(rows[index].material, appearance.dark)));
        else if (options.sectionColors) mesh.setColorAt(index, category);
      }
      mesh.computeBoundingSphere();
      entries.set(mesh, rows);
      group.add(mesh);
    }
  }
  return {
    group, missing,
    pick(raycaster: Raycaster) {
      const hit = raycaster.intersectObjects(group.children, false)[0];
      return hit?.instanceId === undefined ? null : entries.get(hit.object as InstancedMesh)?.[hit.instanceId]?.id ?? null;
    },
    dispose() {
      for (const mesh of entries.keys()) { mesh.geometry.dispose(); mesh.dispose(); }
      material.dispose();
      group.clear();
    },
  };
}
