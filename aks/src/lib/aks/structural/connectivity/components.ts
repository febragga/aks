import { distance, finiteVector } from "../geometry.ts";
import type { SourceReference, StructuralModel, Vector } from "../model.ts";
import { stableHash } from "../validation/fingerprint.ts";
import { surfaceToWorld } from "../surfaces/geometry.ts";
import type {
  BoundingBox3D,
  ComponentConnectivityStatus,
  ConnectedComponent,
  StructuralConnectivityGraph,
} from "./types.ts";

/**
 * CON-02 — Deterministic connected component identification (BFS over canonical node order).
 * Entity-order invariant: sorting node IDs guarantees identical component IDs and ordering
 * regardless of array permutation in StructuralModel.
 */
export function computeConnectedComponents(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
  coincidentToleranceM = 1e-3,
): readonly ConnectedComponent[] {
  const visited = new Set<string>();
  const rawComponents: {
    readonly nodeIds: string[];
    readonly surfaceIds: string[];
    readonly memberIds: string[];
    readonly rigidLinkIds: string[];
    readonly supportIds: string[];
    readonly loadIds: string[];
    readonly ifcReferences: SourceReference[];
    readonly boundingBox: BoundingBox3D | null;
    readonly hasKinematicReleases: boolean;
  }[] = [];

  const nodeToComponentIdx = new Map<string, number>();

  const seeds = [...graph.nodes.map(({ id }) => id), ...graph.surfaceById.keys()];
  for (const startId of seeds) {
    if (visited.has(startId)) continue;
    const compIdx = rawComponents.length;
    const queue: string[] = [startId];
    visited.add(startId);

    const nodeIds: string[] = [];
    const surfaceIds: string[] = [];
    const memberSet = new Set<string>();
    const linkSet = new Set<string>();
    const supportSet = new Set<string>();
    const loadSet = new Set<string>();
    const ifcRefMap = new Map<string, SourceReference>();
    let hasKinematicReleases = false;

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let hasFinitePos = false;
    function addPosition(position: Vector) {
      if (!finiteVector(position)) return;
      hasFinitePos = true;
      minX = Math.min(minX, position[0]); minY = Math.min(minY, position[1]); minZ = Math.min(minZ, position[2]);
      maxX = Math.max(maxX, position[0]); maxY = Math.max(maxY, position[1]); maxZ = Math.max(maxZ, position[2]);
    }

    for (let head = 0; head < queue.length; head++) {
      const currentId = queue[head];
      const cNode = graph.nodeById.get(currentId);
      if (cNode) {
        nodeIds.push(currentId);
        nodeToComponentIdx.set(currentId, compIdx);
        addPosition(cNode.position);
        for (const mId of cNode.incidentMemberIds) memberSet.add(mId);
        for (const lId of cNode.rigidLinkIds) linkSet.add(lId);
        for (const sId of cNode.supportIds) supportSet.add(sId);
        for (const ldId of cNode.nodalLoadIds) loadSet.add(ldId);
        for (const assoc of cNode.physicalAssociations) {
          ifcRefMap.set(`${assoc.physical.sourceId}:${assoc.physical.expressId}`, assoc.physical);
        }
      } else {
        const surface = graph.surfaceById.get(currentId);
        if (!surface) continue;
        surfaceIds.push(currentId);
        for (const point of surface.outer) addPosition(surfaceToWorld(surface.frame, point));
        for (const id of graph.surfaceSupports.get(currentId) ?? []) supportSet.add(id);
        for (const load of graph.loadsByEntity.get(currentId) ?? []) loadSet.add(load.id);
      }

      for (const neighbor of [...(graph.adjacency.get(currentId) ?? []), ...(graph.surfaceAdjacency.get(currentId) ?? [])]) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }

    nodeIds.sort((a, b) => a.localeCompare(b));
    surfaceIds.sort((a, b) => a.localeCompare(b));
    const memberIds = [...memberSet].sort((a, b) => a.localeCompare(b));
    const rigidLinkIds = [...linkSet].sort((a, b) => a.localeCompare(b));

    for (const mId of memberIds) {
      if ((graph.releasesByMember.get(mId)?.length ?? 0) > 0) hasKinematicReleases = true;
      for (const load of graph.loadsByEntity.get(mId) ?? []) loadSet.add(load.id);
    }
    // Check model-level self-weight loads affecting members or surfaces in this component
    for (const load of model.loads) {
      if (load.action.type === "self-weight" && load.active !== false) {
        const scope = load.action.scope;
        if (memberIds.length > 0) {
          if (!scope || scope.mode === "all-members" || scope.mode === "all-structural") {
            loadSet.add(load.id);
          } else if (scope.mode === "members" && scope.memberIds.some((id) => memberSet.has(id))) {
            loadSet.add(load.id);
          }
        }
        if (surfaceIds.length > 0 && scope) {
          if (scope.mode === "all-surfaces" || scope.mode === "all-structural") {
            loadSet.add(load.id);
          } else if (scope.mode === "surfaces" && scope.surfaceIds.some((id) => surfaceIds.includes(id))) {
            loadSet.add(load.id);
          }
        }
      }
    }
    for (const assoc of model.physicalAssociations) {
      if (memberSet.has(assoc.analyticalId) || surfaceIds.includes(assoc.analyticalId)) {
        ifcRefMap.set(`${assoc.physical.sourceId}:${assoc.physical.expressId}`, assoc.physical);
      }
    }

    const supportIds = [...supportSet].sort((a, b) => a.localeCompare(b));
    const loadIds = [...loadSet].sort((a, b) => a.localeCompare(b));
    const ifcReferences = [...ifcRefMap.values()].sort((a, b) =>
      `${a.sourceId}:${a.expressId}`.localeCompare(`${b.sourceId}:${b.expressId}`),
    );

    rawComponents.push({
      nodeIds,
      surfaceIds,
      memberIds,
      rigidLinkIds,
      supportIds,
      loadIds,
      ifcReferences,
      boundingBox: hasFinitePos ? { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] } : null,
      hasKinematicReleases,
    });
  }

  // Detect coincident nodes belonging to distinct components via 3D spatial hash
  const coincidentPairs = new Map<number, Set<number>>();
  if (rawComponents.length > 1) {
    const cellSize = Math.max(coincidentToleranceM, 1e-6);
    const cells = new Map<string, { nodeId: string; compIdx: number; pos: Vector }[]>();
    for (const cNode of graph.nodes) {
      if (!finiteVector(cNode.position)) continue;
      const compIdx = nodeToComponentIdx.get(cNode.id);
      if (compIdx === undefined) continue;
      const cx = Math.floor(cNode.position[0] / cellSize);
      const cy = Math.floor(cNode.position[1] / cellSize);
      const cz = Math.floor(cNode.position[2] / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const bucket = cells.get(`${cx + dx},${cy + dy},${cz + dz}`);
            if (!bucket) continue;
            for (const other of bucket) {
              if (other.compIdx === compIdx) continue;
              if (distance(cNode.position, other.pos) <= coincidentToleranceM) {
                let s1 = coincidentPairs.get(compIdx);
                if (!s1) { s1 = new Set(); coincidentPairs.set(compIdx, s1); }
                s1.add(other.compIdx);
                let s2 = coincidentPairs.get(other.compIdx);
                if (!s2) { s2 = new Set(); coincidentPairs.set(other.compIdx, s2); }
                s2.add(compIdx);
              }
            }
          }
        }
      }
      const key = `${cx},${cy},${cz}`;
      let list = cells.get(key);
      if (!list) { list = []; cells.set(key, list); }
      if (list.length < 32) list.push({ nodeId: cNode.id, compIdx, pos: cNode.position });
    }
  }

  const componentIds = rawComponents.map((rc) => `comp:${stableHash(JSON.stringify([rc.nodeIds, rc.memberIds, ...(rc.surfaceIds.length ? [rc.surfaceIds] : [])]))}`);

  const totalSupportedComponents = rawComponents.filter((rc) => rc.supportIds.length > 0).length;

  return rawComponents.map((rc, idx): ConnectedComponent => {
    const hasSupports = rc.supportIds.length > 0;
    const hasLoads = rc.loadIds.length > 0;
    const coincidentOtherComponentIds = [...(coincidentPairs.get(idx) ?? [])]
      .map((otherIdx) => componentIds[otherIdx])
      .sort((a, b) => a.localeCompare(b));

    let status: ComponentConnectivityStatus;
    if (!rc.surfaceIds.length && rc.nodeIds.length === 1 && rc.memberIds.length === 0 && rc.rigidLinkIds.length === 0) {
      status = "isolated-node";
    } else if (!rc.surfaceIds.length && rc.memberIds.length === 1 && !hasSupports && !hasLoads) {
      status = "isolated-member";
    } else if (!hasSupports && hasLoads) {
      status = "loaded-unsupported";
    } else if (!hasSupports) {
      status = "unsupported";
    } else if (totalSupportedComponents > 1 && coincidentOtherComponentIds.length === 0) {
      // Multiple supported, spatially separated sub-structures (e.g. expansion joint / separate buildings)
      status = "independent-substructure";
    } else {
      status = "supported";
    }

    return {
      id: componentIds[idx],
      index: idx + 1,
      nodeIds: rc.nodeIds,
      surfaceIds: rc.surfaceIds,
      memberIds: rc.memberIds,
      rigidLinkIds: rc.rigidLinkIds,
      supportIds: rc.supportIds,
      loadIds: rc.loadIds,
      ifcReferences: rc.ifcReferences,
      boundingBox: rc.boundingBox,
      status,
      hasSupports,
      hasLoads,
      hasKinematicReleases: rc.hasKinematicReleases,
      coincidentOtherComponentIds,
      fingerprint: `cfp:${stableHash(JSON.stringify([rc.nodeIds, rc.memberIds, rc.rigidLinkIds, rc.supportIds, rc.loadIds, ...(rc.surfaceIds.length ? [rc.surfaceIds] : [])]))}`,
    };
  });
}
