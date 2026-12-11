import type {
  MemberRelease,
  PhysicalAssociation,
  StructuralConnection,
  StructuralLoad,
  StructuralModel,
  StructuralProject,
  StructuralRigidLink,
  StructuralSupport,
} from "../model.ts";
import {
  computeKinematicFingerprint,
  computeModelFingerprint,
  computeTopologicalFingerprint,
} from "../validation/fingerprint.ts";
import type {
  ConnectivityNode,
  ConnectivityRelation,
  StructuralConnectivityGraph,
  StructuralIncidence,
} from "./types.ts";
import { evaluateSurfaceBoundary, evaluateSurfaceConnection, surfaceModelIndex } from "../surfaces/engine.ts";
import { evaluateSurfaceGeometry } from "../surfaces/geometry.ts";

interface GraphCacheEntry {
  readonly tolerance: number;
  readonly model: StructuralModel;
  readonly kinematicFingerprint: string;
  readonly modelFingerprint: string;
  readonly graph: StructuralConnectivityGraph;
}

const graphCache = new Map<string, GraphCacheEntry>();
const MAX_GRAPH_CACHE = 16;

function appendMap<K, V>(map: Map<K, V[]>, key: K, value: V) {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  list.push(value);
}

/**
 * CON-01 — Builds the derived StructuralConnectivityGraph from a canonical StructuralModel.
 * Pure TypeScript, zero Three.js/React dependencies, O(V + E) deterministic construction.
 * Cached by (model.id, kinematicFingerprint) so purely visual edits never rebuild the graph.
 */
export function buildConnectivityGraph(
  project: StructuralProject,
  model: StructuralModel,
): StructuralConnectivityGraph {
  const startMs = performance.now();
  const topologicalFingerprint = computeTopologicalFingerprint(model);
  const kinematicFingerprint = computeKinematicFingerprint(model);
  const modelFingerprint = computeModelFingerprint(project, model);

  const cached = graphCache.get(model.id);
  if (cached && cached.kinematicFingerprint === kinematicFingerprint && cached.tolerance === project.toleranceM
    && cached.model.physicalAssociations === model.physicalAssociations && cached.model.loads === model.loads) {
    if (cached.modelFingerprint === modelFingerprint) return cached.graph;
    // Topology & kinematics identical (e.g. only visual color/label/material changed):
    // reuse derived graph without rebuilding adjacency or incidence lists!
    return { ...cached.graph, modelFingerprint };
  }

  const nodeSet = new Set(model.nodes.map((n) => n.id));
  const adjacency = new Map<string, Set<string>>();
  const memberAdjacency = new Map<string, StructuralIncidence[]>();
  const rigidLinksByNode = new Map<string, StructuralRigidLink[]>();
  const supportsByNode = new Map<string, StructuralSupport[]>();
  const releasesByMember = new Map<string, MemberRelease[]>();
  const connectionsByNode = new Map<string, StructuralConnection[]>();
  const loadsByEntity = new Map<string, StructuralLoad[]>();
  const physicalByAnalytical = new Map<string, PhysicalAssociation[]>();
  const relations: ConnectivityRelation[] = [];
  const surfaceById = new Map(model.surfaces.flatMap((surface) => surface.type === "planar" ? [[surface.id, surface] as const] : [])
    .sort(([a], [b]) => a.localeCompare(b)));
  const surfaceAdjacency = new Map<string, string[]>();
  const surfaceSupports = new Map<string, string[]>();
  if (surfaceById.size) {
    const index = surfaceModelIndex(model);
    for (const surface of surfaceById.values()) {
      if (surface.confirmation !== "confirmed" || !evaluateSurfaceGeometry(surface, project.toleranceM).properties) continue;
      for (const boundary of surface.boundaries) {
        if (boundary.kind === "free-edge" || evaluateSurfaceBoundary(surface, boundary, project.toleranceM)) continue;
        appendMap(surfaceSupports, surface.id, boundary.id);
        relations.push({ id: `rel:srf:${boundary.id}`, dimension: boundary.domain.kind === "point" ? "0d-2d" : "1d-2d",
          kind: "support", sourceId: boundary.id, targetId: surface.id, directed: true });
      }
      for (const connection of surface.connections) {
        if (connection.confirmation !== "confirmed" || evaluateSurfaceConnection(surface, connection, index, project.toleranceM)) continue;
        const { kind, id } = connection.target;
        const other = kind === "surface" ? surfaceById.get(id) : undefined;
        if (other && (other.confirmation !== "confirmed" || !evaluateSurfaceGeometry(other, project.toleranceM).properties)) continue;
        const member = kind === "member" ? index.members.get(id) : undefined;
        for (const targetId of member ? [member.startNodeId, member.endNodeId] : [id]) {
          appendMap(surfaceAdjacency, surface.id, targetId);
          appendMap(surfaceAdjacency, targetId, surface.id);
        }
        relations.push({ id: `rel:srf:${connection.id}`, dimension: kind === "node" ? "0d-2d" : kind === "member" ? "1d-2d" : "2d-2d",
          kind: kind === "node" ? "surface-point-connection" : kind === "member" ? "surface-line-connection" : "surface-surface-connection",
          sourceId: id, targetId: surface.id, directed: false, metadata: { continuity: connection.continuity } });
      }
    }
  }

  for (const node of model.nodes) {
    adjacency.set(node.id, new Set());
    memberAdjacency.set(node.id, []);
    rigidLinksByNode.set(node.id, []);
    supportsByNode.set(node.id, []);
    connectionsByNode.set(node.id, []);
  }

  for (const assoc of model.physicalAssociations) {
    appendMap(physicalByAnalytical, assoc.analyticalId, assoc);
  }

  for (const release of model.releases) {
    appendMap(releasesByMember, release.memberId, release);
  }

  for (const support of model.supports) {
    if (support.target.kind === "node") {
      appendMap(supportsByNode, support.target.id, support);
      relations.push({
        id: `rel:sup:${support.id}`,
        dimension: "0d-0d",
        kind: "support",
        sourceId: support.id,
        targetId: support.target.id,
        directed: true,
      });
    } else if (support.target.kind === "surface") {
      relations.push({
        id: `rel:sup:${support.id}`,
        dimension: "0d-2d",
        kind: "surface-point-connection",
        sourceId: support.id,
        targetId: support.target.id,
        directed: true,
      });
    }
  }

  for (const conn of model.connections) {
    appendMap(connectionsByNode, conn.nodeId, conn);
    relations.push({
      id: `rel:conn:${conn.id}`,
      dimension: "0d-1d",
      kind: "explicit-connection",
      sourceId: conn.nodeId,
      targetId: conn.memberId,
      directed: false,
      metadata: { status: conn.status, ...(conn.end ? { end: conn.end } : {}) },
    });
  }

  for (const load of model.loads) {
    appendMap(loadsByEntity, load.target.id, load);
  }

  // Sort members deterministically so adjacency order is order-invariant
  const sortedMembers = [...model.members].sort((a, b) => a.id.localeCompare(b.id));
  for (const member of sortedMembers) {
    const memberReleases = releasesByMember.get(member.id) ?? [];
    const startRel = memberReleases.find((r) => r.end === "start");
    const endRel = memberReleases.find((r) => r.end === "end");
    const hasStartOffset = Boolean(member.endOffsetsM?.start);
    const hasEndOffset = Boolean(member.endOffsetsM?.end);

    if (nodeSet.has(member.startNodeId)) {
      memberAdjacency.get(member.startNodeId)!.push({
        memberId: member.id,
        nodeId: member.startNodeId,
        otherNodeId: member.endNodeId,
        end: "start",
        releaseId: startRel?.id,
        hasOffset: hasStartOffset,
      });
      relations.push({
        id: `rel:inc:${member.id}:start`,
        dimension: "0d-1d",
        kind: "member-incidence",
        sourceId: member.startNodeId,
        targetId: member.id,
        directed: false,
        metadata: { end: "start", memberType: member.type },
      });
      if (nodeSet.has(member.endNodeId) && member.startNodeId !== member.endNodeId) {
        adjacency.get(member.startNodeId)!.add(member.endNodeId);
      }
    }

    if (nodeSet.has(member.endNodeId)) {
      memberAdjacency.get(member.endNodeId)!.push({
        memberId: member.id,
        nodeId: member.endNodeId,
        otherNodeId: member.startNodeId,
        end: "end",
        releaseId: endRel?.id,
        hasOffset: hasEndOffset,
      });
      relations.push({
        id: `rel:inc:${member.id}:end`,
        dimension: "0d-1d",
        kind: "member-incidence",
        sourceId: member.endNodeId,
        targetId: member.id,
        directed: false,
        metadata: { end: "end", memberType: member.type },
      });
      if (nodeSet.has(member.startNodeId) && member.startNodeId !== member.endNodeId) {
        adjacency.get(member.endNodeId)!.add(member.startNodeId);
      }
    }

    if (startRel) {
      relations.push({
        id: `rel:release:${startRel.id}`,
        dimension: "0d-1d",
        kind: "release",
        sourceId: member.startNodeId,
        targetId: member.id,
        directed: false,
        metadata: { end: "start" },
      });
    }
    if (endRel) {
      relations.push({
        id: `rel:release:${endRel.id}`,
        dimension: "0d-1d",
        kind: "release",
        sourceId: member.endNodeId,
        targetId: member.id,
        directed: false,
        metadata: { end: "end" },
      });
    }
  }

  // Rigid links (0D–0D directed master -> slave kinematic constraints, undirected for topological connectivity)
  const sortedRigidLinks = [...(model.rigidLinks ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  for (const link of sortedRigidLinks) {
    if (nodeSet.has(link.masterNodeId)) appendMap(rigidLinksByNode, link.masterNodeId, link);
    if (nodeSet.has(link.slaveNodeId) && link.slaveNodeId !== link.masterNodeId) {
      appendMap(rigidLinksByNode, link.slaveNodeId, link);
    }
    if (nodeSet.has(link.masterNodeId) && nodeSet.has(link.slaveNodeId) && link.masterNodeId !== link.slaveNodeId) {
      adjacency.get(link.masterNodeId)!.add(link.slaveNodeId);
      adjacency.get(link.slaveNodeId)!.add(link.masterNodeId);
    }
    relations.push({
      id: `rel:rlink:${link.id}`,
      dimension: "0d-0d",
      kind: "rigid-link",
      sourceId: link.masterNodeId,
      targetId: link.slaveNodeId,
      directed: true,
      constrainedDofs: link.dofs,
      metadata: { kind: link.kind },
    });
  }

  // Build sorted ConnectivityNode list
  const sortedNodes = [...model.nodes].sort((a, b) => a.id.localeCompare(b.id));
  const nodes: ConnectivityNode[] = [];
  const nodeById = new Map<string, ConnectivityNode>();
  const adjacencyLists = new Map<string, readonly string[]>();

  for (const node of sortedNodes) {
    const incidences = memberAdjacency.get(node.id) ?? [];
    const incidentMemberIds = [...new Set(incidences.map((i) => i.memberId))];
    const links = rigidLinksByNode.get(node.id) ?? [];
    const sups = supportsByNode.get(node.id) ?? [];
    const conns = connectionsByNode.get(node.id) ?? [];
    const nLoads = (loadsByEntity.get(node.id) ?? []).filter((l) => l.target.kind === "node");
    const neighbors = [...(adjacency.get(node.id) ?? [])].sort((a, b) => a.localeCompare(b));
    adjacencyLists.set(node.id, neighbors);

    const cNode: ConnectivityNode = {
      id: node.id,
      label: node.label,
      position: node.position,
      degree: incidentMemberIds.length + links.length,
      incidentMemberIds,
      incidences,
      rigidLinkIds: links.map((l) => l.id),
      supportIds: sups.map((s) => s.id),
      connectionIds: conns.map((c) => c.id),
      nodalLoadIds: nLoads.map((l) => l.id),
      physicalAssociations: physicalByAnalytical.get(node.id) ?? [],
      isIsolated: incidentMemberIds.length === 0 && links.length === 0 && !surfaceAdjacency.has(node.id),
      hasSupport: sups.length > 0,
    };
    nodes.push(cNode);
    nodeById.set(node.id, cNode);
  }

  const graph: StructuralConnectivityGraph = {
    modelId: model.id,
    modelFingerprint,
    topologicalFingerprint,
    kinematicFingerprint,
    nodes,
    nodeById,
    adjacency: adjacencyLists,
    surfaceById,
    surfaceAdjacency,
    surfaceSupports,
    memberAdjacency,
    rigidLinksByNode,
    supportsByNode,
    releasesByMember,
    connectionsByNode,
    loadsByEntity,
    relations,
    buildDurationMs: Number((performance.now() - startMs).toFixed(3)),
  };

  if (graphCache.size >= MAX_GRAPH_CACHE) {
    const firstKey = graphCache.keys().next().value;
    if (firstKey !== undefined) graphCache.delete(firstKey);
  }
  graphCache.set(model.id, { tolerance: project.toleranceM, model, kinematicFingerprint, modelFingerprint, graph });
  return graph;
}

export function clearConnectivityGraphCache() {
  graphCache.clear();
}
