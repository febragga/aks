import {
  add,
  cleanZero,
  distance,
  finiteVector,
  lerp,
  projectPointOnSegment,
  scale,
} from "../geometry.ts";
import {
  executeStructuralCommand,
  runStructuralTransaction,
  type CommandExecutionResult,
  type MergeTargetPolicy,
  type SplitMode,
  type StructuralCommand,
} from "../commands.ts";
import type { StructuralModel, StructuralNode, StructuralProject, Vector } from "../model.ts";
import { validConditions } from "../supports/conditions.ts";
import { computeModelFingerprint, stableHash } from "../validation/fingerprint.ts";
import type {
  IntersectionRecord,
  MergeCandidateGroup,
  MergeConflict,
  MergePreview,
  SplitPreview,
} from "./types.ts";

/**
 * CON-03 — Non-transitive diameter-bounded candidate clustering using 3D spatial hashing.
 * Policy: Two nodes belong to the same MergeCandidateGroup ONLY IF every pair inside the
 * group satisfies `distance(u, v) <= toleranceM` (complete-linkage clique).
 * If A~B and B~C within tolerance, but distance(A, C) > toleranceM, C is split into a
 * separate cluster (never transitively chained!) and `transitiveSplitCount` is recorded.
 */
export function detectMergeCandidates(
  model: StructuralModel,
  toleranceM = 1e-3,
): readonly MergeCandidateGroup[] {
  const validNodes = [...model.nodes]
    .filter((n) => finiteVector(n.position))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (validNodes.length < 2) return [];

  const cellSize = Math.max(toleranceM, 1e-6);
  const cells = new Map<string, StructuralNode[]>();
  const neighbors = new Map<string, Set<string>>();

  for (const node of validNodes) {
    const cx = Math.floor(node.position[0] / cellSize);
    const cy = Math.floor(node.position[1] / cellSize);
    const cz = Math.floor(node.position[2] / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = cells.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!bucket) continue;
          for (const other of bucket) {
            if (distance(node.position, other.position) <= toleranceM) {
              let s1 = neighbors.get(node.id);
              if (!s1) { s1 = new Set(); neighbors.set(node.id, s1); }
              s1.add(other.id);
              let s2 = neighbors.get(other.id);
              if (!s2) { s2 = new Set(); neighbors.set(other.id, s2); }
              s2.add(node.id);
            }
          }
        }
      }
    }
    const key = `${cx},${cy},${cz}`;
    let list = cells.get(key);
    if (!list) { list = []; cells.set(key, list); }
    if (list.length < 32) list.push(node);
  }

  const nodeById = new Map(validNodes.map((n) => [n.id, n]));
  const assigned = new Set<string>();
  const groups: MergeCandidateGroup[] = [];

  for (const seed of validNodes) {
    if (assigned.has(seed.id)) continue;
    const adj = neighbors.get(seed.id);
    if (!adj || adj.size === 0) continue;

    // Collect full transitive neighborhood first to count non-transitive splits accurately
    const transitiveVisited = new Set<string>([seed.id]);
    const queue = [seed.id];
    for (let head = 0; head < queue.length; head++) {
      for (const nxt of neighbors.get(queue[head]) ?? []) {
        if (!assigned.has(nxt) && !transitiveVisited.has(nxt)) {
          transitiveVisited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    // Complete-linkage greedy clique seeded at `seed` (deterministic sorted order)
    const clique: StructuralNode[] = [seed];
    const candidates = [...adj]
      .filter((id) => !assigned.has(id))
      .sort((a, b) => a.localeCompare(b));

    for (const candId of candidates) {
      const cand = nodeById.get(candId)!;
      const withinAll = clique.every((member) => distance(member.position, cand.position) <= toleranceM);
      if (withinAll) clique.push(cand);
    }

    if (clique.length < 2) continue;
    for (const n of clique) assigned.add(n.id);

    const sortedIds = clique.map((n) => n.id).sort((a, b) => a.localeCompare(b));
    let maxDist = 0;
    for (let i = 0; i < clique.length; i++) {
      for (let j = i + 1; j < clique.length; j++) {
        const d = distance(clique[i].position, clique[j].position);
        if (d > maxDist) maxDist = d;
      }
    }
    const sum = clique.reduce<Vector>((acc, n) => add(acc, n.position), [0, 0, 0]);
    const centroid = cleanZero(scale(sum, 1 / clique.length));

    // Prefer a node with an existing support or IFC provenance as recommended survivor
    const supportedSet = new Set(model.supports.filter((s) => s.target.kind === "node").map((s) => s.target.id));
    const recommendedSurvivorId =
      sortedIds.find((id) => supportedSet.has(id)) ??
      sortedIds.find((id) => nodeById.get(id)?.provenance.origin.startsWith("ifc")) ??
      sortedIds[0];

    groups.push({
      id: `mgrp:${stableHash(JSON.stringify(sortedIds))}`,
      nodeIds: sortedIds,
      maxPairwiseDistanceM: maxDist,
      centroid,
      transitiveSplitCount: Math.max(0, transitiveVisited.size - clique.length),
      recommendedSurvivorId,
    });
  }

  return groups.sort((a, b) => a.id.localeCompare(b.id));
}

export function previewNodeMerge(
  project: StructuralProject,
  modelId: string,
  nodeIds: readonly string[],
  policy: MergeTargetPolicy,
  options?: {
    readonly removeDuplicateMembers?: boolean;
    readonly deduplicateIdenticalSupports?: boolean;
    readonly retargetCompatibleNodalLoads?: boolean;
    readonly aggregateCompatibleNodalLoads?: boolean;
  },
): MergePreview {
  const model = project.models.find((m) => m.id === modelId);
  const uniqueIds = [...new Set(nodeIds)];
  if (!model || uniqueIds.length < 2) {
    return {
      valid: false,
      modelFingerprint: model ? computeModelFingerprint(project, model) : "",
      nodeIds: uniqueIds,
      survivorNodeId: uniqueIds[0] ?? "",
      targetPosition: [0, 0, 0],
      maxDistanceM: 0,
      affectedMemberIds: [],
      affectedSupportIds: [],
      affectedLoadIds: [],
      affectedRigidLinkIds: [],
      conflicts: [{ code: "degenerate-member", severity: "error", entityIds: uniqueIds, detail: "At least two valid nodes are required." }],
      commands: [],
    };
  }

  const fingerprint = computeModelFingerprint(project, model);
  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const nodes: StructuralNode[] = [];
  for (const id of uniqueIds) {
    const n = nodeById.get(id);
    if (!n) {
      return {
        valid: false,
        modelFingerprint: fingerprint,
        nodeIds: uniqueIds,
        survivorNodeId: "",
        targetPosition: [0, 0, 0],
        maxDistanceM: 0,
        affectedMemberIds: [],
        affectedSupportIds: [],
        affectedLoadIds: [],
        affectedRigidLinkIds: [],
        conflicts: [{ code: "degenerate-member", severity: "error", entityIds: [id], detail: `Node ${id} does not exist.` }],
        commands: [],
      };
    }
    nodes.push(n);
  }

  let survivor: StructuralNode;
  let targetPos: Vector;
  if (policy.kind === "first") {
    survivor = nodes[0];
    targetPos = survivor.position;
  } else if (policy.kind === "last") {
    survivor = nodes[nodes.length - 1];
    targetPos = survivor.position;
  } else if (policy.kind === "target") {
    survivor = nodes.find((n) => n.id === policy.nodeId) ?? nodes[0];
    targetPos = survivor.position;
  } else {
    survivor = nodes[0];
    const sum = nodes.reduce<Vector>((acc, n) => add(acc, n.position), [0, 0, 0]);
    targetPos = cleanZero(scale(sum, 1 / nodes.length));
  }

  let maxDistanceM = 0;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = distance(nodes[i].position, nodes[j].position);
      if (d > maxDistanceM) maxDistanceM = d;
    }
  }

  const mergeSet = new Set(uniqueIds);
  const removedSet = new Set(uniqueIds.filter((id) => id !== survivor.id));
  const conflicts: MergeConflict[] = [];

  // 1. Degenerate members (both endpoints in merge set)
  const affectedMembers = model.members.filter((m) => mergeSet.has(m.startNodeId) || mergeSet.has(m.endNodeId));
  for (const m of affectedMembers) {
    if (mergeSet.has(m.startNodeId) && mergeSet.has(m.endNodeId)) {
      conflicts.push({
        code: "degenerate-member",
        severity: "error",
        entityIds: [m.id],
        detail: `Member ${m.label} would collapse to zero length.`,
      });
    }
  }

  // 2. Duplicate members created after remapping
  const remappedPairs = new Map<string, string>();
  for (const m of model.members) {
    const s = removedSet.has(m.startNodeId) ? survivor.id : m.startNodeId;
    const e = removedSet.has(m.endNodeId) ? survivor.id : m.endNodeId;
    if (s === e) continue;
    const key = [s, e].sort().join("|");
    const prev = remappedPairs.get(key);
    if (prev) {
      conflicts.push({
        code: "duplicate-member",
        severity: "warning",
        entityIds: [prev, m.id],
        detail: `Merging creates overlapping topology between members ${prev} and ${m.id}.`,
      });
    } else {
      remappedPairs.set(key, m.id);
    }
  }

  // 3. Supports on merged nodes
  const affectedSupports = model.supports.filter((s) => s.target.kind === "node" && mergeSet.has(s.target.id));
  const distinctSupNodes = new Set(affectedSupports.map((s) => s.target.id));
  if (distinctSupNodes.size > 1) {
    const sig0 = JSON.stringify({ c: affectedSupports[0].conditions, f: affectedSupports[0].frame ?? null });
    const allIdentical = affectedSupports.every((s) => JSON.stringify({ c: s.conditions, f: s.frame ?? null }) === sig0);
    if (!(options?.deduplicateIdenticalSupports && allIdentical)) {
      conflicts.push({
        code: "conflicting-supports",
        severity: "error",
        entityIds: affectedSupports.map((s) => s.id),
        detail: allIdentical
          ? "Identical supports exist on multiple merged nodes; enable deduplicateIdenticalSupports to keep one."
          : "Conflicting support boundary conditions across merged nodes cannot be automatically combined.",
      });
    }
  }

  // 4. Nodal loads on merged nodes
  const affectedLoads = model.loads.filter((l) => l.target.kind === "node" && mergeSet.has(l.target.id));
  const distinctLoadNodes = new Set(affectedLoads.map((l) => l.target.id));
  if (distinctLoadNodes.size > 1 && !options?.retargetCompatibleNodalLoads && !options?.aggregateCompatibleNodalLoads) {
    conflicts.push({
      code: "conflicting-nodal-loads",
      severity: "error",
      entityIds: affectedLoads.map((l) => l.id),
      detail: "Multiple merged nodes carry nodal loads; explicit retarget/aggregation confirmation is required.",
    });
  }

  // 5. Rigid links collapsing or spanning intentional eccentricity
  const affectedRigidLinks = (model.rigidLinks ?? []).filter(
    (rl) => mergeSet.has(rl.masterNodeId) || mergeSet.has(rl.slaveNodeId),
  );
  for (const rl of affectedRigidLinks) {
    if (mergeSet.has(rl.masterNodeId) && mergeSet.has(rl.slaveNodeId)) {
      conflicts.push({
        code: "degenerate-rigid-link",
        severity: "error",
        entityIds: [rl.id],
        detail: `Rigid link ${rl.label} connects nodes inside the merge set (intentional discontinuity/eccentricity).`,
      });
    }
  }

  // 6. Import diagnostic protection
  if (model.importDiagnostics.some((d) => d.entityId && removedSet.has(d.entityId))) {
    conflicts.push({
      code: "ifc-evidence-protected",
      severity: "error",
      entityIds: [...removedSet],
      detail: "Removed node is referenced by preserved IFC import diagnostics.",
    });
  }

  const hasBlockingError = conflicts.some((c) => c.severity === "error");
  const cmd: StructuralCommand = {
    type: "merge-nodes",
    nodeIds: uniqueIds,
    policy,
    ...(options?.removeDuplicateMembers ? { removeDuplicateMembers: true } : {}),
    ...(options?.deduplicateIdenticalSupports ? { deduplicateIdenticalSupports: true } : {}),
    ...(options?.retargetCompatibleNodalLoads ? { retargetCompatibleNodalLoads: true } : {}),
    ...(options?.aggregateCompatibleNodalLoads ? { aggregateCompatibleNodalLoads: true } : {}),
  };

  return {
    valid: !hasBlockingError,
    modelFingerprint: fingerprint,
    nodeIds: uniqueIds,
    survivorNodeId: survivor.id,
    targetPosition: targetPos,
    maxDistanceM,
    affectedMemberIds: affectedMembers.map((m) => m.id),
    affectedSupportIds: affectedSupports.map((s) => s.id),
    affectedLoadIds: affectedLoads.map((l) => l.id),
    affectedRigidLinkIds: affectedRigidLinks.map((rl) => rl.id),
    conflicts,
    commands: hasBlockingError ? [] : [cmd],
  };
}

export function executeNodeMerge(
  project: StructuralProject,
  modelId: string,
  preview: MergePreview,
):
  | { readonly ok: true; readonly execution: Extract<CommandExecutionResult, { readonly ok: true }> }
  | { readonly ok: false; readonly error: "stale-revision" | "invalid-preview" | string } {
  const model = project.models.find((m) => m.id === modelId);
  if (!model) return { ok: false, error: "unknown-model" };
  if (computeModelFingerprint(project, model) !== preview.modelFingerprint) {
    return { ok: false, error: "stale-revision" };
  }
  if (!preview.valid || preview.commands.length === 0) {
    return { ok: false, error: "invalid-preview" };
  }
  const res = executeStructuralCommand(project, modelId, preview.commands[0]);
  return res.ok ? { ok: true, execution: res } : { ok: false, error: res.error };
}

export function previewMemberSplit(
  project: StructuralProject,
  modelId: string,
  memberId: string,
  mode: SplitMode,
  options?: { readonly convertCoincidentPointLoadsToNodal?: boolean },
): SplitPreview {
  const model = project.models.find((m) => m.id === modelId);
  const fingerprint = model ? computeModelFingerprint(project, model) : "";
  const fail = (blockedReason: string): SplitPreview => ({
    valid: false,
    modelFingerprint: fingerprint,
    memberId,
    splitPoints: [],
    parameters: [],
    resultingSegmentCount: 1,
    preservedReleasesCount: 0,
    remappedLoadsCount: 0,
    preservedPhysicalAssociationsCount: 0,
    hasEndOffsets: false,
    blockedReason,
    commands: [],
  });

  if (!model) return fail("unknown-model");
  const member = model.members.find((m) => m.id === memberId);
  if (!member) return fail("missing-member");
  const start = model.nodes.find((n) => n.id === member.startNodeId);
  const end = model.nodes.find((n) => n.id === member.endNodeId);
  if (!start || !end) return fail("missing-endpoint-node");
  const totalLen = distance(start.position, end.position);
  if (!Number.isFinite(totalLen) || totalLen <= project.toleranceM) return fail("short-member");
  if (member.unresolvedEndOffsets) return fail("unresolved-end-offsets");
  if (model.releases.some((r) => r.memberId === memberId && !validConditions(r.conditions))) {
    return fail("incomplete-member-release");
  }

  const ts: number[] = [];
  let reusedNodeId: string | undefined;
  if (mode.kind === "midpoint") ts.push(0.5);
  else if (mode.kind === "parameter") {
    if (!Number.isFinite(mode.t) || mode.t <= 0 || mode.t >= 1) return fail("invalid-parameter");
    ts.push(mode.t);
  } else if (mode.kind === "parameters") {
    if (!mode.ts.length || mode.ts.some((t) => !Number.isFinite(t) || t <= 0 || t >= 1)) return fail("invalid-parameters");
    const sorted = [...mode.ts].sort((a, b) => a - b);
    for (const t of sorted) {
      if (ts.length === 0 || (t - ts[ts.length - 1]) * totalLen > project.toleranceM) ts.push(t);
    }
  } else if (mode.kind === "distance") {
    if (!Number.isFinite(mode.distanceM) || mode.distanceM <= project.toleranceM || mode.distanceM >= totalLen - project.toleranceM) {
      return fail("invalid-distance");
    }
    ts.push(mode.distanceM / totalLen);
  } else if (mode.kind === "point") {
    if (!finiteVector(mode.point)) return fail("invalid-point");
    const proj = projectPointOnSegment(mode.point, start.position, end.position);
    if (proj.t <= 0 || proj.t >= 1) return fail("point-outside-segment");
    ts.push(proj.t);
  } else if (mode.kind === "existing-node") {
    const existing = model.nodes.find((n) => n.id === mode.nodeId);
    if (!existing || existing.id === start.id || existing.id === end.id) return fail("invalid-existing-node");
    const proj = projectPointOnSegment(existing.position, start.position, end.position);
    if (proj.t <= 0 || proj.t >= 1) return fail("node-outside-segment");
    ts.push(proj.t);
    reusedNodeId = existing.id;
  } else if (mode.kind === "equal-segments") {
    if (!Number.isInteger(mode.segments) || mode.segments < 2 || mode.segments > 200) return fail("invalid-segments");
    for (let i = 1; i < mode.segments; i++) ts.push(i / mode.segments);
  }

  const checkpoints = [0, ...ts, 1];
  for (let i = 0; i < checkpoints.length - 1; i++) {
    if ((checkpoints[i + 1] - checkpoints[i]) * totalLen <= project.toleranceM) return fail("short-subsegment");
  }

  const splitPoints = ts.map((t) => cleanZero(lerp(start.position, end.position, t)));
  const preservedReleasesCount = model.releases.filter((r) => r.memberId === memberId).length;
  const remappedLoadsCount = model.loads.filter(
    (l) =>
      (l.target.kind === "member" && l.target.id === memberId) ||
      (l.action.type === "self-weight" && l.action.scope?.mode === "members" && l.action.scope.memberIds.includes(memberId)),
  ).length;
  const preservedPhysicalAssociationsCount = model.physicalAssociations.filter((a) => a.analyticalId === memberId).length;
  const hasEndOffsets = Boolean(member.endOffsetsM?.start || member.endOffsetsM?.end);

  const cmd: StructuralCommand = {
    type: "split-member",
    memberId,
    mode,
    ...(options?.convertCoincidentPointLoadsToNodal ? { convertCoincidentPointLoadsToNodal: true } : {}),
  };

  return {
    valid: true,
    modelFingerprint: fingerprint,
    memberId,
    splitPoints,
    parameters: ts,
    reusedNodeId,
    resultingSegmentCount: ts.length + 1,
    preservedReleasesCount,
    remappedLoadsCount,
    preservedPhysicalAssociationsCount,
    hasEndOffsets,
    commands: [cmd],
  };
}

export function executeMemberSplit(
  project: StructuralProject,
  modelId: string,
  preview: SplitPreview,
):
  | { readonly ok: true; readonly execution: Extract<CommandExecutionResult, { readonly ok: true }> }
  | { readonly ok: false; readonly error: "stale-revision" | "invalid-preview" | string } {
  const model = project.models.find((m) => m.id === modelId);
  if (!model) return { ok: false, error: "unknown-model" };
  if (computeModelFingerprint(project, model) !== preview.modelFingerprint) {
    return { ok: false, error: "stale-revision" };
  }
  if (!preview.valid || preview.commands.length === 0) {
    return { ok: false, error: preview.blockedReason ?? "invalid-preview" };
  }
  const res = executeStructuralCommand(project, modelId, preview.commands[0]);
  return res.ok ? { ok: true, execution: res } : { ok: false, error: res.error };
}

export function connectConfirmedIntersection(
  project: StructuralProject,
  modelId: string,
  intersection: IntersectionRecord,
  expectedModelFingerprint?: string,
):
  | { readonly ok: true; readonly execution: Extract<CommandExecutionResult, { readonly ok: true }> }
  | { readonly ok: false; readonly error: string } {
  const model = project.models.find((m) => m.id === modelId);
  if (!model) return { ok: false, error: "unknown-model" };
  if (expectedModelFingerprint && computeModelFingerprint(project, model) !== expectedModelFingerprint) {
    return { ok: false, error: "stale-revision" };
  }
  if (!intersection.canConnectAtomically) {
    return { ok: false, error: "intersection-not-connectable" };
  }
  const res = runStructuralTransaction(
    project,
    modelId,
    [
      {
        type: "connect-intersection",
        memberIds: [intersection.memberAId, intersection.memberBId],
        point: intersection.midpoint,
      },
    ],
    "cmd.connectIntersection",
  );
  return res.ok ? { ok: true, execution: res } : { ok: false, error: res.error };
}
