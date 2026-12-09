import { structuralExample } from "../examples.ts";
import type { LoadCase, StructuralLoad, StructuralLoadAction, StructuralProject, StructuralSupport, SupportPreset } from "../model.ts";
import { releaseConditions, supportConditions } from "../supports/conditions.ts";

export const loadExampleIds = ["simple-beam", "cantilever", "elastic-beam", "triangular-beam", "plane-frame", "space-frame",
  "released-truss", "projected-roof", "self-weight", "thermal", "combined", "incomplete"] as const;
export type LoadExampleId = typeof loadExampleIds[number];

export function loadExample(id: LoadExampleId, name: string): StructuralProject {
  const geometry = id === "plane-frame" ? "portal" : id === "space-frame" ? "spatial"
    : id === "released-truss" || id === "projected-roof" ? "truss" : "beam";
  const project = structuralExample(geometry, name, true, true);
  const source = project.models[0];
  const provenance = { origin: "user", method: "educational-example" } as const;
  const modelId = source.id;
  const example = (suffix: string, label: string) => ({ id: modelId + "/loading/" + suffix, label, provenance });
  const g: LoadCase = { ...example("case-g", "G"), category: "dead" };
  const q: LoadCase = { ...example("case-q", "Q"), category: "live" };
  const t: LoadCase = { ...example("case-t", "T"), category: "thermal" };
  const w: LoadCase = { ...example("case-w", "W"), category: "wind" };
  const nodeById = new Map(source.nodes.map((n) => [n.id, n.position]));
  const members = source.members.map((member) => {
    const a = nodeById.get(member.startNodeId), b = nodeById.get(member.endNodeId);
    const dx = a && b ? b[0] - a[0] : 1, dy = a && b ? b[1] - a[1] : 0, dz = a && b ? b[2] - a[2] : 0;
    const len = Math.hypot(dx, dy, dz);
    const vertical = len > 0 && Math.abs(dz) > 0.99 * len;
    return { ...member, referenceZ: (vertical ? [1, 0, 0] : [0, 0, 1]) as readonly [number, number, number] };
  });
  const main = members[id === "projected-roof" || geometry === "portal" || geometry === "spatial" ? 1 : 0];
  const first = source.nodes[0];
  const second = source.nodes[geometry === "portal" || geometry === "spatial" ? 3 : 1];
  const support = (nodeId: string, preset: SupportPreset): StructuralSupport => ({ ...example("support-" + nodeId, "S " + (nodeId === first.id ? "A" : "B")),
    target: { kind: "node", id: nodeId }, preset, conditions: preset === "elastic" ? { ...supportConditions("pinned"), tz: { type: "spring", stiffness: 150000 } }
      : supportConditions(preset) });
  const supports = id === "cantilever" ? [support(first.id, "fixed")] : id === "plane-frame" || id === "space-frame"
    ? [support(first.id, "fixed"), support(second.id, "fixed"), ...(geometry === "spatial" ? [support(source.nodes[4].id, "pinned")] : [])]
    : [support(first.id, "pinned"), support(second.id, id === "elastic-beam" ? "elastic" : "roller-normal-z")];
  const load = (suffix: string, label: string, caseId: string, action: StructuralLoadAction,
    target: StructuralLoad["target"] = { kind: "member", id: main.id }, frame: StructuralLoad["frame"] = "global"): StructuralLoad =>
    ({ ...example(suffix, label), caseId, action, frame, target });
  const uniform = load("uniform", "qz", q.id, { type: "line", forceNPerM: [0, 0, -4000], spanBasis: "centerline" });
  const loads: readonly StructuralLoad[] = id === "triangular-beam"
    ? [load("triangle", "qz 0 → −12 kN/m", q.id, { type: "line", forceNPerM: [0, 0, 0], endForceNPerM: [0, 0, -12000] })]
    : id === "projected-roof" ? [load("projected", "qz · XY", w.id, { type: "line", forceNPerM: [0, 0, -10000],
      lengthMetric: { kind: "projected", projectionAxis: "global-z" } })]
    : id === "self-weight" || id === "incomplete" ? [load("gravity", "g", g.id, { type: "self-weight", accelerationMS2: [0, 0, -9.80665],
      scope: { mode: "all-members" } }, { kind: "model", id: modelId })]
    : id === "thermal" ? [load("thermal", "ΔT / ΔTz", t.id, { type: "temperature", changeK: 30, deltaZ: 12,
      gradientBasis: "face-delta-k" }, undefined, "local")]
    : id === "cantilever" ? [load("cantilever-tip", "Fz", q.id, { type: "point", forceN: [0, 0, -6000] }, { kind: "node", id: second.id })]
    : id === "combined" ? [uniform, load("negative", "Fz · G", g.id, { type: "point", forceN: [0, 0, -10000],
      positionBasis: "relative", position: .5 })] : [uniform];
  return { ...project, id: "aks-load-example-" + id, revisionId: "aks-load-example-" + id + "/1",
    models: [{ ...source, label: name, members: id === "incomplete" ? members.map((member) => ({ ...member, materialId: undefined })) : members,
      materials: source.materials.map((material) => ({ ...material, thermalExpansionPerK: 12e-6 })),
      supports, loads, loadCases: [g, q, t, w].filter((entry) => loads.some((action) => action.caseId === entry.id)),
      releases: id === "released-truss" ? members.flatMap((member, i) => (["start", "end"] as const).map((end) =>
        ({ ...example("release-" + i + "-" + end, "My/Mz"), memberId: member.id, end,
          preset: "pinned-bending" as const, conditions: releaseConditions("pinned-bending") }))) : [],
      combinations: id === "combined" ? [{ ...example("combination", "1.2 G + 1.6 Q"), method: "linear-superposition",
        limitState: "custom", factors: [{ caseId: g.id, factor: 1.2 }, { caseId: q.id, factor: 1.6 }] }] : [],
    }],
  };
}
