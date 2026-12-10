import type { BufferGeometry } from "three";
import type { StructuralSection } from "../../../lib/aks/structural/model.ts";
import { sectionPrism } from "./section-prism.ts";

export function prismGeometryKey(scope: string, section: StructuralSection, reflected: boolean) {
  return JSON.stringify(["prism-v1", scope, section.id, reflected, section.category, section.profileType,
    section.dimensionsM, section.geometry, section.definition, section.placement, section.useSourceOrigin, section.insertionM]);
}

export class GeometryResourceRegistry {
  private entries = new Map<string, { geometry: BufferGeometry; references: number }>();
  builds = 0;
  disposals = 0;
  readonly scope: string;

  constructor(scope: string) { this.scope = scope; }

  acquire(key: string, section: StructuralSection, reflected: boolean) {
    let entry = this.entries.get(key);
    if (!entry) {
      const geometry = sectionPrism(section, reflected);
      if (!geometry) return;
      this.builds++;
      entry = { geometry, references: 0 };
      this.entries.set(key, entry);
    }
    entry.references++;
    return entry.geometry;
  }

  release(key: string) {
    const entry = this.entries.get(key);
    if (!entry || --entry.references > 0) return;
    entry.geometry.dispose();
    this.disposals++;
    this.entries.delete(key);
  }

  get size() { return this.entries.size; }
}
