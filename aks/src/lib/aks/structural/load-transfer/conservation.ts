import { add, magnitude, subtract } from "../geometry.ts";
import { zeroVector } from "../loads/coordinates.ts";
import { sumResultants, type Resultant } from "../loads/resultants.ts";
import type { Vector } from "../model.ts";
import type {
  ConservationCheck,
  ConservationStatus,
  EquivalentMemberLoad,
  FemLoadDescriptor,
  LoadTransferDiagnostic,
  TributaryRegion,
} from "./contracts.ts";
import { computeTributaryOverlapArea } from "./tributary.ts";
import {
  scaleAwareAreaTolerance,
  scaleAwareForceTolerance,
  scaleAwareMomentTolerance,
  type LoadTransferTolerancePolicy,
} from "./tolerances.ts";

/**
 * Independent vector force, moment, and area conservation verifier (LTR-13).
 *
 * Verifies:
 *   ΣF_source = ΣF_transferred + ΣF_unassigned
 *   ΣM_source = ΣM_transferred + ΣM_unassigned   (about common referenceOrigin)
 *   A_loaded  = ΣA_tributary   + A_unassigned    (for area loads)
 *
 * NEVER normalizes or rescales derived loads to force equilibrium.
 */
export function verifyLoadConservation(input: {
  readonly surfaceId: string;
  readonly loadId: string;
  readonly referenceOrigin: Vector;
  readonly characteristicArmM: number;
  readonly sourceResultant: Resultant;
  readonly loadedAreaM2: number;
  readonly isAreaLoad: boolean;
  readonly resolvedStrategy: "one-way" | "two-way-tributary" | "direct" | "fem-surface";
  readonly unsupported: boolean;
  readonly tributaryRegions: readonly TributaryRegion[];
  readonly equivalentMemberLoads: readonly EquivalentMemberLoad[];
  readonly femDescriptor?: FemLoadDescriptor;
  readonly explicitUnassignedResultant?: Resultant;
  readonly policy: LoadTransferTolerancePolicy;
  readonly diagnostics: LoadTransferDiagnostic[];
}): ConservationCheck {
  const {
    referenceOrigin,
    characteristicArmM,
    sourceResultant,
    loadedAreaM2,
    isAreaLoad,
    resolvedStrategy,
    unsupported,
    tributaryRegions,
    equivalentMemberLoads,
    femDescriptor,
    explicitUnassignedResultant,
    policy,
  } = input;

  // Compute transferred resultant from the chosen representation
  let transferredRes: Resultant;
  if (resolvedStrategy === "fem-surface" && femDescriptor && femDescriptor.readiness.descriptorValid) {
    transferredRes = femDescriptor.resultant;
  } else {
    transferredRes = sumResultants(equivalentMemberLoads.map((l) => [l.resultant, 1] as const))
      ?? { forceN: zeroVector, momentNm: zeroVector };
  }

  // Compute unassigned resultant from unassigned tributary regions or explicit unresolved residual
  const unassignedRegions = tributaryRegions.filter((r) => r.kind === "unassigned");
  let unassignedRes: Resultant;
  if (explicitUnassignedResultant) {
    unassignedRes = explicitUnassignedResultant;
  } else if (resolvedStrategy === "fem-surface") {
    unassignedRes = { forceN: zeroVector, momentNm: zeroVector };
  } else {
    unassignedRes = sumResultants(unassignedRegions.map((r) => [r.resultant, 1] as const))
      ?? { forceN: zeroVector, momentNm: zeroVector };
  }

  const accountedForce = add(transferredRes.forceN, unassignedRes.forceN);
  const accountedMoment = add(transferredRes.momentNm, unassignedRes.momentNm);
  const forceResidualN = subtract(sourceResultant.forceN, accountedForce);
  const momentResidualNm = subtract(sourceResultant.momentNm, accountedMoment);

  const finiteOk = [...sourceResultant.forceN, ...sourceResultant.momentNm, ...accountedForce, ...accountedMoment].every(Number.isFinite);
  const sourceForceNorm = magnitude(sourceResultant.forceN);
  const sourceMomentNorm = magnitude(sourceResultant.momentNm);
  const forceErrorNormN = magnitude(forceResidualN);
  const momentErrorNormNm = magnitude(momentResidualNm);

  const forceToleranceN = scaleAwareForceTolerance(policy, sourceForceNorm);
  const momentToleranceNm = scaleAwareMomentTolerance(policy, sourceMomentNorm, sourceForceNorm, characteristicArmM);

  const forcePassed = finiteOk && forceErrorNormN <= forceToleranceN;
  const momentPassed = finiteOk && momentErrorNormNm <= momentToleranceNm;

  // Area conservation & overlap detection (for area-based loads with tributary partitions)
  let tributaryAreaM2 = 0;
  let unassignedAreaM2 = 0;
  let overlapAreaM2 = 0;
  let areaErrorM2 = 0;
  let areaToleranceM2 = scaleAwareAreaTolerance(policy, loadedAreaM2);
  let areaPassed = true;
  let overlapDetected = false;

  if (isAreaLoad) {
    if (resolvedStrategy === "fem-surface" && femDescriptor?.readiness.descriptorValid) {
      tributaryAreaM2 = loadedAreaM2;
      unassignedAreaM2 = 0;
      areaErrorM2 = 0;
      areaPassed = true;
    } else {
      tributaryAreaM2 = tributaryRegions
        .filter((r) => r.kind === "tributary")
        .reduce((sum, r) => sum + r.areaM2, 0);
      unassignedAreaM2 = unassignedRegions.reduce((sum, r) => sum + r.areaM2, 0);
      areaErrorM2 = Math.abs(loadedAreaM2 - (tributaryAreaM2 + unassignedAreaM2));
      areaPassed = Number.isFinite(areaErrorM2) && areaErrorM2 <= areaToleranceM2;
      overlapAreaM2 = computeTributaryOverlapArea(tributaryRegions, policy.geometricAbsoluteM * 0.1);
      overlapDetected = overlapAreaM2 > areaToleranceM2;
    }
  } else {
    areaToleranceM2 = policy.areaAbsoluteM2;
  }

  if (overlapDetected) {
    input.diagnostics.push({
      code: "ltr-tributary-overlap-detected",
      severity: "error",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Overlapping tributary regions were detected within the same load allocation.",
      metrics: { overlapAreaM2 },
    });
  }
  if (!areaPassed) {
    input.diagnostics.push({
      code: "ltr-conservation-area-failed",
      severity: "error",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Tributary area partition failed area conservation (A_loaded != ΣA_tributary + A_unassigned).",
      metrics: { loadedAreaM2, tributaryAreaM2, unassignedAreaM2, areaErrorM2, areaToleranceM2 },
    });
  }
  if (!forcePassed) {
    input.diagnostics.push({
      code: "ltr-conservation-force-failed",
      severity: "error",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Load transfer failed resultant force conservation check.",
      metrics: { forceErrorNormN, forceToleranceN },
    });
  }
  if (!momentPassed) {
    input.diagnostics.push({
      code: "ltr-conservation-moment-failed",
      severity: "error",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Load transfer failed resultant moment conservation check about the common reference origin.",
      metrics: { momentErrorNormNm, momentToleranceNm, forcePassed },
    });
  }

  const transferredForceNorm = magnitude(transferredRes.forceN);
  const unassignedForceNorm = magnitude(unassignedRes.forceN);
  const transferredMomentNorm = magnitude(transferredRes.momentNm);
  const unassignedMomentNorm = magnitude(unassignedRes.momentNm);
  const hasTransferred = transferredForceNorm > policy.minForceMagnitudeN || transferredMomentNorm > policy.minForceMagnitudeN;
  const hasUnassigned = unassignedForceNorm > forceToleranceN || unassignedMomentNorm > momentToleranceNm
    || (isAreaLoad && unassignedAreaM2 > areaToleranceM2);

  let status: ConservationStatus;
  if (!finiteOk) {
    status = "numerically-inconclusive";
  } else if (unsupported) {
    status = "unsupported";
  } else if (!forcePassed || !momentPassed || !areaPassed || overlapDetected) {
    status = "failed-conservation";
  } else if (!hasTransferred && hasUnassigned) {
    status = "unassigned";
  } else if (hasTransferred && hasUnassigned) {
    status = "partially-transferred";
    input.diagnostics.push({
      code: "ltr-partial-transfer",
      severity: "warning",
      surfaceId: input.surfaceId,
      loadId: input.loadId,
      message: "Load was only partially transferred; residual unassigned load remains.",
      metrics: { transferredForceNorm, unassignedForceNorm },
    });
  } else {
    status = "verified";
  }

  return {
    status,
    referenceOrigin,
    sourceForceN: sourceResultant.forceN,
    transferredForceN: transferredRes.forceN,
    unassignedForceN: unassignedRes.forceN,
    forceResidualN,
    forceErrorNormN,
    forceToleranceN,
    forcePassed,
    sourceMomentNm: sourceResultant.momentNm,
    transferredMomentNm: transferredRes.momentNm,
    unassignedMomentNm: unassignedRes.momentNm,
    momentResidualNm,
    momentErrorNormNm,
    momentToleranceNm,
    momentPassed,
    loadedAreaM2,
    tributaryAreaM2,
    unassignedAreaM2,
    areaErrorM2,
    areaToleranceM2,
    areaPassed,
    overlapAreaM2,
    overlapDetected,
  };
}
