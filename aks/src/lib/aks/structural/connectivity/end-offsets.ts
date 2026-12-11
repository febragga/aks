import { add, distance, finiteVector, magnitude, memberGeometry, scale } from "../geometry.ts";
import type { StructuralModel, Vector } from "../model.ts";
import { DEFAULT_VALIDATION_TOLERANCES, type ValidationTolerance } from "../validation/tolerances.ts";
import type { EndOffsetEvaluation, StructuralConnectivityGraph } from "./types.ts";

function localOffsetToGlobal(
  offset: Vector,
  frame: { readonly x: Vector; readonly y: Vector; readonly z: Vector },
): Vector {
  return add(
    add(scale(frame.x, offset[0]), scale(frame.y, offset[1])),
    scale(frame.z, offset[2]),
  );
}

/**
 * CON-09 — Evaluates structural member end offsets, separating:
 * - node position vs effective deformable end position
 * - global vs local offset coordinate frames
 * - node-to-node length vs clear deformable length
 * - duplicate eccentricity detection against coincident rigid links
 */
export function evaluateEndOffsets(
  model: StructuralModel,
  graph: StructuralConnectivityGraph,
  tolerances: ValidationTolerance = DEFAULT_VALIDATION_TOLERANCES,
): readonly EndOffsetEvaluation[] {
  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const evaluations: EndOffsetEvaluation[] = [];

  for (const member of [...model.members].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!member.endOffsetsM?.start && !member.endOffsetsM?.end && !member.unresolvedEndOffsets) continue;

    const startNode = nodeById.get(member.startNodeId);
    const endNode = nodeById.get(member.endNodeId);
    if (!startNode || !endNode || !finiteVector(startNode.position) || !finiteVector(endNode.position)) continue;

    const nodeToNodeLengthM = distance(startNode.position, endNode.position);
    const geom = memberGeometry(startNode.position, endNode.position, member.referenceZ, member.rollRad);
    const frameMode = member.endOffsetsFrame ?? "global";
    const findings: string[] = [];
    let status: EndOffsetEvaluation["status"] = "valid";

    const rawStart: Vector = member.endOffsetsM?.start ?? [0, 0, 0];
    const rawEnd: Vector = member.endOffsetsM?.end ?? [0, 0, 0];

    if (!finiteVector(rawStart) || !finiteVector(rawEnd)) {
      findings.push("non-finite-end-offset");
      status = "error";
    }

    if (member.unresolvedEndOffsets) {
      findings.push("unresolved-ifc-end-offsets");
      if (status === "valid") status = "warning";
    }

    let startOffsetGlobalM: Vector = rawStart;
    let endOffsetGlobalM: Vector = rawEnd;
    if (frameMode === "local") {
      if (geom.frame) {
        startOffsetGlobalM = localOffsetToGlobal(rawStart, geom.frame);
        endOffsetGlobalM = localOffsetToGlobal(rawEnd, geom.frame);
      } else {
        findings.push("invalid-member-frame-for-local-offset");
        status = "error";
      }
    }

    const effectiveStartPosition = finiteVector(startOffsetGlobalM)
      ? add(startNode.position, startOffsetGlobalM)
      : startNode.position;
    const effectiveEndPosition = finiteVector(endOffsetGlobalM)
      ? add(endNode.position, endOffsetGlobalM)
      : endNode.position;

    const deformableLengthM = distance(effectiveStartPosition, effectiveEndPosition);

    if (!Number.isFinite(deformableLengthM) || deformableLengthM <= tolerances.zeroLengthMemberM) {
      findings.push("degenerate-deformable-length");
      status = "error";
    } else if (deformableLengthM < nodeToNodeLengthM * 0.1) {
      findings.push("excessive-end-offset-reduces-deformable-span");
      if (status === "valid") status = "warning";
    }

    // Check if combined axial offsets invert or exceed node-to-node span
    const totalOffsetMag = magnitude(startOffsetGlobalM) + magnitude(endOffsetGlobalM);
    if (totalOffsetMag >= nodeToNodeLengthM && nodeToNodeLengthM > tolerances.zeroLengthMemberM) {
      findings.push("offsets-meet-or-exceed-member-span");
      if (status === "valid") status = "warning";
    }

    // Detect potential double-counted eccentricity when a rigid link is already attached at an offset end
    const overlapsRigidLinkIds: string[] = [];
    if (magnitude(startOffsetGlobalM) > tolerances.zeroLengthMemberM) {
      for (const rl of graph.rigidLinksByNode.get(member.startNodeId) ?? []) {
        overlapsRigidLinkIds.push(rl.id);
      }
    }
    if (magnitude(endOffsetGlobalM) > tolerances.zeroLengthMemberM) {
      for (const rl of graph.rigidLinksByNode.get(member.endNodeId) ?? []) {
        if (!overlapsRigidLinkIds.includes(rl.id)) overlapsRigidLinkIds.push(rl.id);
      }
    }
    if (overlapsRigidLinkIds.length > 0) {
      findings.push("potential-duplicate-eccentricity-with-rigid-link");
      if (status === "valid") status = "warning";
    }

    evaluations.push({
      memberId: member.id,
      nodeToNodeLengthM,
      deformableLengthM,
      startNodePosition: startNode.position,
      endNodePosition: endNode.position,
      effectiveStartPosition,
      effectiveEndPosition,
      startOffsetGlobalM,
      endOffsetGlobalM,
      frame: frameMode,
      status,
      findings,
      overlapsRigidLinkIds,
    });
  }

  return evaluations;
}
