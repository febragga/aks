export {
  DEFAULT_VALIDATION_TOLERANCES,
  resolveValidationTolerances,
  type ValidationTolerance,
} from "./tolerances.ts";

export {
  computeKinematicFingerprint,
  computeMechanicalFingerprint,
  computeModelFingerprint,
  computeTopologicalFingerprint,
  deterministicFixId,
  deterministicIssueId,
  provenanceToOrigin,
  stableHash,
} from "./fingerprint.ts";

export { buildValidationContext, createIssue, outcomeFromIssues } from "./context.ts";
export { ValidationRuleRegistry } from "./registry.ts";
export { evaluateValidationReadiness } from "./readiness.ts";
export { applyValidationFix, type ValidationFixError, type ValidationFixResult } from "./fixes.ts";
export {
  ValidationEngine,
  createDefaultValidationRegistry,
  defaultValidationEngine,
  filterValidationIssues,
  sortValidationIssues,
  validateStructuralProject,
} from "./engine.ts";

export { integrityRules } from "./rules/integrity.ts";
export { geometryRules } from "./rules/geometry.ts";
export { sectionRules } from "./rules/section.ts";
export { materialRules } from "./rules/material.ts";
export { boundaryRules } from "./rules/boundary.ts";
export { loadRules } from "./rules/loads.ts";
export { ifcConsistencyRules } from "./rules/ifc-consistency.ts";
export { connectivityRules } from "./rules/connectivity.ts";

export type {
  EntityDimension,
  FutureLoadTargetKind,
  StructuralEntityKind,
  ValidationCategory,
  ValidationContext,
  ValidationCounts,
  ValidationEvidence,
  ValidationExecutionState,
  ValidationFilter,
  ValidationFix,
  ValidationFixPreview,
  ValidationFixSafety,
  ValidationIssue,
  ValidationOptions,
  ValidationOrigin,
  ValidationProfileId,
  ValidationReadiness,
  ValidationReadinessStatusKey,
  ValidationReport,
  ValidationRule,
  ValidationRuleOutcome,
  ValidationRuleResult,
  ValidationRuleScope,
  ValidationRuleStatus,
  ValidationScope,
  ValidationSeverity,
} from "./types.ts";
