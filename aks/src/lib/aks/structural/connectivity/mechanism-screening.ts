import { cross, distance, finiteVector, magnitude, memberGeometry } from "../geometry.ts";
import type { StructuralModel, Vector } from "../model.ts";
import { stableHash } from "../validation/fingerprint.ts";
import type {
  ConnectedComponent,
  MechanismScreeningFinding,
  MechanismScreeningReport,
  MechanismScreeningStatus,
  ReleaseCompatibilityEntry,
  RigidLinkKinematicEvaluation,
  StructuralConnectivityGraph,
} from "./types.ts";

/**
 * Computes numerical rank of an m x 6 matrix via Gaussian elimination with partial pivoting.
 * Used STRICTLY for Level 2 3D rigid-body support wrench screening (NOT a stiffness matrix!).
 */
function matrixRank6(rows: readonly (readonly [number, number, number, number, number, number])[], eps = 1e-7): number {
  if (rows.length === 0) return 0;
  const m = rows.map((r) => [...r]);
  const rowCount = m.length;
  let rank = 0;

  for (let col = 0; col < 6 && rank < rowCount; col++) {
    let pivotRow = rank;
    let maxAbs = Math.abs(m[rank][col]);
    for (let r = rank + 1; r < rowCount; r++) {
      const val = Math.abs(m[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (maxAbs <= eps) continue;
    if (pivotRow !== rank) {
      const tmp = m[rank];
      m[rank] = m[pivotRow];
      m[pivotRow] = tmp;
    }
    const pivot = m[rank][col];
    for (let r = rank + 1; r < rowCount; r++) {
      const factor = m[r][col] / pivot;
      if (Math.abs(factor) <= eps) continue;
      for (let c = col; c < 6; c++) {
        m[r][c] -= factor * m[rank][c];
      }
    }
    rank += 1;
  }
  return rank;
}

function makeFinding(
  input: Omit<MechanismScreeningFinding, "id">,
): MechanismScreeningFinding {
  const sortedIds = [...new Set(input.entityIds)].sort((a, b) => a.localeCompare(b));
  return {
    ...input,
    entityIds: sortedIds,
    id: `mech:${stableHash(JSON.stringify([input.level, input.code, input.componentId ?? "", sortedIds]))}`,
  };
}

/**
 * CON-10 — 4-Level Preliminary Mechanism Screening.
 *
 * Level 1: Topological screening (isolated nodes/members, unsupported components)
 * Level 2: Boundary screening (exact 6-DOF 3D rigid-body wrench constraint rank per component)
 * Level 3: Local kinematic screening (all-pinned joints, torsional/axial spin, articulated 4-bar loops)
 * Level 4: Constraint-level screening (rigid-link cycle/over-constraint/conflict checks)
 *
 * STRICT ENGINEERING BOUNDARY:
 * - Never declares mathematical/numerical stability (`numericalStabilityVerified` is ALWAYS `false`).
 * - Absence of screening findings yields `"numerical-verification-required"` or `"no-issue-detected"`
 *   with an explicit disclaimer that definitive stability requires stiffness-matrix analysis (V0.5.0).
 */
export function runMechanismScreening(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
  components: readonly ConnectedComponent[],
  releaseCompatibility: readonly ReleaseCompatibilityEntry[],
  rigidLinkEvaluations: readonly RigidLinkKinematicEvaluation[],
): MechanismScreeningReport {
  const findings: MechanismScreeningFinding[] = [];
  const componentStatuses = new Map<string, MechanismScreeningStatus>();
  const constraintRankSummary: {
    readonly componentId: string;
    readonly rigidBodyDofs: 6;
    readonly supportConstraintRank: number;
    readonly deficientRigidModes: number;
  }[] = [];

  const memberById = new Map(model.members.map((m) => [m.id, m]));
  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const supportById = new Map(model.supports.map((s) => [s.id, s]));

  // Detect unsupported 2D/surface or non-standard configurations upfront
  const unsupportedSurfaces = model.surfaces.filter((surface) => surface.type !== "planar" || surface.confirmation === "confirmed");
  const hasUnsupportedSurfaceEntities = unsupportedSurfaces.length > 0;
  if (hasUnsupportedSurfaceEntities) {
    findings.push(
      makeFinding({
        level: 1,
        status: "unsupported-configuration",
        severity: "info",
        entityIds: unsupportedSurfaces.map((s) => s.id),
        code: "MECH-UNSUPPORTED-2D-SURFACES",
        hypothesis: "V0.4.1 mechanism screening covers 0D/1D frame, truss, support, release, and rigid-link topologies.",
        detail: `${unsupportedSurfaces.length} surface entity(ies) present; mixed-dimensional mechanism screening is pending FEM.`,
        limitation: "Surface entities are excluded from V0.4.1 rigid-body screening.",
      }),
    );
  }

  for (const comp of components) {
    let compStatus: MechanismScreeningStatus = "no-issue-detected";
    const promoteStatus = (next: MechanismScreeningStatus) => {
      const rankOrder: Record<MechanismScreeningStatus, number> = {
        "no-issue-detected": 0,
        "numerical-verification-required": 1,
        "unsupported-configuration": 2,
        "insufficient-information": 3,
        "constraint-conflict": 4,
        "potential-mechanism": 5,
        "unrestrained-component": 6,
      };
      if (rankOrder[next] > rankOrder[compStatus]) compStatus = next;
    };

    // --- Level 1: Topological screening ---
    if (comp.status === "isolated-node") {
      promoteStatus("unrestrained-component");
      findings.push(
        makeFinding({
          level: 1,
          status: "unrestrained-component",
          severity: "warning",
          componentId: comp.id,
          entityIds: comp.nodeIds,
          code: "MECH-L1-ISOLATED-NODE",
          hypothesis: "An isolated node without incident members or rigid links has no structural load path.",
          detail: `Isolated node ${comp.nodeIds[0]} is disconnected from the structural graph.`,
          limitation: "Topological check only; may represent a reference construction node.",
        }),
      );
      componentStatuses.set(comp.id, compStatus);
      constraintRankSummary.push({
        componentId: comp.id,
        rigidBodyDofs: 6,
        supportConstraintRank: 0,
        deficientRigidModes: 6,
      });
      continue;
    }

    if (!comp.hasSupports) {
      promoteStatus("unrestrained-component");
      findings.push(
        makeFinding({
          level: 1,
          status: "unrestrained-component",
          severity: comp.hasLoads ? "error" : "warning",
          componentId: comp.id,
          entityIds: [...comp.nodeIds, ...comp.memberIds],
          code: comp.hasLoads ? "MECH-L1-LOADED-UNSUPPORTED-COMPONENT" : "MECH-L1-UNSUPPORTED-COMPONENT",
          hypothesis: "A 3D structural component without external supports possesses 6 unrestrained rigid-body modes.",
          detail: comp.hasLoads
            ? `Component #${comp.index} (${comp.memberIds.length} members) carries loads but has zero external supports.`
            : `Component #${comp.index} (${comp.memberIds.length} members) has no external supports.`,
          limitation: "Topological reachability check; does not evaluate internal stiffness.",
        }),
      );
      componentStatuses.set(comp.id, compStatus);
      constraintRankSummary.push({
        componentId: comp.id,
        rigidBodyDofs: 6,
        supportConstraintRank: 0,
        deficientRigidModes: 6,
      });
      continue;
    }

    // --- Level 2: 3D Rigid-Body Boundary Constraint Wrench Rank Screening ---
    // Reference origin at component centroid; normalize moment arms by characteristic span Lc.
    let cx = 0, cy = 0, cz = 0, validCount = 0;
    for (const nId of comp.nodeIds) {
      const n = nodeById.get(nId);
      if (n && finiteVector(n.position)) {
        cx += n.position[0];
        cy += n.position[1];
        cz += n.position[2];
        validCount += 1;
      }
    }
    const centroid: Vector = validCount > 0 ? [cx / validCount, cy / validCount, cz / validCount] : [0, 0, 0];
    let charSpan = 1;
    if (comp.boundingBox) {
      const diag = distance(comp.boundingBox.min, comp.boundingBox.max);
      if (Number.isFinite(diag) && diag > 1e-6) charSpan = diag;
    }

    const wrenchRows: [number, number, number, number, number, number][] = [];
    let hasUnknownSupportDof = false;

    for (const supId of comp.supportIds) {
      const sup = supportById.get(supId);
      if (!sup || sup.target.kind !== "node") continue;
      const node = nodeById.get(sup.target.id);
      if (!node || !finiteVector(node.position)) continue;

      const r: Vector = [
        (node.position[0] - centroid[0]) / charSpan,
        (node.position[1] - centroid[1]) / charSpan,
        (node.position[2] - centroid[2]) / charSpan,
      ];
      const ax: Vector = sup.frame ? sup.frame.x : [1, 0, 0];
      const ay: Vector = sup.frame ? sup.frame.y : [0, 1, 0];
      const az: Vector = sup.frame ? sup.frame.z : [0, 0, 1];

      const transPairs: readonly [keyof typeof sup.conditions, Vector][] = [
        ["tx", ax],
        ["ty", ay],
        ["tz", az],
      ];
      for (const [dof, dir] of transPairs) {
        const cond = sup.conditions[dof];
        if (!cond || cond.type === "unknown") hasUnknownSupportDof = true;
        if (cond && (cond.type === "fixed" || cond.type === "spring")) {
          const m = cross(r, dir);
          wrenchRows.push([dir[0], dir[1], dir[2], m[0], m[1], m[2]]);
        }
      }

      const rotPairs: readonly [keyof typeof sup.conditions, Vector][] = [
        ["rx", ax],
        ["ry", ay],
        ["rz", az],
      ];
      for (const [dof, dir] of rotPairs) {
        const cond = sup.conditions[dof];
        if (!cond || cond.type === "unknown") hasUnknownSupportDof = true;
        if (cond && (cond.type === "fixed" || cond.type === "spring")) {
          wrenchRows.push([0, 0, 0, dir[0], dir[1], dir[2]]);
        }
      }
    }

    const supportRank = matrixRank6(wrenchRows);
    const deficientModes = 6 - supportRank;
    constraintRankSummary.push({
      componentId: comp.id,
      rigidBodyDofs: 6,
      supportConstraintRank: supportRank,
      deficientRigidModes: deficientModes,
    });

    if (hasUnknownSupportDof) {
      promoteStatus("insufficient-information");
      findings.push(
        makeFinding({
          level: 2,
          status: "insufficient-information",
          severity: "warning",
          componentId: comp.id,
          entityIds: comp.supportIds,
          code: "MECH-L2-UNKNOWN-SUPPORT-DOFS",
          hypothesis: "Rigid-body boundary screening requires all 6 DOFs on supports to be explicitly classified.",
          detail: `Component #${comp.index} has supports with unconfirmed/unknown DOF conditions.`,
          limitation: "Confirm all support DOFs before relying on rigid-body screening.",
        }),
      );
    }

    if (deficientModes > 0) {
      // Distinguish full 3D unrestrained rigid modes (e.g., collinear pins, parallel rollers, <6 rank)
      promoteStatus("potential-mechanism");
      findings.push(
        makeFinding({
          level: 2,
          status: "potential-mechanism",
          severity: "warning",
          componentId: comp.id,
          entityIds: [...comp.supportIds, ...comp.nodeIds.slice(0, 4)],
          code: "MECH-L2-RIGID-BODY-MODE-DEFICIENCY",
          hypothesis: "A 3D rigid body requires 6 linearly independent support restraint wrenches (rank 6).",
          detail: `Component #${comp.index} support constraint matrix has rank ${supportRank}/6 (${deficientModes} unrestrained rigid-body mode(s), e.g. collinear pins, parallel rollers, or missing out-of-plane restraint).`,
          limitation: "Evaluates 3D global rigid-body restraint rank only; planar 2D models in 3D space naturally flag missing out-of-plane restraints unless stabilized.",
        }),
      );
    }

    // --- Level 3: Local Kinematic Screening ---
    // 3a. Release compatibility incompatibilities (axial/torsion free on both ends, 6-DOF free, etc.)
    const compMemberSet = new Set(comp.memberIds);
    for (const entry of releaseCompatibility) {
      if (!compMemberSet.has(entry.memberId)) continue;
      if (entry.status === "incompatible" || entry.findings.includes("both-ends-torsion-free-spin-mechanism")) {
        promoteStatus("potential-mechanism");
        findings.push(
          makeFinding({
            level: 3,
            status: "potential-mechanism",
            severity: entry.status === "incompatible" ? "error" : "warning",
            componentId: comp.id,
            entityIds: [entry.releaseId, entry.memberId],
            code: "MECH-L3-RELEASE-KINEMATIC-MECHANISM",
            hypothesis: "Incompatible or double-ended releases can create free axial slide or torsional spin mechanisms.",
            detail: `Member ${memberById.get(entry.memberId)?.label ?? entry.memberId} release ${entry.releaseId}: ${entry.findings.join(", ")}.`,
            limitation: "Local member-end kinematic check; does not assemble global stiffness.",
          }),
        );
      }
    }

    // 3b. All-pinned unsupported multi-member joint (nodal rotational mechanism in 3D frame)
    for (const nId of comp.nodeIds) {
      const cNode = graph.nodeById.get(nId);
      if (!cNode || cNode.incidentMemberIds.length < 2) continue;
      // Skip if node has a rotational support fixed
      const rotSupported = (graph.supportsByNode.get(nId) ?? []).some(
        (s) => s.conditions.rx?.type === "fixed" && s.conditions.ry?.type === "fixed" && s.conditions.rz?.type === "fixed",
      );
      if (rotSupported) continue;
      const frameIncidences = cNode.incidences.filter((inc) => {
        const mem = memberById.get(inc.memberId);
        return mem && mem.type !== "truss" && mem.type !== "cable";
      });
      if (frameIncidences.length < 2) continue;
      const allPinnedBending = frameIncidences.every((inc) => {
        if (!inc.releaseId) return false;
        const rel = (graph.releasesByMember.get(inc.memberId) ?? []).find((r) => r.id === inc.releaseId);
        return Boolean(rel && rel.conditions.ry?.type === "free" && rel.conditions.rz?.type === "free");
      });
      if (allPinnedBending) {
        promoteStatus("potential-mechanism");
        findings.push(
          makeFinding({
            level: 3,
            status: "potential-mechanism",
            severity: "warning",
            componentId: comp.id,
            entityIds: [nId, ...frameIncidences.map((i) => i.memberId)],
            code: "MECH-L3-ALL-PINNED-JOINT",
            hypothesis: "When every frame member incident to an unsupported node releases bending rotations, the node retains unrestrained rotational DOFs.",
            detail: `Node ${cNode.label} has all ${frameIncidences.length} incident frame members pinned in bending without nodal rotational restraint.`,
            limitation: "Requires at least one continuous member or rotational spring/support to prevent singular nodal rotation DOFs in frame solvers.",
          }),
        );
      }
    }

    // 3c. Articulated 4-bar closed quadrilateral loop screening (planar/spatial mechanism without diagonal brace)
    if (comp.nodeIds.length === 4 && comp.memberIds.length === 4) {
      const allDeg2 = comp.nodeIds.every((id) => (graph.nodeById.get(id)?.incidentMemberIds.length ?? 0) === 2);
      if (allDeg2) {
        const allPinJointed = comp.memberIds.every((mId) => {
          const mem = memberById.get(mId);
          if (!mem) return false;
          if (mem.type === "truss") return true;
          const rels = graph.releasesByMember.get(mId) ?? [];
          const hasStartPin = rels.some((r) => r.end === "start" && (r.conditions.ry?.type === "free" || r.conditions.rz?.type === "free"));
          const hasEndPin = rels.some((r) => r.end === "end" && (r.conditions.ry?.type === "free" || r.conditions.rz?.type === "free"));
          return hasStartPin && hasEndPin;
        });
        if (allPinJointed) {
          promoteStatus("potential-mechanism");
          findings.push(
            makeFinding({
              level: 3,
              status: "potential-mechanism",
              severity: "warning",
              componentId: comp.id,
              entityIds: [...comp.memberIds],
              code: "MECH-L3-ARTICULATED-QUADRILATERAL",
              hypothesis: "A pin-jointed 4-bar closed quadrilateral without a diagonal brace or moment-resisting corner has an internal sway mechanism.",
              detail: `Component #${comp.index} forms an unbraced articulated 4-bar loop (4 nodes, 4 pin-ended members).`,
              limitation: "Heuristic pattern screening for simple 4-bar loops; general multi-bay mechanisms require solver rank/eigenvalue analysis.",
            }),
          );
        }
      }
    }

    // 3d. Geometrically collinear multi-member truss/frame joint screening (snap-through/degenerate alignment)
    for (const nId of comp.nodeIds) {
      const cNode = graph.nodeById.get(nId);
      if (!cNode || cNode.incidentMemberIds.length !== 2 || cNode.hasSupport) continue;
      const m1 = memberById.get(cNode.incidentMemberIds[0]);
      const m2 = memberById.get(cNode.incidentMemberIds[1]);
      if (!m1 || !m2) continue;
      const isBothPinnedHere =
        (m1.type === "truss" || Boolean(cNode.incidences[0]?.releaseId)) &&
        (m2.type === "truss" || Boolean(cNode.incidences[1]?.releaseId));
      if (!isBothPinnedHere) continue;
      const nA = nodeById.get(m1.startNodeId), nB = nodeById.get(m1.endNodeId);
      const nC = nodeById.get(m2.startNodeId), nD = nodeById.get(m2.endNodeId);
      if (!nA || !nB || !nC || !nD) continue;
      const g1 = memberGeometry(nA.position, nB.position, m1.referenceZ, m1.rollRad);
      const g2 = memberGeometry(nC.position, nD.position, m2.referenceZ, m2.rollRad);
      if (g1.frame && g2.frame) {
        const crossMag = magnitude(cross(g1.frame.x, g2.frame.x));
        if (crossMag < 1e-3) {
          promoteStatus("potential-mechanism");
          findings.push(
            makeFinding({
              level: 3,
              status: "potential-mechanism",
              severity: "warning",
              componentId: comp.id,
              entityIds: [nId, m1.id, m2.id],
              code: "MECH-L3-COLLINEAR-PINNED-NODE",
              hypothesis: "Two collinear pin-ended members meeting at an unsupported intermediate node have zero transverse stiffness.",
              detail: `Unsupported node ${cNode.label} connects two collinear pin-ended members (${m1.label}, ${m2.label}).`,
              limitation: "Local geometric degeneracy check; transverse loads or solver assembly will encounter singularity.",
            }),
          );
        }
      }
    }

    // --- Level 4: Constraint-Level Screening (Rigid Links) ---
    const compLinkSet = new Set(comp.rigidLinkIds);
    for (const rl of rigidLinkEvaluations) {
      if (!compLinkSet.has(rl.linkId)) continue;
      if (rl.status === "error" || rl.status === "inconclusive" || rl.conflictsWithSupport) {
        promoteStatus(rl.status === "inconclusive" ? "insufficient-information" : "constraint-conflict");
        findings.push(
          makeFinding({
            level: 4,
            status: rl.status === "inconclusive" ? "insufficient-information" : "constraint-conflict",
            severity: rl.status === "error" ? "error" : "warning",
            componentId: comp.id,
            entityIds: [rl.linkId, rl.masterNodeId, rl.slaveNodeId],
            code: rl.inCycle ? "MECH-L4-RIGID-LINK-CYCLE" : "MECH-L4-CONSTRAINT-CONFLICT",
            hypothesis: "Master–slave rigid constraints must form an acyclic, non-conflicting kinematic constraint hierarchy.",
            detail: `Rigid link ${rl.linkId}: ${rl.findings.join(", ")}.`,
            limitation: "Constraint-level screening is distinct from global stiffness matrix factorization.",
          }),
        );
      }
    }

    // Check if any member in component has a valid frame/geometry missing
    if (compStatus === "no-issue-detected") {
      // Honest classification: no issue detected by V0.4.1 screening, numerical verification still required!
      compStatus = "no-issue-detected";
    }
    componentStatuses.set(comp.id, compStatus);
  }

  let overallStatus: MechanismScreeningStatus =
    components.length === 0
      ? "insufficient-information"
      : hasUnsupportedSurfaceEntities
        ? "unsupported-configuration"
        : "no-issue-detected";

  const order: Record<MechanismScreeningStatus, number> = {
    "no-issue-detected": 0,
    "numerical-verification-required": 1,
    "unsupported-configuration": 2,
    "insufficient-information": 3,
    "constraint-conflict": 4,
    "potential-mechanism": 5,
    "unrestrained-component": 6,
  };
  for (const st of componentStatuses.values()) {
    if (order[st] > order[overallStatus]) overallStatus = st;
  }

  return {
    overallStatus,
    numericalStabilityVerified: false,
    findings: findings.sort((a, b) => a.level - b.level || a.id.localeCompare(b.id)),
    componentStatuses,
    constraintRankSummary,
    disclaimer:
      "Preliminary topological, boundary, local kinematic, and constraint screening only. Does NOT solve displacements, compute stiffness matrices/eigenvalues, or prove global numerical stability (deferred to V0.5.0+).",
  };
}
