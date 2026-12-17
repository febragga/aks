import { geometryToleranceM } from "../model.ts";

/**
 * Centralized SI numerical tolerance policy for AKS V0.4.3 Load Transfer Engine.
 * All thresholds are explicit, deterministic, and scale-aware for large-coordinate IFC models.
 */
export interface LoadTransferTolerancePolicy {
  /** Absolute geometric distance tolerance in meters. */
  readonly geometricAbsoluteM: number;
  /** Relative geometric tolerance scaled by characteristic surface dimension. */
  readonly geometricRelative: number;
  /** Minimum meaningful area in m² (below this, slivers are treated as zero area). */
  readonly areaAbsoluteM2: number;
  /** Relative area tolerance for tributary partition conservation. */
  readonly areaRelative: number;
  /** Minimum angular alignment cosine/sine tolerance (radians). */
  readonly angleRad: number;
  /** Absolute force equilibrium tolerance in Newtons. */
  readonly forceAbsoluteN: number;
  /** Relative force equilibrium tolerance (dimensionless). */
  readonly forceRelative: number;
  /** Absolute moment equilibrium tolerance in N·m. */
  readonly momentAbsoluteNm: number;
  /** Relative moment equilibrium tolerance (dimensionless). */
  readonly momentRelative: number;
  /** Minimum segment length in meters to emit an equivalent member load interval. */
  readonly minSegmentLengthM: number;
  /** Minimum load magnitude in N or N/m below which a derived segment is ignored as numerical noise. */
  readonly minForceMagnitudeN: number;
}

export const defaultLoadTransferTolerances: LoadTransferTolerancePolicy = {
  geometricAbsoluteM: 1e-6,
  geometricRelative: 1e-7,
  areaAbsoluteM2: 1e-8,
  areaRelative: 1e-6,
  angleRad: 1e-4,
  forceAbsoluteN: 1e-4,
  forceRelative: 1e-5,
  momentAbsoluteNm: 1e-3,
  momentRelative: 1e-5,
  minSegmentLengthM: 1e-5,
  minForceMagnitudeN: 1e-9,
};

export function resolveLoadTransferTolerances(
  projectToleranceM = geometryToleranceM,
  overrides?: Partial<LoadTransferTolerancePolicy>,
): LoadTransferTolerancePolicy {
  const baseGeom = Number.isFinite(projectToleranceM) && projectToleranceM > 0
    ? Math.max(projectToleranceM, 1e-8)
    : defaultLoadTransferTolerances.geometricAbsoluteM;
  return {
    ...defaultLoadTransferTolerances,
    geometricAbsoluteM: Math.max(baseGeom, defaultLoadTransferTolerances.geometricAbsoluteM),
    ...overrides,
  };
}

export function scaleAwareGeometricTolerance(
  policy: LoadTransferTolerancePolicy,
  characteristicLengthM: number,
): number {
  const span = Number.isFinite(characteristicLengthM) && characteristicLengthM > 0 ? characteristicLengthM : 1;
  return Math.max(policy.geometricAbsoluteM, span * policy.geometricRelative);
}

export function scaleAwareAreaTolerance(
  policy: LoadTransferTolerancePolicy,
  referenceAreaM2: number,
): number {
  const area = Number.isFinite(referenceAreaM2) && referenceAreaM2 > 0 ? referenceAreaM2 : 1;
  return Math.max(policy.areaAbsoluteM2, area * policy.areaRelative);
}

export function scaleAwareForceTolerance(
  policy: LoadTransferTolerancePolicy,
  referenceForceN: number,
): number {
  const ref = Number.isFinite(referenceForceN) && referenceForceN > 0 ? referenceForceN : 0;
  return Math.max(policy.forceAbsoluteN, ref * policy.forceRelative);
}

export function scaleAwareMomentTolerance(
  policy: LoadTransferTolerancePolicy,
  referenceMomentNm: number,
  referenceForceN: number,
  characteristicArmM: number,
): number {
  const refM = Number.isFinite(referenceMomentNm) && referenceMomentNm > 0 ? referenceMomentNm : 0;
  const armRef = Number.isFinite(referenceForceN) && Number.isFinite(characteristicArmM)
    ? Math.abs(referenceForceN) * Math.max(1, Math.abs(characteristicArmM))
    : 0;
  return Math.max(policy.momentAbsoluteNm, Math.max(refM, armRef) * policy.momentRelative);
}
