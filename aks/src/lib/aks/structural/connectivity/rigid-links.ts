import { add, cross, distance, finiteVector, magnitude, subtract } from "../geometry.ts";
import { validLoadFrame } from "../loads/coordinates.ts";
import type { StructuralModel, StructuralRigidLink, Vector } from "../model.ts";
import { DEFAULT_VALIDATION_TOLERANCES, type ValidationTolerance } from "../validation/tolerances.ts";
import type { RigidLinkKinematicEvaluation, StructuralConnectivityGraph } from "./types.ts";

/**
 * CON-08.3 — Exact 3D small-displacement rigid link kinematic relation:
 *   u_slave = u_master + θ_master × r
 *   θ_slave = θ_master
 * where r = pos(slave) - pos(master) (or explicit eccentricityM) in the reference configuration.
 */
export function evaluateRigidLinkKinematics(
  masterDisplacementM: Vector,
  masterRotationRad: Vector,
  eccentricityVectorM: Vector,
): { readonly slaveDisplacementM: Vector; readonly slaveRotationRad: Vector } {
  const rotTerm = cross(masterRotationRad, eccentricityVectorM);
  return {
    slaveDisplacementM: add(masterDisplacementM, rotTerm),
    slaveRotationRad: [masterRotationRad[0], masterRotationRad[1], masterRotationRad[2]],
  };
}

/**
 * CON-08.4 — Comprehensive validation of rigid links:
 * - Missing references & self-reference
 * - Eccentricity consistency vs geometric node-to-node vector
 * - Redundant/duplicate links between same node pair
 * - Directed chains & cyclic dependencies (distinguishing cycles vs inconclusive compatibility)
 * - Conflicts with supports on slave node (over-constraint) and releases
 */
export function evaluateRigidLinks(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
  tolerances: ValidationTolerance = DEFAULT_VALIDATION_TOLERANCES,
): readonly RigidLinkKinematicEvaluation[] {
  const links = [...(model.rigidLinks ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  if (links.length === 0) return [];

  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  // Directed adjacency master -> slave for chain/cycle analysis
  const outgoing = new Map<string, StructuralRigidLink[]>();
  const incomingBySlave = new Map<string, StructuralRigidLink[]>();
  const pairSeen = new Map<string, string>();

  for (const link of links) {
    let out = outgoing.get(link.masterNodeId);
    if (!out) { out = []; outgoing.set(link.masterNodeId, out); }
    out.push(link);
    let inc = incomingBySlave.get(link.slaveNodeId);
    if (!inc) { inc = []; incomingBySlave.set(link.slaveNodeId, inc); }
    inc.push(link);
  }

  // Detect directed cycles via DFS color states (0 = unvisited, 1 = active, 2 = done)
  const color = new Map<string, number>();
  const nodesInCycle = new Set<string>();
  const dfsCycle = (u: string, stack: string[]) => {
    color.set(u, 1);
    stack.push(u);
    for (const edge of outgoing.get(u) ?? []) {
      const v = edge.slaveNodeId;
      const state = color.get(v) ?? 0;
      if (state === 1) {
        const idx = stack.indexOf(v);
        if (idx >= 0) {
          for (let k = idx; k < stack.length; k++) nodesInCycle.add(stack[k]);
        }
      } else if (state === 0) {
        dfsCycle(v, stack);
      }
    }
    stack.pop();
    color.set(u, 2);
  };
  for (const link of links) {
    if ((color.get(link.masterNodeId) ?? 0) === 0) dfsCycle(link.masterNodeId, []);
  }

  // Compute chain depth (bounded to avoid infinite recursion on cycles)
  const computeChainDepth = (startNode: string): number => {
    const visited = new Set<string>([startNode]);
    let cur = startNode;
    let depth = 0;
    while (depth < 64) {
      const parents = incomingBySlave.get(cur);
      if (!parents || parents.length === 0) break;
      const next = parents[0].masterNodeId;
      if (visited.has(next)) break;
      visited.add(next);
      cur = next;
      depth += 1;
    }
    return depth;
  };

  return links.map((link): RigidLinkKinematicEvaluation => {
    const master = nodeById.get(link.masterNodeId);
    const slave = nodeById.get(link.slaveNodeId);
    const findings: string[] = [];
    let status: RigidLinkKinematicEvaluation["status"] = "valid";

    if (!master || !slave) {
      return {
        linkId: link.id,
        masterNodeId: link.masterNodeId,
        slaveNodeId: link.slaveNodeId,
        geometricVectorR: [0, 0, 0],
        effectiveEccentricityR: link.eccentricityM ?? [0, 0, 0],
        eccentricityMismatchM: 0,
        status: "error",
        findings: ["missing-referenced-node"],
        inCycle: false,
        chainDepth: 0,
        conflictsWithSupport: false,
        conflictsWithRelease: false,
      };
    }

    if (link.masterNodeId === link.slaveNodeId) {
      findings.push("self-referencing-rigid-link");
      status = "error";
    }

    if (link.dofs.length === 0) {
      findings.push("empty-constrained-dofs");
      status = "error";
    }

    if (typeof link.frame !== "string" && !validLoadFrame(link.frame)) {
      findings.push("invalid-rigid-link-frame");
      status = "error";
    }

    const geomR: Vector = finiteVector(master.position) && finiteVector(slave.position)
      ? subtract(slave.position, master.position)
      : [0, 0, 0];
    const effectiveR = link.eccentricityM ?? geomR;
    const mismatchM = link.eccentricityM && finiteVector(link.eccentricityM)
      ? distance(link.eccentricityM, geomR)
      : 0;
    if (link.eccentricityM && !finiteVector(link.eccentricityM)) {
      findings.push("non-finite-eccentricity");
      status = "error";
    } else if (mismatchM > tolerances.coincidentNodeM) {
      findings.push("eccentricity-differs-from-node-geometry");
      if (status === "valid") status = "warning";
    }

    // Duplicate/redundant pair check
    const pairKey = [link.masterNodeId, link.slaveNodeId].sort().join("|");
    if (pairSeen.has(pairKey)) {
      findings.push("redundant-duplicate-rigid-link-pair");
      if (status === "valid") status = "warning";
    } else {
      pairSeen.set(pairKey, link.id);
    }

    // Multiple masters driving the same slave DOF
    const slaveLinks = incomingBySlave.get(link.slaveNodeId) ?? [];
    if (slaveLinks.length > 1) {
      const myDofs = new Set(link.dofs);
      const overlappingMaster = slaveLinks.some(
        (other) => other.id !== link.id && other.dofs.some((d) => myDofs.has(d)),
      );
      if (overlappingMaster) {
        findings.push("slave-node-overconstrained-by-multiple-masters");
        if (status !== "error") status = "inconclusive";
      }
    }

    // Cycle check: do not blindly classify as error without compatibility analysis -> inconclusive!
    const inCycle = nodesInCycle.has(link.masterNodeId) && nodesInCycle.has(link.slaveNodeId);
    if (inCycle) {
      findings.push("cyclic-rigid-link-dependency-inconclusive");
      if (status !== "error") status = "inconclusive";
    }

    // Chain depth advisory (master of one link is slave of another)
    const chainDepth = computeChainDepth(link.masterNodeId);
    if (chainDepth > 0 && !inCycle) {
      findings.push("chained-rigid-link-requires-compiler-ordering");
      if (status === "valid") status = "warning";
    }

    // Conflict with support on slave node constraining the same DOF
    const slaveSupports = graph.supportsByNode.get(link.slaveNodeId) ?? [];
    let conflictsWithSupport = false;
    for (const sup of slaveSupports) {
      const overlappingDof = link.dofs.some((d) => sup.conditions[d]?.type === "fixed");
      if (overlappingDof) {
        conflictsWithSupport = true;
        findings.push("slave-node-constrained-by-both-rigid-link-and-support");
        if (status === "valid") status = "warning";
        break;
      }
    }

    // Conflict with member release directly on slave node releasing a rigid-linked DOF
    const slaveIncidences = graph.memberAdjacency.get(link.slaveNodeId) ?? [];
    let conflictsWithRelease = false;
    for (const inc of slaveIncidences) {
      if (!inc.releaseId) continue;
      const rel = (graph.releasesByMember.get(inc.memberId) ?? []).find((r) => r.id === inc.releaseId);
      if (rel && link.dofs.some((d) => rel.conditions[d]?.type === "free")) {
        conflictsWithRelease = true;
        findings.push("slave-node-incident-member-has-release-on-linked-dof");
        if (status === "valid") status = "warning";
        break;
      }
    }

    if (magnitude(effectiveR) <= tolerances.zeroLengthMemberM && link.masterNodeId !== link.slaveNodeId) {
      findings.push("zero-eccentricity-coincident-rigid-link");
    }

    return {
      linkId: link.id,
      masterNodeId: link.masterNodeId,
      slaveNodeId: link.slaveNodeId,
      geometricVectorR: geomR,
      effectiveEccentricityR: effectiveR,
      eccentricityMismatchM: mismatchM,
      status,
      findings,
      inCycle,
      chainDepth,
      conflictsWithSupport,
      conflictsWithRelease,
    };
  });
}
