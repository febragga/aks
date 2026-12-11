import type { StructuralModel } from "../model.ts";
import type {
  ConnectedComponent,
  PotentialLoadPathReport,
  RigidLinkKinematicEvaluation,
  StructuralConnectivityGraph,
} from "./types.ts";

/**
 * CON-11 — Potential Load Path — Topological Inspection.
 *
 * STRICT ENGINEERING RESTRICTION:
 * Traces topological & kinematic reachability from a selected load, node, member,
 * component, support, or load case to potentially reachable external supports.
 * NEVER reports real load percentages, force flows, support reactions, or governing members!
 */
export function inspectPotentialLoadPath(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
  components: readonly ConnectedComponent[],
  rigidLinkEvaluations: readonly RigidLinkKinematicEvaluation[],
  selection: {
    readonly kind: PotentialLoadPathReport["sourceKind"];
    readonly id: string;
  },
): PotentialLoadPathReport {
  const disclaimer =
    "Potential Load Path — Topological Inspection only. Graph reachability (BFS) does NOT represent physical force distribution, support reaction shares, or internal effort intensity.";

  const memberById = new Map(model.members.map((m) => [m.id, m]));
  const loadById = new Map(model.loads.map((l) => [l.id, l]));
  const supportById = new Map(model.supports.map((s) => [s.id, s]));
  const compById = new Map(components.map((c) => [c.id, c]));
  const linkEvalById = new Map(rigidLinkEvaluations.map((e) => [e.linkId, e]));

  const originNodeSet = new Set<string>();
  let interruptionReason: string | undefined;

  if (selection.kind === "node") {
    if (graph.nodeById.has(selection.id)) originNodeSet.add(selection.id);
    else interruptionReason = "selected-node-not-found";
  } else if (selection.kind === "surface") {
    if (graph.surfaceById.get(selection.id)?.confirmation === "confirmed") originNodeSet.add(selection.id);
    else interruptionReason = "selected-surface-not-confirmed";
  } else if (selection.kind === "member") {
    const m = memberById.get(selection.id);
    if (m) {
      if (graph.nodeById.has(m.startNodeId)) originNodeSet.add(m.startNodeId);
      if (graph.nodeById.has(m.endNodeId)) originNodeSet.add(m.endNodeId);
    } else {
      interruptionReason = "selected-member-not-found";
    }
  } else if (selection.kind === "component") {
    const comp = compById.get(selection.id);
    if (comp) {
      for (const nId of comp.nodeIds) originNodeSet.add(nId);
      for (const id of comp.surfaceIds) if (graph.surfaceById.get(id)?.confirmation === "confirmed") originNodeSet.add(id);
    } else {
      interruptionReason = "selected-component-not-found";
    }
  } else if (selection.kind === "support") {
    const sup = supportById.get(selection.id);
    if (sup && sup.target.kind === "node" && graph.nodeById.has(sup.target.id)) {
      originNodeSet.add(sup.target.id);
    } else {
      interruptionReason = "selected-support-not-found-or-non-nodal";
    }
  } else if (selection.kind === "load") {
    const load = loadById.get(selection.id);
    if (!load) {
      interruptionReason = "selected-load-not-found";
    } else if (load.target.kind === "node" && graph.nodeById.has(load.target.id)) {
      originNodeSet.add(load.target.id);
    } else if (load.target.kind === "member") {
      const m = memberById.get(load.target.id);
      if (m) {
        if (graph.nodeById.has(m.startNodeId)) originNodeSet.add(m.startNodeId);
        if (graph.nodeById.has(m.endNodeId)) originNodeSet.add(m.endNodeId);
      } else {
        interruptionReason = "loaded-member-not-found";
      }
    } else if (load.action.type === "self-weight") {
      const targetMembers =
        load.action.scope?.mode === "members"
          ? load.action.scope.memberIds.map((id) => memberById.get(id)).filter((m): m is NonNullable<typeof m> => Boolean(m))
          : model.members;
      for (const m of targetMembers) {
        if (graph.nodeById.has(m.startNodeId)) originNodeSet.add(m.startNodeId);
        if (graph.nodeById.has(m.endNodeId)) originNodeSet.add(m.endNodeId);
      }
    } else {
      interruptionReason = "unsupported-surface-load-target-deferred-v043";
    }
  } else if (selection.kind === "load-case") {
    const caseLoads = model.loads.filter((l) => l.caseId === selection.id);
    if (caseLoads.length === 0) {
      interruptionReason = "load-case-has-no-loads";
    } else {
      for (const l of caseLoads) {
        if (l.target.kind === "node" && graph.nodeById.has(l.target.id)) {
          originNodeSet.add(l.target.id);
        } else if (l.target.kind === "member") {
          const m = memberById.get(l.target.id);
          if (m) {
            if (graph.nodeById.has(m.startNodeId)) originNodeSet.add(m.startNodeId);
            if (graph.nodeById.has(m.endNodeId)) originNodeSet.add(m.endNodeId);
          }
        } else if (l.action.type === "self-weight") {
          const targetMembers =
            l.action.scope?.mode === "members"
              ? l.action.scope.memberIds.map((id) => memberById.get(id)).filter((m): m is NonNullable<typeof m> => Boolean(m))
              : model.members;
          for (const m of targetMembers) {
            if (graph.nodeById.has(m.startNodeId)) originNodeSet.add(m.startNodeId);
            if (graph.nodeById.has(m.endNodeId)) originNodeSet.add(m.endNodeId);
          }
        }
      }
    }
  }

  const origins = [...originNodeSet].sort((a, b) => a.localeCompare(b));
  const originNodeIds = origins.filter((id) => graph.nodeById.has(id));
  if (origins.length === 0) {
    return {
      inspectionKind: "potential-load-path-topological",
      sourceKind: selection.kind,
      sourceId: selection.id,
      originNodeIds: [],
      reachableNodeIds: [],
      reachableMemberIds: [],
      reachableSurfaceIds: [],
      reachableRigidLinkIds: [],
      reachableSupportIds: [],
      involvedComponentIds: [],
      interrupted: true,
      interruptionReason: interruptionReason ?? "no-origin-nodes",
      ambiguousRelationIds: [],
      releaseBoundaryMemberIds: [],
      status: "inconclusive",
      disclaimer,
    };
  }

  // BFS traversal respecting detached 6-DOF releases (an end with all 3 translations released breaks force path!)
  const visitedNodes = new Set<string>(origins);
  const queue = [...origins];
  const reachableMembers = new Set<string>();
  const reachableLinks = new Set<string>();
  const reachableSupports = new Set<string>();
  const ambiguousRelations = new Set<string>();
  const releaseBoundaryMembers = new Set<string>();
  const surfaceMembers = new Map<string, string[]>();
  for (const relation of graph.relations) if (relation.kind === "surface-line-connection") {
    const members = surfaceMembers.get(relation.targetId) ?? [];
    members.push(relation.sourceId);
    surfaceMembers.set(relation.targetId, members);
  }

  for (let head = 0; head < queue.length; head++) {
    const nodeId = queue[head];
    for (const other of graph.surfaceAdjacency.get(nodeId) ?? []) if (!visitedNodes.has(other)) {
      visitedNodes.add(other);
      queue.push(other);
    }
    for (const id of graph.surfaceSupports.get(nodeId) ?? []) reachableSupports.add(id);
    for (const id of surfaceMembers.get(nodeId) ?? []) reachableMembers.add(id);
    const cNode = graph.nodeById.get(nodeId);
    if (!cNode) continue;

    for (const sId of cNode.supportIds) reachableSupports.add(sId);

    for (const inc of cNode.incidences) {
      const rels = graph.releasesByMember.get(inc.memberId) ?? [];
      if (rels.length > 0) releaseBoundaryMembers.add(inc.memberId);
      // Check if either end detaches all 3 translational DOFs (topological/kinematic break)
      const detached = rels.some(
        (r) => r.conditions.tx?.type === "free" && r.conditions.ty?.type === "free" && r.conditions.tz?.type === "free",
      );
      if (detached) {
        ambiguousRelations.add(inc.memberId);
        continue;
      }
      reachableMembers.add(inc.memberId);
      if (graph.nodeById.has(inc.otherNodeId) && !visitedNodes.has(inc.otherNodeId)) {
        visitedNodes.add(inc.otherNodeId);
        queue.push(inc.otherNodeId);
      }
    }

    for (const link of graph.rigidLinksByNode.get(nodeId) ?? []) {
      const ev = linkEvalById.get(link.id);
      if (ev && (ev.status === "error" || ev.status === "inconclusive")) {
        ambiguousRelations.add(link.id);
        if (ev.status === "error") continue;
      }
      reachableLinks.add(link.id);
      const other = link.masterNodeId === nodeId ? link.slaveNodeId : link.masterNodeId;
      if (graph.nodeById.has(other) && !visitedNodes.has(other)) {
        visitedNodes.add(other);
        queue.push(other);
      }
    }
  }

  const involvedComponentIds = components
    .filter((c) => c.nodeIds.some((nId) => visitedNodes.has(nId)) || c.surfaceIds.some((id) => visitedNodes.has(id)))
    .map((c) => c.id)
    .sort((a, b) => a.localeCompare(b));

  const hasSupports = reachableSupports.size > 0;
  const hasAmbiguity = ambiguousRelations.size > 0;
  const status: PotentialLoadPathReport["status"] = hasAmbiguity && !hasSupports
    ? "inconclusive"
    : hasSupports
      ? "supports-reachable"
      : "no-support-reachable";

  return {
    inspectionKind: "potential-load-path-topological",
    sourceKind: selection.kind,
    sourceId: selection.id,
    originNodeIds,
    reachableNodeIds: [...visitedNodes].filter((id) => graph.nodeById.has(id)).sort((a, b) => a.localeCompare(b)),
    reachableMemberIds: [...reachableMembers].sort((a, b) => a.localeCompare(b)),
    reachableSurfaceIds: [...visitedNodes].filter((id) => graph.surfaceById.has(id)).sort((a, b) => a.localeCompare(b)),
    reachableRigidLinkIds: [...reachableLinks].sort((a, b) => a.localeCompare(b)),
    reachableSupportIds: [...reachableSupports].sort((a, b) => a.localeCompare(b)),
    involvedComponentIds,
    interrupted: !hasSupports,
    interruptionReason: !hasSupports ? "no-topological-path-to-external-support" : undefined,
    ambiguousRelationIds: [...ambiguousRelations].sort((a, b) => a.localeCompare(b)),
    releaseBoundaryMemberIds: [...releaseBoundaryMembers].sort((a, b) => a.localeCompare(b)),
    status,
    disclaimer,
  };
}
