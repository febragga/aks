import type { StructuralMaterial } from "../model.ts";
import { evaluateMaterial } from "./engine.ts";
import { isMaterialDocument } from "../serialization.ts";
import type { MaterialCategory } from "./types.ts";

export const personalMaterialStorageKey = "aks-personal-materials-v1";
export const materialLibraryLimit = 100;
const maxBytes = 1024 * 1024;

export function isImportedMaterial(material: StructuralMaterial) {
  return material.imported === true || material.provenance.origin === "ifc-declared" || material.provenance.origin === "ifc-derived";
}

export function copyMaterial(material: StructuralMaterial, id: string, label = material.label): StructuralMaterial {
  const fromIfc = isImportedMaterial(material) || material.provenance.method === "copy-from-ifc-material";
  return {
    ...structuredClone(material), id, label, revision: 1, imported: undefined,
    provenance: fromIfc ? { origin: "user", method: "copy-from-ifc-material" } : material.provenance,
  };
}

export function searchMaterials(materials: readonly StructuralMaterial[], search: string, category?: MaterialCategory) {
  const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const tokens = normalize(search).trim().split(/\s+/).filter(Boolean);
  return materials.filter((material) => {
    if (category && (material.category ?? "generic") !== category) return false;
    const searchable = normalize([material.label, material.category, material.structuralClass, material.catalog?.standard].join(" "));
    return tokens.every((token) => searchable.includes(token));
  });
}

function validateLibrary(values: unknown): readonly StructuralMaterial[] {
  if (!Array.isArray(values) || values.length > materialLibraryLimit || !values.every(isMaterialDocument)
    || new Set(values.map(({ id }) => id)).size !== values.length) throw new Error("invalid-material-library");
  return values;
}

export function serializeMaterialLibrary(materials: readonly StructuralMaterial[]) {
  validateLibrary(materials);
  const text = JSON.stringify({ kind: "aks-material-library", schemaVersion: 1, units: "SI", materials }, null, 2) + "\n";
  if (new TextEncoder().encode(text).length > maxBytes) throw new Error("invalid-material-library");
  return text;
}

export function deserializeMaterialLibrary(text: string) {
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) throw new Error("invalid-material-library");
  const value = JSON.parse(text);
  if (!value || value.kind !== "aks-material-library" || value.schemaVersion !== 1 || value.units !== "SI") {
    throw new Error("invalid-material-library");
  }
  return validateLibrary(value.materials);
}

export function materialCanBeAuthored(material: StructuralMaterial) {
  const value = evaluateMaterial(material);
  return !value.issues.some(({ severity, code }) => severity === "error"
    || severity === "warning" && code === "inconsistent-material-constants");
}
