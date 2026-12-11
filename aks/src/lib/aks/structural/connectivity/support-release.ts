import { memberGeometry } from "../geometry.ts";
import type { DegreeOfFreedom, StructuralModel, Vector } from "../model.ts";
import { degreesOfFreedom, validConditions } from "../supports/conditions.ts";
import type {
  ConnectedComponent,
  ReleaseCompatibilityEntry,
  StructuralConnectivityGraph,
  SupportConnectivitySummary,
} from "./types.ts";

/**
 * CON-06 — Analyzes topological connectivity between structural components and external supports.
 */
export function analyzeSupportConnectivity(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
  components: readonly ConnectedComponent[],
): SupportConnectivitySummary {
  const unsupportedComponentIds: string[] = [];
  const loadedUnsupportedComponentIds: string[] = [];
  const componentSupportMap = new Map<string, readonly string[]>();
  let supportedComponents = 0;

  for (const comp of components) {
    componentSupportMap.set(comp.id, comp.supportIds);
    if (comp.hasSupports) {
      supportedComponents += 1;
    } else {
      unsupportedComponentIds.push(comp.id);
      if (comp.hasLoads) loadedUnsupportedComponentIds.push(comp.id);
    }
  }

  const orphanSupportIds: string[] = [];
  const underdefinedSupportIds: string[] = [];
  const conflictingSupportNodeIds: string[] = [];

  for (const sup of model.supports) {
    if (sup.target.kind === "node" && !graph.nodeById.has(sup.target.id)) {
      orphanSupportIds.push(sup.id);
    }
    const hasUnknownOrMissing = degreesOfFreedom.some(
      (d) => !sup.conditions[d] || sup.conditions[d]?.type === "unknown",
    );
    if (hasUnknownOrMissing || !validConditions(sup.conditions, true)) {
      underdefinedSupportIds.push(sup.id);
    }
  }

  for (const [nodeId, sups] of graph.supportsByNode) {
    if (sups.length < 2) continue;
    const sig0 = JSON.stringify({ c: sups[0].conditions, f: sups[0].frame ?? null });
    if (sups.some((s) => JSON.stringify({ c: s.conditions, f: s.frame ?? null }) !== sig0)) {
      conflictingSupportNodeIds.push(nodeId);
    }
  }

  return {
    totalComponents: components.length,
    supportedComponents,
    unsupportedComponentIds: unsupportedComponentIds.sort((a, b) => a.localeCompare(b)),
    loadedUnsupportedComponentIds: loadedUnsupportedComponentIds.sort((a, b) => a.localeCompare(b)),
    orphanSupportIds: orphanSupportIds.sort((a, b) => a.localeCompare(b)),
    conflictingSupportNodeIds: conflictingSupportNodeIds.sort((a, b) => a.localeCompare(b)),
    underdefinedSupportIds: underdefinedSupportIds.sort((a, b) => a.localeCompare(b)),
    componentSupportMap,
  };
}

/**
 * CON-07 — Release Compatibility Engine with exact 3D local-to-global axis transformation.
 * Respects member formulation (truss/cable vs frame/beam/column) and detects contradictory,
 * duplicate, or kinematically degenerate release configurations.
 */
export function analyzeReleaseCompatibility(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
): readonly ReleaseCompatibilityEntry[] {
  const memberById = new Map(model.members.map((m) => [m.id, m]));
  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const entries: ReleaseCompatibilityEntry[] = [];

  const sortedReleases = [...model.releases].sort((a, b) => a.id.localeCompare(b.id));
  const seenMemberEnd = new Map<string, string>();

  for (const rel of sortedReleases) {
    const member = memberById.get(rel.memberId);
    if (!member) {
      entries.push({
        releaseId: rel.id,
        memberId: rel.memberId,
        end: rel.end,
        memberType: "generic",
        releasedLocalDofs: [],
        globalReleaseDirections: [],
        status: "incompatible",
        findings: ["orphan-release-member-missing"],
      });
      continue;
    }

    const startNode = nodeById.get(member.startNodeId);
    const endNode = nodeById.get(member.endNodeId);
    const geom = startNode && endNode
      ? memberGeometry(startNode.position, endNode.position, member.referenceZ, member.rollRad)
      : undefined;

    const releasedLocalDofs = degreesOfFreedom.filter((d) => rel.conditions[d]?.type === "free");
    const globalReleaseDirections: { dof: DegreeOfFreedom; axisGlobal: Vector }[] = [];

    if (geom?.frame) {
      for (const dof of releasedLocalDofs) {
        const axisGlobal: Vector =
          dof === "tx" || dof === "rx"
            ? geom.frame.x
            : dof === "ty" || dof === "ry"
              ? geom.frame.y
              : geom.frame.z;
        globalReleaseDirections.push({ dof, axisGlobal });
      }
    }

    const findings: string[] = [];
    let status: ReleaseCompatibilityEntry["status"] = "compatible";

    // Duplicate release at same member end
    const endKey = `${rel.memberId}:${rel.end}`;
    if (seenMemberEnd.has(endKey)) {
      findings.push("duplicate-release-same-end");
      status = "incompatible";
    } else {
      seenMemberEnd.set(endKey, rel.id);
    }

    // Formulation awareness: axial-only truss/cable does not transfer bending/torsion
    const isAxialOnly = member.type === "truss" || member.type === "cable";
    if (isAxialOnly) {
      if (releasedLocalDofs.includes("tx")) {
        findings.push("axial-release-on-axial-element");
        status = "incompatible";
      }
      // Rotational releases on truss/cable are redundant (not an error!)
      if (releasedLocalDofs.some((d) => d === "rx" || d === "ry" || d === "rz")) {
        findings.push("rotational-release-redundant-on-axial-element");
      }
    } else {
      // Frame/beam/column checks
      if (releasedLocalDofs.length === 6) {
        findings.push("all-6-dofs-released-detached-end");
        status = "incompatible";
      } else if (releasedLocalDofs.includes("tx") && releasedLocalDofs.includes("ty") && releasedLocalDofs.includes("tz")) {
        findings.push("all-translational-dofs-released");
        status = "incompatible";
      }

      // Check paired opposite-end release on same member for axial/torsional spin mechanisms
      const siblingReleases = (graph.releasesByMember.get(member.id) ?? []).filter((r) => r.end !== rel.end);
      for (const other of siblingReleases) {
        if (rel.conditions.rx?.type === "free" && other.conditions.rx?.type === "free") {
          findings.push("both-ends-torsion-free-spin-mechanism");
          if (status === "compatible") status = "warning";
        }
        if (rel.conditions.tx?.type === "free" && other.conditions.tx?.type === "free") {
          findings.push("both-ends-axial-free-slide-mechanism");
          status = "incompatible";
        }
      }
    }

    if (!validConditions(rel.conditions, true)) {
      findings.push("invalid-or-incomplete-release-conditions");
      status = "incompatible";
    }

    entries.push({
      releaseId: rel.id,
      memberId: member.id,
      end: rel.end,
      memberType: member.type,
      releasedLocalDofs,
      globalReleaseDirections,
      status,
      findings,
    });
  }

  return entries;
}
