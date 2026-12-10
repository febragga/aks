import { cross, distance, dot, magnitude, normalized, subtract } from "./geometry.ts";
import { resolveActionSpan } from "./loads/span.ts";
import type { SourceReference, StructuralMaterial, StructuralModel, StructuralSection, Vector } from "./model.ts";

export const discrepancyCategories = ["physical-without-analytical", "analytical-without-physical", "material-divergence",
  "section-missing-or-divergent", "orientation-mismatch", "end-offset-present", "eccentricity-blocked",
  "geometric-axis-deviation", "incomplete-ifc-reference"] as const;
export type DiscrepancyCategory = typeof discrepancyCategories[number];
export type DiscrepancyStatus = "proven-divergence" | "absence" | "not-evaluated" | "observation";
type Axis = readonly [Vector, Vector];

export interface ReferenceGeometry {
  id: string;
  reference: SourceReference;
  axis?: Axis;
  material?: StructuralMaterial;
  section?: Pick<StructuralSection, "definition" | "geometry">;
  materialDeclared?: boolean;
}

export interface ModelDiscrepancy {
  id: string;
  category: DiscrepancyCategory;
  status: DiscrepancyStatus;
  analyticalId?: string;
  analyticalLabel?: string;
  physicalId?: string;
  provenance?: SourceReference;
  evidence: readonly (string | number)[];
  method: "association" | "material-properties" | "profile-dimensions" | "declared-axes" | "clear-span";
  tolerance?: number;
  value?: number;
  unit?: "m" | "rad";
}

function compareMaterials(a: StructuralMaterial, b: StructuralMaterial) {
  const values = [[a.densityKgM3, b.densityKgM3], [a.elastic?.ePa, b.elastic?.ePa],
    [a.strength?.yieldPa, b.strength?.yieldPa], [a.strength?.compressionPa, b.strength?.compressionPa]];
  const pairs = values.filter((pair): pair is [number, number] => pair.every((value) => typeof value === "number" && Number.isFinite(value)));
  const identity = a.provenance.references?.some((left) => b.provenance.references?.some((right) =>
    left.sourceId === right.sourceId && left.expressId === right.expressId));
  const compared = pairs.flat();
  if (pairs.some(([x, y]) => Math.abs(x - y) > Math.max(Math.abs(x), Math.abs(y), 1) * 1e-6)) return { different: true, compared };
  const x = a.structuralClass?.toLowerCase(), y = b.structuralClass?.toLowerCase();
  if (x && y && x !== y) return { different: true, compared: [...compared, x, y] };
  const distinct = new Set(["steel", "concrete", "aluminum"]);
  if (a.category && b.category && a.category !== b.category && distinct.has(a.category) && distinct.has(b.category)) {
    return { different: true, compared: [...compared, a.category, b.category] };
  }
  return { different: identity || x && x === y && pairs.length >= 2 ? false : undefined, compared };
}

function compareSections(a: StructuralSection, b: NonNullable<ReferenceGeometry["section"]>, tolerance: number) {
  if (!a.definition || !b.definition) {
    if (a.geometry && b.geometry && JSON.stringify([a.geometry.outer, a.geometry.holes]) === JSON.stringify([b.geometry.outer, b.geometry.holes])) return false;
    return undefined;
  }
  if (a.definition.family !== b.definition.family) return undefined;
  const x = a.definition.dimensionsM, y = b.definition.dimensionsM;
  const keys = [...new Set([...Object.keys(x), ...Object.keys(y)])];
  if (keys.some((key) => !Number.isFinite(x[key]) || !Number.isFinite(y[key]))) return undefined;
  return keys.some((key) => Math.abs(x[key] - y[key]) > tolerance);
}

export function inspectDiscrepancies(model: StructuralModel, physical: readonly ReferenceGeometry[], tolerance: number,
  associationModels: readonly StructuralModel[] = [model]) {
  const items: ModelDiscrepancy[] = [];
  const key = (ref: SourceReference) => JSON.stringify([ref.sourceId, ref.expressId]);
  const byReference = new Map(physical.map((entry) => [key(entry.reference), entry]));
  const bindings = new Map<string, Map<string, SourceReference>>();
  for (const { analyticalId, physical: ref } of model.physicalAssociations) {
    let set = bindings.get(analyticalId);
    if (!set) { set = new Map(); bindings.set(analyticalId, set); }
    set.set(key(ref), ref);
  }
  const used = new Set(associationModels.flatMap((entry) => entry.physicalAssociations.map(({ physical }) => key(physical))));
  const nodes = new Map(model.nodes.map((node) => [node.id, node.position]));
  const sections = new Map(model.sections.map((section) => [section.id, section]));
  const materials = new Map(model.materials.map((material) => [material.id, material]));
  const labels = new Map([...model.members, ...model.nodes, ...model.surfaces].map(({ id, label }) => [id, label]));
  const emit = (category: DiscrepancyCategory, status: DiscrepancyStatus, method: ModelDiscrepancy["method"],
    analyticalId?: string, ref?: SourceReference, evidence: ModelDiscrepancy["evidence"] = [], measure?: Pick<ModelDiscrepancy, "tolerance" | "value" | "unit">) => {
    items.push({ id: JSON.stringify([category, analyticalId, ref && key(ref)]), category, status, method, analyticalId,
      analyticalLabel: analyticalId && labels.get(analyticalId),
      physicalId: ref && byReference.get(key(ref))?.id, provenance: ref, evidence, ...measure });
  };
  for (const item of physical) if (!used.has(key(item.reference))) emit("physical-without-analytical", "absence", "association", undefined, item.reference);
  for (const entity of [...model.nodes, ...model.surfaces]) {
    for (const ref of bindings.get(entity.id)?.values() ?? []) if (!byReference.has(key(ref))) {
      emit("incomplete-ifc-reference", "not-evaluated", "association", entity.id, ref);
    }
  }
  for (const member of model.members) {
    const id = member.id;
    const a = nodes.get(member.startNodeId), b = nodes.get(member.endNodeId);
    const refs = bindings.get(id);
    const section = member.sectionId && sections.get(member.sectionId);
    const material = member.materialId && materials.get(member.materialId);
    if (!refs?.size) emit("analytical-without-physical", "absence", "association", id);
    if (!section) emit("section-missing-or-divergent", "absence", "profile-dimensions", id);
    if (member.endOffsetsM || member.unresolvedEndOffsets) {
      const span = a && b && resolveActionSpan(member, a, b, "clear-span", tolerance);
      const metric = span && span.centerlineLengthM - span.lengthM;
      if (!span) {
        const known = Boolean(a && b && distance(a, b) > tolerance && !member.unresolvedEndOffsets);
        emit("eccentricity-blocked", known ? "proven-divergence" : "not-evaluated", "clear-span", id, undefined,
          [...(member.endOffsetsM?.start ?? []), ...(member.endOffsetsM?.end ?? [])], { tolerance, unit: "m" });
      } else if (metric !== undefined && metric > tolerance) {
        emit("end-offset-present", "observation", "clear-span", id, undefined, [span.centerlineLengthM, span.lengthM], { value: metric, tolerance, unit: "m" });
      }
    }
    for (const ref of refs?.values() ?? []) {
      const item = byReference.get(key(ref));
      if (!item) { emit("incomplete-ifc-reference", "not-evaluated", "association", id, ref); continue; }
      const compare = material && item.material ? compareMaterials(material, item.material) : undefined;
      if (compare?.different !== false) emit("material-divergence", compare?.different ? "proven-divergence" : !material && item.materialDeclared ? "absence" : "not-evaluated",
        "material-properties", id, ref, [material ? material.label : "", item.material?.label ?? "", ...(compare?.compared ?? [])]);
      if (section) {
        const result = item.section ? compareSections(section, item.section, tolerance) : undefined;
        if (result !== false) emit("section-missing-or-divergent", result ? "proven-divergence" : "not-evaluated", "profile-dimensions",
          id, ref, [section.label, item.section?.definition?.family ?? ""], { tolerance, unit: "m" });
      }
      const direction = a && b && normalized(subtract(b, a));
      const axis = item.axis;
      const physicalDirection = axis && normalized(subtract(axis[1], axis[0]));
      if (!a || !direction || !axis || !physicalDirection) {
        for (const category of ["orientation-mismatch", "geometric-axis-deviation"] as const) emit(category, "not-evaluated", "declared-axes", id, ref);
        continue;
      }
      const angle = Math.atan2(magnitude(cross(direction, physicalDirection)), Math.abs(dot(direction, physicalDirection)));
      if (angle > 1e-3) emit("orientation-mismatch", "proven-divergence", "declared-axes", id, ref, axis.flat(), { value: angle, tolerance: 1e-3, unit: "rad" });
      const deviation = Math.max(...axis.map((point) => magnitude(cross(subtract(point, a), direction))));
      if (deviation > tolerance) emit("geometric-axis-deviation", "proven-divergence", "declared-axes", id, ref, axis.flat(), { value: deviation, tolerance, unit: "m" });
    }
  }
  return items;
}
