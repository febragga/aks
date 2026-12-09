import { cross, scale, vectorAxes } from "../geometry.ts";
import type { Frame, StructuralLoad, StructuralModel, StructuralSupport, Vector } from "../model.ts";

interface Pose {
  readonly point: (v: Vector) => Vector;
  readonly vector?: (v: Vector) => Vector;
  readonly reflected?: boolean;
}

function poseFrame(frame: Frame, pose: Pose): Frame {
  if (!pose.vector) return { ...frame, origin: pose.point(frame.origin) };
  const x = pose.vector(frame.x), z = pose.vector(frame.z);
  return { ...frame, origin: pose.point(frame.origin), x, y: cross(z, x), z };
}

function poseSupport(support: StructuralSupport, pose: Pose, mirrorGlobal: boolean) {
  const frame = support.frame ?? (mirrorGlobal ? { origin: [0, 0, 0] as Vector, x: vectorAxes[0],
    y: vectorAxes[1], z: vectorAxes[2], basis: "derived" as const } : undefined);
  return frame ? { ...support, frame: poseFrame(frame, pose) } : support;
}

function poseLoad(load: StructuralLoad, pose: Pose): StructuralLoad {
  const frame = typeof load.frame === "object" ? poseFrame(load.frame, pose) : load.frame;
  if (!pose.reflected || !pose.vector) return frame === load.frame ? load : { ...load, frame };
  const polar = (v?: Vector): Vector | undefined => v && (frame === "global" ? pose.vector!(v) : [v[0], -v[1], v[2]]);
  const axial = (v?: Vector): Vector | undefined => v && (frame === "global" ? scale(pose.vector!(v), -1) : [-v[0], v[1], -v[2]]);
  const a = load.action;
  switch (a.type) {
    case "point": return { ...load, frame, action: { ...a, forceN: polar(a.forceN), momentNm: axial(a.momentNm) } };
    case "line": {
      const metric = a.lengthMetric;
      const axis = metric?.kind === "projected" ? metric.projectionAxis : undefined;
      const projected = typeof axis === "string" ? vectorAxes[{"global-x": 0, "global-y": 1, "global-z": 2}[axis]] : axis;
      return { ...load, frame, action: { ...a, forceNPerM: polar(a.forceNPerM), endForceNPerM: polar(a.endForceNPerM),
        momentNmPerM: axial(a.momentNmPerM), endMomentNmPerM: axial(a.endMomentNmPerM),
        lengthMetric: projected ? { kind: "projected", projectionAxis: pose.vector(projected) } : metric } };
    }
    case "temperature": return { ...load, frame, action: { ...a, deltaY: a.deltaY === undefined ? undefined : -a.deltaY } };
    default: return load;
  }
}

export function poseActions(model: StructuralModel, nodeIds: ReadonlySet<string>, memberIds: ReadonlySet<string>, pose: Pose) {
  const matches = (target: StructuralLoad["target"]) => target.kind === "node" ? nodeIds.has(target.id)
    : target.kind === "member" && memberIds.has(target.id);
  if (pose.reflected && (model.connections.some((link) => nodeIds.has(link.nodeId) || memberIds.has(link.memberId))
    || model.loads.some((load) => matches(load.target) && (load.provenance.origin.startsWith("ifc")
      || ["displacement", "surface", "self-weight"].includes(load.action.type)))
    || model.supports.some((support) => matches(support.target) && (support.target.kind !== "node" || support.provenance.origin.startsWith("ifc")))))
    return;
  return { loads: model.loads.map((load) => matches(load.target) ? poseLoad(load, pose) : load),
    supports: model.supports.map((support) => matches(support.target) && support.target.kind === "node"
      ? poseSupport(support, pose, Boolean(pose.reflected)) : support) };
}

export function duplicateActions(model: StructuralModel, nodes: ReadonlyMap<string, string>,
  members: ReadonlyMap<string, string>, pose: Pose, makeId: () => string, includeLoads = false) {
  const copied = { origin: "user", method: pose.reflected ? "mirrored-mechanics" : "copied-boundary" } as const;
  const supports = model.supports.flatMap((support) => {
    const id = support.target.kind === "node" ? nodes.get(support.target.id) : undefined;
    return id ? [{ ...poseSupport(support, pose, Boolean(pose.reflected)), target: { kind: "node" as const, id },
      id: makeId(), provenance: copied }] : [];
  });
  const releases = model.releases.flatMap((release) => {
    const memberId = members.get(release.memberId);
    return memberId ? [{ ...release, id: makeId(), memberId, provenance: copied }] : [];
  });
  const loads = includeLoads ? model.loads.flatMap((load) => {
    const id = load.target.kind === "node" ? nodes.get(load.target.id) : load.target.kind === "member" ? members.get(load.target.id) : undefined;
    if (!id || !load.caseId || ["displacement", "surface", "self-weight"].includes(load.action.type)) return [];
    const transformed = poseLoad(load, pose);
    return [{ ...transformed, id: makeId(), target: { ...load.target, id },
      sourceActionId: load.sourceActionId ?? load.id, provenance: { ...copied, references: load.provenance.references } }];
  }) : [];
  return { supports, releases, loads };
}
