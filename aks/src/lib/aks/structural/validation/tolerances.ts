import { geometryToleranceM } from "../model.ts";

/**
 * Centralized SI tolerance policy for the Structural Validation Engine (V0.4.0).
 * All linear tolerances are in meters (m), angles in radians (rad), and relative ratios dimensionless.
 */
export interface ValidationTolerance {
  /** Base absolute geometric tolerance for coincidence / zero-length checks (m). Default: 1e-8 m. */
  readonly geometricAbsoluteM: number;
  /** Threshold below which two distinct nodes are flagged as coincident/near-coincident (m). Default: 1e-4 m (0.1 mm). */
  readonly coincidentNodeM: number;
  /** Threshold below which a member is considered numerically degenerate / zero-length (m). Default: 1e-6 m. */
  readonly zeroLengthMemberM: number;
  /** Threshold below which a non-degenerate member is flagged as suspiciously short (m). Default: 0.05 m (50 mm). */
  readonly shortMemberWarningM: number;
  /** Collinear/overlap transverse distance tolerance between two member segments (m). Default: 1e-4 m (0.1 mm). */
  readonly overlapDistanceM: number;
  /** Non-nodal 3D intersection proximity tolerance between two member segments (m). Default: 1e-4 m (0.1 mm). */
  readonly intersectionDistanceM: number;
  /** Relative numerical tolerance for dimensionless comparisons. Default: 1e-6. */
  readonly relativeTolerance: number;
  /** Angular tolerance for frame orthogonality and axis alignment checks (rad). Default: 1e-3 rad (~0.057 deg). */
  readonly angularToleranceRad: number;
  /** Strict numerical epsilon for floating-point guards (determinants, unit norms). Default: 1e-10. */
  readonly numericEpsilon: number;
  /** Relative tolerance for inertia tensor positive-definiteness (Iy*Iz - Iyz^2 > tol * Iy * Iz). Default: 1e-10. */
  readonly inertiaDeterminantRelTol: number;
  /** Isotropic elastic constant relative discrepancy tolerated as informational (catalog rounding). Default: 0.005 (0.5%). */
  readonly elasticInfoRelTol: number;
  /** Isotropic elastic constant relative discrepancy threshold between warning and error. Default: 0.05 (5%). */
  readonly elasticWarningRelTol: number;
  /** Physical-analytical declared axis deviation threshold when no end offsets explain eccentricity (m). Default: 0.05 m. */
  readonly physicalAxisDeviationM: number;
  /** Maximum supported absolute coordinate magnitude in SI meters. Default: 1e7 m (10,000 km). */
  readonly maxCoordinateAbsM: number;
  /** Suspiciously small median member length indicating possible unit-scale mismatch (m). Default: 0.01 m (10 mm). */
  readonly scaleSuspiciousMinMemberM: number;
  /** Suspiciously large median member length indicating possible mm-imported-as-m mismatch (m). Default: 500 m. */
  readonly scaleSuspiciousMaxMemberM: number;
}

export const DEFAULT_VALIDATION_TOLERANCES: ValidationTolerance = {
  geometricAbsoluteM: geometryToleranceM,
  coincidentNodeM: 1e-4,
  zeroLengthMemberM: 1e-6,
  shortMemberWarningM: 0.05,
  overlapDistanceM: 1e-4,
  intersectionDistanceM: 1e-4,
  relativeTolerance: 1e-6,
  angularToleranceRad: 1e-3,
  numericEpsilon: 1e-10,
  inertiaDeterminantRelTol: 1e-10,
  elasticInfoRelTol: 0.005,
  elasticWarningRelTol: 0.05,
  physicalAxisDeviationM: 0.05,
  maxCoordinateAbsM: 1e7,
  scaleSuspiciousMinMemberM: 0.01,
  scaleSuspiciousMaxMemberM: 500,
};

function clampPositive(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function resolveValidationTolerances(
  projectToleranceM = geometryToleranceM,
  overrides?: Partial<ValidationTolerance>,
): ValidationTolerance {
  const baseAbs = clampPositive(overrides?.geometricAbsoluteM, clampPositive(projectToleranceM, geometryToleranceM));
  const zeroLength = Math.max(baseAbs, clampPositive(overrides?.zeroLengthMemberM, DEFAULT_VALIDATION_TOLERANCES.zeroLengthMemberM));
  const coincident = Math.max(baseAbs, clampPositive(overrides?.coincidentNodeM, DEFAULT_VALIDATION_TOLERANCES.coincidentNodeM));
  const shortWarn = Math.max(zeroLength, clampPositive(overrides?.shortMemberWarningM, DEFAULT_VALIDATION_TOLERANCES.shortMemberWarningM));
  return {
    geometricAbsoluteM: baseAbs,
    coincidentNodeM: coincident,
    zeroLengthMemberM: zeroLength,
    shortMemberWarningM: shortWarn,
    overlapDistanceM: Math.max(baseAbs, clampPositive(overrides?.overlapDistanceM, DEFAULT_VALIDATION_TOLERANCES.overlapDistanceM)),
    intersectionDistanceM: Math.max(baseAbs, clampPositive(overrides?.intersectionDistanceM, DEFAULT_VALIDATION_TOLERANCES.intersectionDistanceM)),
    relativeTolerance: clampPositive(overrides?.relativeTolerance, DEFAULT_VALIDATION_TOLERANCES.relativeTolerance),
    angularToleranceRad: clampPositive(overrides?.angularToleranceRad, DEFAULT_VALIDATION_TOLERANCES.angularToleranceRad),
    numericEpsilon: clampPositive(overrides?.numericEpsilon, DEFAULT_VALIDATION_TOLERANCES.numericEpsilon),
    inertiaDeterminantRelTol: clampPositive(overrides?.inertiaDeterminantRelTol, DEFAULT_VALIDATION_TOLERANCES.inertiaDeterminantRelTol),
    elasticInfoRelTol: clampPositive(overrides?.elasticInfoRelTol, DEFAULT_VALIDATION_TOLERANCES.elasticInfoRelTol),
    elasticWarningRelTol: clampPositive(overrides?.elasticWarningRelTol, DEFAULT_VALIDATION_TOLERANCES.elasticWarningRelTol),
    physicalAxisDeviationM: Math.max(baseAbs, clampPositive(overrides?.physicalAxisDeviationM, DEFAULT_VALIDATION_TOLERANCES.physicalAxisDeviationM)),
    maxCoordinateAbsM: clampPositive(overrides?.maxCoordinateAbsM, DEFAULT_VALIDATION_TOLERANCES.maxCoordinateAbsM),
    scaleSuspiciousMinMemberM: clampPositive(overrides?.scaleSuspiciousMinMemberM, DEFAULT_VALIDATION_TOLERANCES.scaleSuspiciousMinMemberM),
    scaleSuspiciousMaxMemberM: clampPositive(overrides?.scaleSuspiciousMaxMemberM, DEFAULT_VALIDATION_TOLERANCES.scaleSuspiciousMaxMemberM),
  };
}
