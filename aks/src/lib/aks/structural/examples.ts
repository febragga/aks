import { newStructuralProject, userProvenance, type MemberType, type StructuralProject, type Vector } from "./model.ts";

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

export function structuralExample(example: StructuralExample, name: string): StructuralProject {
  const project = newStructuralProject(name, "aks-example-" + example);
  const model = project.models[0];
  const { points, edges } = definitions[example];
  const provenance = { ...userProvenance, method: "educational-example" };
  const nodes = points.map((position, i) => ({
    id: model.id + "/node-" + (i + 1), label: "N" + (i + 1), position, provenance,
  }));
  const members = edges.map(([a, b, type], i) => ({
    id: model.id + "/member-" + (i + 1), label: "M" + (i + 1), startNodeId: nodes[a].id, endNodeId: nodes[b].id, type, provenance,
  }));
  return { ...project, models: [{ ...model, nodes, members }] };
}
