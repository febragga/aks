import { newStructuralProject, userProvenance, type MemberType, type SectionFamily, type StructuralProject, type StructuralSection, type Vector } from "./model.ts";
import { profiles } from "./sections/geometry.ts";

export const exampleIds = ["beam", "portal", "truss", "spatial", "disconnected"] as const;
export type StructuralExample = typeof exampleIds[number];

const definitions: Record<StructuralExample, { points: Vector[]; edges: [number, number, MemberType][] }> = {
  beam: { points: [[0, 0, 0], [4, 0, 0]], edges: [[0, 1, "beam"]] },
  portal: { points: [[0, 0, 0], [0, 0, 3], [6, 0, 3], [6, 0, 0]], edges: [[0, 1, "column"], [1, 2, "beam"], [3, 2, "column"]] },
  truss: { points: [[0, 0, 0], [6, 0, 0], [3, 0, 4]], edges: [[0, 1, "truss"], [1, 2, "truss"], [2, 0, "truss"]] },
  spatial: { points: [[0, 0, 0], [0, 0, 3], [6, 2, 3], [6, 2, 0], [0, 4, 0]],
    edges: [[0, 1, "column"], [1, 2, "beam"], [3, 2, "column"], [4, 2, "frame"]] },
  disconnected: { points: [[0, 0, 0], [2, 0, 0], [2, 0, 0], [4, 2, 0], [2.05, 0, 0]],
    edges: [[0, 1, "generic"], [2, 3, "generic"]] },
};

const exampleSections: Record<StructuralExample, readonly SectionFamily[]> = {
  beam: ["rectangle"], portal: ["i", "i", "i"], truss: ["chs", "shs", "rhs"],
  spatial: ["i", "rhs", "i", "chs"], disconnected: ["angle", "channel"],
};

export function structuralExample(example: StructuralExample, name: string, withSections = false, withMaterials = false): StructuralProject {
  const project = newStructuralProject(name, "aks-example-" + example);
  const model = project.models[0];
  const { points, edges } = definitions[example];
  const provenance = { ...userProvenance, method: "educational-example" };
  const materialId = model.id + "/material-reference";
  const nodes = points.map((position, i) => ({
    id: model.id + "/node-" + (i + 1), label: "N" + (i + 1), position, provenance,
  }));
  const assigned = withSections || withMaterials ? exampleSections[example] : [];
  const sections: StructuralSection[] = [...new Set(assigned)].map((family) => ({
    id: model.id + "/section-" + family, label: family.toUpperCase(), category: "parametric", revision: 1,
    provenance: { origin: "parametric", method: "educational-example" },
    definition: { family, dimensionsM: profiles[family] },
  }));
  if (assigned.length && example === "portal") sections.push({
    id: model.id + "/section-i-200", label: "I 200 × 100", category: "parametric", revision: 1,
    provenance: { origin: "parametric", method: "educational-example" },
    definition: { family: "i", dimensionsM: { b: .1, h: .2, tw: .006, tf: .01 } },
  });
  if (assigned.length && example === "disconnected") sections.push({
    id: model.id + "/section-tee", label: "TEE", category: "parametric", revision: 1,
    provenance: { origin: "parametric", method: "educational-example" },
    definition: { family: "tee", dimensionsM: profiles.tee },
  });
  const members = edges.map(([a, b, type], i) => ({
    id: model.id + "/member-" + (i + 1), label: "M" + (i + 1), startNodeId: nodes[a].id, endNodeId: nodes[b].id, type, provenance,
    ...(assigned[i] ? { sectionId: model.id + "/section-" + (example === "portal" && i === 1 ? "i-200" : assigned[i]) } : {}),
    ...(withMaterials && { materialId }),
  }));
  const materials = withMaterials ? [{ id: materialId, label: "E = 200 GPa · ν = 0.30 · ρ = 7850 kg/m³", provenance,
    category: "generic", constitutiveModel: "linear-isotropic", elastic: { ePa: 200e9, poisson: 0.3 }, densityKgM3: 7850, revision: 1 }] : [];
  return { ...project, models: [{ ...model, nodes, members, sections, materials }] };
}
