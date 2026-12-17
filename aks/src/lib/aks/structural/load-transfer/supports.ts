import { zeroVector } from "../loads/coordinates.ts";
import type { PlanarStructuralSurface, Point2, StructuralMember, StructuralModel, StructuralNode } from "../model.ts";
import { evaluateSurfaceConnection, surfaceModelIndex } from "../surfaces/engine.ts";
import type { SupportingMemberRef } from "./contracts.ts";
import { dist2 } from "./polygon2d.ts";
import type { LoadTransferTolerancePolicy } from "./tolerances.ts";

/**
 * Resolves eligible supporting analytical members for a planar surface from its
 * confirmed `surface.connections` (`target.kind === "member"`, valid line domain,
 * valid continuity). Optionally filters by user-specified `supportMemberIds`.
 */
export function resolveSupportingMembers(
  surface: PlanarStructuralSurface,
  model: StructuralModel,
  policy: LoadTransferTolerancePolicy,
  options?: {
    readonly allowedMemberIds?: readonly string[];
    readonly surfaceIndex?: ReturnType<typeof surfaceModelIndex>;
    readonly nodesById?: ReadonlyMap<string, StructuralNode>;
    readonly membersById?: ReadonlyMap<string, StructuralMember>;
  },
): SupportingMemberRef[] {
  const index = options?.surfaceIndex ?? surfaceModelIndex(model);
  const membersById = options?.membersById ?? index.members;
  const nodesById = options?.nodesById ?? index.nodes;
  const allowed = options?.allowedMemberIds?.length ? new Set(options.allowedMemberIds) : undefined;

  const refs: SupportingMemberRef[] = [];
  for (const conn of surface.connections) {
    if (conn.confirmation !== "confirmed") continue;
    if (conn.target.kind !== "member" || conn.domain.kind !== "line") continue;
    if (conn.continuity === "undefined" || conn.continuity === "contact") continue;
    if (allowed && !allowed.has(conn.target.id)) continue;

    // Validate connection integrity via V0.4.2 surface engine
    const issue = evaluateSurfaceConnection(surface, conn, index, policy.geometricAbsoluteM);
    if (issue) continue;

    const member = membersById.get(conn.target.id);
    if (!member) continue;
    if (["cable", "rigid-link", "spring"].includes(member.type)) continue;
    const startNode = nodesById.get(member.startNodeId);
    const endNode = nodesById.get(member.endNodeId);
    if (!startNode || !endNode) continue;

    const startLocal: Point2 = conn.domain.start;
    const endLocal: Point2 = conn.domain.end;
    const lengthM = dist2(startLocal, endLocal);
    if (lengthM <= policy.minSegmentLengthM) continue;

    const [tA, tB] = conn.memberInterval ?? [0, 1];
    const reversed = tB < tA;
    const axisLocal: Point2 = [(endLocal[0] - startLocal[0]) / lengthM, (endLocal[1] - startLocal[1]) / lengthM];

    refs.push({
      connectionId: conn.id,
      memberId: member.id,
      memberLabel: member.label,
      startLocal,
      endLocal,
      axisLocal,
      lengthM,
      memberInterval: [tA, tB],
      reversed,
      eccentricityM: conn.eccentricityM ?? zeroVector,
      continuity: conn.continuity,
    });
  }

  // Deterministic ordering by memberId then connectionId
  refs.sort((a, b) => a.memberId.localeCompare(b.memberId) || a.connectionId.localeCompare(b.connectionId));
  return refs;
}
