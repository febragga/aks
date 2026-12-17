import type { LoadTransferReadinessSummary } from "../load-transfer/contracts.ts";
import type {
  ValidationIssue,
  ValidationReadiness,
  ValidationReadinessStatusKey,
  ValidationRule,
  ValidationRuleResult,
} from "./types.ts";

/**
 * Evaluates model and analysis readiness from a completed validation pass.
 *
 * Strict engineering boundaries:
 * - Zero errors means "modelValid" within implemented checks.
 * - A model with zero 2D surfaces is NOT penalized (`surfaceModelReady: "not-applicable"`, `loadTransferReady: "not-applicable"`).
 * - `loadTransferReady` is true ONLY when all load transfer gates pass (valid surface loads, conservation verified, resolved, valid FEM descriptors).
 * - `meshReady`, `numericalStabilityVerified`, `analysisReady`, and `solverReady` ALWAYS remain `false`.
 */
export function evaluateValidationReadiness(input: {
  readonly rules: readonly ValidationRule[];
  readonly ruleResults: readonly ValidationRuleResult[];
  readonly issues: readonly ValidationIssue[];
  readonly upToDate: boolean;
  readonly hasEntities: boolean;
  readonly hasSurfaces?: boolean;
  readonly loadTransferReadiness?: LoadTransferReadinessSummary;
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
  const mechanismScreeningCompleted = !input.hasSurfaces && ruleRan("CON-009") && ruleRan("CON-010");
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

  const surfacePassed = (...ids: string[]) => input.upToDate && ids.every((id) => resultByRule.get(id)?.status === "passed"
    && !input.issues.some((issue) => issue.ruleId === id));
  const surfaceGeometryValid = input.hasSurfaces ? surfacePassed("SRF-GEO-001", "SRF-REF-001", "SRF-OPN-001") : "not-applicable";
  const surfacePropertiesValid = input.hasSurfaces ? surfacePassed("SRF-SEC-001", "SRF-MAT-001") : "not-applicable";
  const surfaceConnectionsChecked = input.hasSurfaces ? surfacePassed("SRF-CON-001") : "not-applicable";
  const surfaceBoundaryConditionsChecked = input.hasSurfaces ? surfacePassed("SRF-BND-001") : "not-applicable";
  const surfaceModelReady = input.hasSurfaces ? surfaceGeometryValid === true && surfacePropertiesValid === true
    && surfaceConnectionsChecked === true && surfaceBoundaryConditionsChecked === true && surfacePassed("SRF-IFC-001") : "not-applicable";

  const ltr = input.loadTransferReadiness;
  const surfaceLoadsValid: "not-applicable" | boolean = !input.hasSurfaces ? "not-applicable"
    : ltr ? (input.upToDate && ltr.surfaceLoadsValid === true) : false;
  const loadTransferEvaluated: "not-applicable" | boolean = !input.hasSurfaces ? "not-applicable"
    : ltr ? (input.upToDate && ltr.loadTransferEvaluated === true) : false;
  const loadTransferConservationVerified: "not-applicable" | boolean = !input.hasSurfaces ? "not-applicable"
    : ltr ? (input.upToDate && ltr.loadTransferConservationVerified === true) : false;
  const loadTransferResolved: "not-applicable" | boolean = !input.hasSurfaces ? "not-applicable"
    : ltr ? (input.upToDate && ltr.loadTransferResolved === true) : false;
  const loadProjectionDescriptorsValid: "not-applicable" | boolean = !input.hasSurfaces ? "not-applicable"
    : !ltr ? false
    : ltr.loadProjectionDescriptorsValid === "not-applicable" ? "not-applicable"
    : (input.upToDate && ltr.loadProjectionDescriptorsValid === true);
  const loadTransferReady: "not-applicable" | boolean = !input.hasSurfaces ? "not-applicable"
    : Boolean(
        input.upToDate
        && ltr
        && ltr.loadTransferReady === true
        && surfaceModelReady === true,
      );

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
  if (surfaceModelReady === false) blockingReasons.push("surface-model-incomplete");
  if (input.hasSurfaces && loadTransferReady === false) {
    for (const reason of ltr?.blockingReasons ?? ["load-transfer-incomplete"]) {
      if (!blockingReasons.includes(reason)) blockingReasons.push(reason);
    }
  }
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
    surfaceGeometryValid,
    surfacePropertiesValid,
    surfaceConnectionsChecked,
    surfaceBoundaryConditionsChecked,
    surfaceLoadsValid,
    loadTransferEvaluated,
    loadTransferConservationVerified,
    loadTransferResolved,
    loadProjectionDescriptorsValid,
    loadTransferReady,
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
