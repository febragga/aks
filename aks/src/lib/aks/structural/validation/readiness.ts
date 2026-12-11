import type {
  ValidationIssue,
  ValidationReadiness,
  ValidationReadinessStatusKey,
  ValidationRule,
  ValidationRuleResult,
} from "./types.ts";

/**
 * Evaluates formal V0.4.0 analysis readiness from a completed validation pass.
 *
 * Strict engineering boundaries:
 * - Zero errors means "modelValid" within implemented V0.4.0 checks ONLY.
 * - `solverReady` and `analysisReady` ALWAYS remain `false` in V0.4.0 because
 *   connectivity/mechanism screening (V0.4.1), surface/load-transfer/meshing
 *   (V0.4.2–V0.4.4), analysis compiler (V0.4.5), and solver (V0.5.0) are pending.
 */
export function evaluateValidationReadiness(input: {
  readonly rules: readonly ValidationRule[];
  readonly ruleResults: readonly ValidationRuleResult[];
  readonly issues: readonly ValidationIssue[];
  readonly upToDate: boolean;
  readonly hasEntities: boolean;
}): ValidationReadiness {
  const mandatoryIds = new Set(input.rules.filter((r) => r.mandatory).map((r) => r.id));
  const byCategoryError = (category: ValidationIssue["category"]) =>
    input.issues.some((i) => i.category === category && i.severity === "error");

  const referentialIntegrity = !byCategoryError("integrity");
  const geometryValid = !byCategoryError("geometry");
  const propertiesConsistent = !byCategoryError("section") && !byCategoryError("material");
  const loadsValid = !byCategoryError("load");
  const boundaryConditionsValid = !byCategoryError("boundary");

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
    propertiesConsistent &&
    loadsValid &&
    boundaryConditionsValid &&
    !anyError &&
    !mandatoryInconclusive;

  const blockingReasons: string[] = [];
  if (!input.upToDate) blockingReasons.push("validation-outdated");
  if (!input.hasEntities) blockingReasons.push("empty-model");
  if (!referentialIntegrity) blockingReasons.push("referential-integrity-errors");
  if (!geometryValid) blockingReasons.push("geometry-errors");
  if (!propertiesConsistent) blockingReasons.push("property-errors");
  if (!boundaryConditionsValid) blockingReasons.push("boundary-condition-errors");
  if (!loadsValid) blockingReasons.push("load-errors");
  if (mandatoryInconclusive) blockingReasons.push("mandatory-checks-inconclusive");
  blockingReasons.push("connectivity-and-stability-pending-v041");
  blockingReasons.push("solver-unavailable-pending-v050");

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
