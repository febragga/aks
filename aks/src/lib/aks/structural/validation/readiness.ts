import type {
  ValidationIssue,
  ValidationReadiness,
  ValidationReadinessStatusKey,
  ValidationRule,
  ValidationRuleResult,
} from "./types.ts";

/**
 * Evaluates formal V0.4.1 analysis readiness from a completed validation pass.
 *
 * Strict engineering boundaries:
 * - Zero errors means "modelValid" within implemented V0.4.0–V0.4.1 checks ONLY.
 * - A model with zero 2D surfaces is NOT penalized (`surfaceModelReady: "not-applicable"`).
 * - `numericalStabilityVerified` ALWAYS remains `false` (no global stiffness matrix / eigenvalue analysis).
 * - `solverReady` and `analysisReady` ALWAYS remain `false` (solver is V0.5.0+).
 */
export function evaluateValidationReadiness(input: {
  readonly rules: readonly ValidationRule[];
  readonly ruleResults: readonly ValidationRuleResult[];
  readonly issues: readonly ValidationIssue[];
  readonly upToDate: boolean;
  readonly hasEntities: boolean;
  readonly hasSurfaces?: boolean;
}): ValidationReadiness {
  const mandatoryIds = new Set(input.rules.filter((r) => r.mandatory).map((r) => r.id));
  const resultByRule = new Map(input.ruleResults.map((r) => [r.ruleId, r]));
  const byCategoryError = (category: ValidationIssue["category"]) =>
    input.issues.some((i) => i.category === category && i.severity === "error");

  const referentialIntegrity = !byCategoryError("integrity");
  const geometryValid = !byCategoryError("geometry");
  const propertiesConsistent = !byCategoryError("section") && !byCategoryError("material");
  const loadsValid = !byCategoryError("load");
  const boundaryConditionsValid = !byCategoryError("boundary") && !byCategoryError("kinematics");
  const topologyValid =
    referentialIntegrity &&
    geometryValid &&
    !byCategoryError("connectivity") &&
    !byCategoryError("constraints");

  const ruleRan = (id: string) => {
    const res = resultByRule.get(id);
    return Boolean(res && res.status !== "not-executed");
  };
  const connectivityChecked = ruleRan("CON-001") && ruleRan("CON-002");
  const constraintsChecked = ruleRan("CON-006") && ruleRan("CON-008");
  const supportConnectivityChecked = ruleRan("CON-002") && ruleRan("BND-001");
  const mechanismScreeningCompleted = ruleRan("CON-009") && ruleRan("CON-010");
  const unresolvedMechanismWarnings = input.issues.filter(
    (i) => i.category === "mechanism-screening" && (i.severity === "error" || i.severity === "warning"),
  ).length;

  const mandatoryInconclusive = input.ruleResults.some(
    (r) => mandatoryIds.has(r.ruleId) && (r.status === "inconclusive" || r.status === "not-executed"),
  );
  const anyError = input.issues.some((i) => i.severity === "error");
  const anyWarning = input.issues.some((i) => i.severity === "warning");

  const modelValid =
    input.upToDate &&
    input.hasEntities &&
    referentialIntegrity &&
    geometryValid &&
    topologyValid &&
    propertiesConsistent &&
    loadsValid &&
    boundaryConditionsValid &&
    !anyError &&
    !mandatoryInconclusive;

  const surfaceModelReady: "not-applicable" | false = input.hasSurfaces ? false : "not-applicable";

  const blockingReasons: string[] = [];
  if (!input.upToDate) blockingReasons.push("validation-outdated");
  if (!input.hasEntities) blockingReasons.push("empty-model");
  if (!referentialIntegrity) blockingReasons.push("referential-integrity-errors");
  if (!geometryValid) blockingReasons.push("geometry-errors");
  if (!topologyValid) blockingReasons.push("connectivity-or-constraint-errors");
  if (!propertiesConsistent) blockingReasons.push("property-errors");
  if (!boundaryConditionsValid) blockingReasons.push("boundary-or-kinematic-errors");
  if (!loadsValid) blockingReasons.push("load-errors");
  if (mandatoryInconclusive) blockingReasons.push("mandatory-checks-inconclusive");
  if (input.hasSurfaces) blockingReasons.push("analytical-surface-core-pending-v042");
  blockingReasons.push("discretization-and-compiler-pending-v044-v045");
  blockingReasons.push("numerical-stability-unverified-solver-pending-v050");

  let statusKey: ValidationReadinessStatusKey;
  if (!input.upToDate || mandatoryInconclusive || !input.hasEntities) {
    statusKey = "validation-incomplete";
  } else if (anyError) {
    statusKey = "validation-failed";
  } else if (anyWarning) {
    statusKey = "model-valid-with-warnings";
  } else {
    statusKey = "model-valid-within-checks";
  }

  return {
    modelValid,
    topologyValid,
    connectivityChecked,
    constraintsChecked,
    supportConnectivityChecked,
    mechanismScreeningCompleted,
    unresolvedMechanismWarnings,
    surfaceModelReady,
    meshReady: false,
    numericalStabilityVerified: false,
    referentialIntegrity,
    geometryValid,
    propertiesConsistent,
    loadsValid,
    boundaryConditionsValid,
    validationUpToDate: input.upToDate,
    requiredCapabilitiesAvailable: false,
    analysisReady: false,
    solverReady: false,
    statusKey,
    blockingReasons,
  };
}
