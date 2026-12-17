import { add, cross, lerp, magnitude, scale, subtract } from "../geometry.ts";
import { zeroVector } from "../loads/coordinates.ts";
import { lineResultant, pointResultant } from "../loads/resultants.ts";
import type { LoadTransferStrategyId, StructuralMember, StructuralNode, Vector } from "../model.ts";
import { stableHash } from "../validation/fingerprint.ts";
import type { EquivalentMemberLoad, LoadTransferDiagnostic, SupportingMemberRef } from "./contracts.ts";
import type { ProjectedLineSlice } from "./polygon2d.ts";
import type { LoadTransferTolerancePolicy } from "./tolerances.ts";

function classifyDistribution(
  startPos: number,
  endPos: number,
  w0: Vector,
  w1: Vector,
  tol: number,
): EquivalentMemberLoad["distributionKind"] {
  const n0 = magnitude(w0);
  const n1 = magnitude(w1);
  const maxN = Math.max(n0, n1, 1);
  const diff = magnitude(subtract(w1, w0));
  if (diff <= maxN * 1e-4) {
    return startPos <= tol && endPos >= 1 - tol ? "uniform" : "partial";
  }
  if (n0 <= maxN * 1e-4 || n1 <= maxN * 1e-4) return "triangular";
  return "trapezoidal";
}

function makeDerivedMemberLoadId(
  sourceSurfaceId: string,
  sourceLoadId: string,
  receiverMemberId: string,
  index: number,
  startPos: number,
  endPos: number,
): string {
  return "ltr:mem:" + stableHash(
    `${sourceSurfaceId}|${sourceLoadId}|${receiverMemberId}|${index}|${startPos.toFixed(6)}|${endPos.toFixed(6)}`,
  );
}

/**
 * Projects surface-local line slices onto a canonical V0.3.4-compatible EquivalentMemberLoad
 * along the receiver member's true [startNode -> endNode] orientation.
 * Handles reversed member orientation and eccentricity-induced moments explicitly.
 */
export function buildEquivalentMemberLoadsFromSlices(input: {
  readonly sourceSurfaceId: string;
  readonly sourceLoadId: string;
  readonly caseId?: string;
  readonly support: SupportingMemberRef;
  readonly member: StructuralMember;
  readonly startNode: StructuralNode;
  readonly endNode: StructuralNode;
  readonly slices: readonly ProjectedLineSlice[];
  readonly transferMethod: LoadTransferStrategyId;
  readonly activeForSolver: boolean;
  readonly referenceOrigin: Vector;
  readonly assumptions: readonly string[];
  readonly policy: LoadTransferTolerancePolicy;
  readonly diagnostics: LoadTransferDiagnostic[];
}): EquivalentMemberLoad[] {
  const { support, startNode, endNode, slices, referenceOrigin, policy } = input;
  const memberVec = subtract(endNode.position, startNode.position);
  const memberLen = magnitude(memberVec);
  if (memberLen <= policy.minSegmentLengthM) return [];
  const memberAxis = scale(memberVec, 1 / memberLen);

  // Eccentricity vector from member axis to surface plane:
  // Connection stores eccentricityM such that p_surface + eccentricityM = p_member,
  // so r_from_member_to_surface = -eccentricityM.
  // Moving force f from surface to member produces equivalent couple m_ecc = r_from_member_to_surface × f.
  const hasEcc = magnitude(support.eccentricityM) > policy.geometricAbsoluteM;
  const rFromMemberToSurface = hasEcc ? scale(support.eccentricityM, -1) : zeroVector;
  if (hasEcc && slices.length > 0) {
    input.diagnostics.push({
      code: "ltr-eccentricity-moment-generated",
      severity: "info",
      surfaceId: input.sourceSurfaceId,
      loadId: input.sourceLoadId,
      memberId: support.memberId,
      message: "Surface-to-member connection eccentricity generated an equivalent distributed torsional/bending moment on the receiver member.",
      metrics: { eccentricityNormM: Number(magnitude(support.eccentricityM).toFixed(6)) },
    });
  }

  const [intStart, intEnd] = support.memberInterval;
  const out: EquivalentMemberLoad[] = [];
  let idx = 0;

  for (const slice of slices) {
    const frac0 = Math.max(0, Math.min(1, slice.u0 / support.lengthM));
    const frac1 = Math.max(0, Math.min(1, slice.u1 / support.lengthM));
    if (frac1 - frac0 <= 1e-9) continue;

    // Map support local fraction onto receiver member [0, 1] parameter respecting reversed orientation
    const rawT0 = intStart + (intEnd - intStart) * frac0;
    const rawT1 = intStart + (intEnd - intStart) * frac1;
    const reversed = rawT1 < rawT0;
    const startPosition = Math.max(0, Math.min(1, reversed ? rawT1 : rawT0));
    const endPosition = Math.max(0, Math.min(1, reversed ? rawT0 : rawT1));
    const segLen = (endPosition - startPosition) * memberLen;
    if (segLen <= policy.minSegmentLengthM) continue;

    const rawW0 = reversed ? slice.endForceNPerM : slice.startForceNPerM;
    const rawW1 = reversed ? slice.startForceNPerM : slice.endForceNPerM;
    const rawM0 = reversed ? slice.endMomentNmPerM : slice.startMomentNmPerM;
    const rawM1 = reversed ? slice.startMomentNmPerM : slice.endMomentNmPerM;

    // Include exact eccentricity couple m = r_from_member_to_surface × w
    const startMoment = hasEcc ? add(rawM0, cross(rFromMemberToSurface, rawW0)) : rawM0;
    const endMoment = hasEcc ? add(rawM1, cross(rFromMemberToSurface, rawW1)) : rawM1;

    const startPointGlobal = lerp(startNode.position, endNode.position, startPosition);
    const endPointGlobal = lerp(startNode.position, endNode.position, endPosition);
    const res = lineResultant(startPointGlobal, memberAxis, segLen, rawW0, rawW1, startMoment, endMoment, referenceOrigin);
    if (!res) continue;

    const hasMoments = magnitude(startMoment) > policy.minForceMagnitudeN || magnitude(endMoment) > policy.minForceMagnitudeN;
    out.push({
      id: makeDerivedMemberLoadId(input.sourceSurfaceId, input.sourceLoadId, support.memberId, idx++, startPosition, endPosition),
      sourceLoadId: input.sourceLoadId,
      sourceSurfaceId: input.sourceSurfaceId,
      caseId: input.caseId,
      receiverMemberId: support.memberId,
      transferMethod: input.transferMethod,
      distributionKind: classifyDistribution(startPosition, endPosition, rawW0, rawW1, 1e-4),
      frame: "global",
      spanBasis: "centerline",
      positionBasis: "relative",
      startPosition,
      endPosition,
      startPointGlobal,
      endPointGlobal,
      lengthM: segLen,
      startForceNPerM: rawW0,
      endForceNPerM: rawW1,
      ...(hasMoments ? { startMomentNmPerM: startMoment, endMomentNmPerM: endMoment } : {}),
      resultant: res,
      activeForSolver: input.activeForSolver,
      readOnly: true,
      assumptions: input.assumptions,
      provenance: {
        origin: "computed",
        confidence: input.transferMethod === "two-way-tributary" ? "partial" : "verified-data",
        method: `load-transfer:${input.transferMethod}`,
      },
    });
  }

  return out;
}

/**
 * Projects a concentrated load directly onto a confirmed supporting member at normalized
 * support coordinate `u / support.lengthM`.
 */
export function buildEquivalentPointMemberLoad(input: {
  readonly sourceSurfaceId: string;
  readonly sourceLoadId: string;
  readonly caseId?: string;
  readonly support: SupportingMemberRef;
  readonly startNode: StructuralNode;
  readonly endNode: StructuralNode;
  readonly uOnSupport: number;
  readonly forceGlobalN: Vector;
  readonly momentGlobalNm: Vector;
  readonly transferMethod: LoadTransferStrategyId;
  readonly activeForSolver: boolean;
  readonly referenceOrigin: Vector;
  readonly assumptions: readonly string[];
  readonly policy: LoadTransferTolerancePolicy;
  readonly diagnostics: LoadTransferDiagnostic[];
}): EquivalentMemberLoad | undefined {
  const { support, startNode, endNode, uOnSupport, forceGlobalN, momentGlobalNm, referenceOrigin, policy } = input;
  const frac = Math.max(0, Math.min(1, uOnSupport / support.lengthM));
  const [intStart, intEnd] = support.memberInterval;
  const tMember = Math.max(0, Math.min(1, intStart + (intEnd - intStart) * frac));
  const ptGlobal = lerp(startNode.position, endNode.position, tMember);

  const hasEcc = magnitude(support.eccentricityM) > policy.geometricAbsoluteM;
  const rFromMemberToSurface = hasEcc ? scale(support.eccentricityM, -1) : zeroVector;
  const totalMoment = hasEcc ? add(momentGlobalNm, cross(rFromMemberToSurface, forceGlobalN)) : momentGlobalNm;
  if (hasEcc) {
    input.diagnostics.push({
      code: "ltr-eccentricity-moment-generated",
      severity: "info",
      surfaceId: input.sourceSurfaceId,
      loadId: input.sourceLoadId,
      memberId: support.memberId,
      message: "Surface-to-member connection eccentricity generated an equivalent point moment on the receiver member.",
    });
  }

  const res = pointResultant(ptGlobal, forceGlobalN, totalMoment, referenceOrigin);
  if (!res) return undefined;

  return {
    id: makeDerivedMemberLoadId(input.sourceSurfaceId, input.sourceLoadId, support.memberId, 0, tMember, tMember),
    sourceLoadId: input.sourceLoadId,
    sourceSurfaceId: input.sourceSurfaceId,
    caseId: input.caseId,
    receiverMemberId: support.memberId,
    transferMethod: input.transferMethod,
    distributionKind: "point",
    frame: "global",
    spanBasis: "centerline",
    positionBasis: "relative",
    startPosition: tMember,
    endPosition: tMember,
    startPointGlobal: ptGlobal,
    endPointGlobal: ptGlobal,
    lengthM: 0,
    pointForceN: forceGlobalN,
    ...(magnitude(totalMoment) > policy.minForceMagnitudeN ? { pointMomentNm: totalMoment } : {}),
    resultant: res,
    activeForSolver: input.activeForSolver,
    readOnly: true,
    assumptions: input.assumptions,
    provenance: {
      origin: "computed",
      confidence: "verified-data",
      method: `load-transfer:${input.transferMethod}`,
    },
  };
}
