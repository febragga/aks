import type { StructuralCommand } from "../commands.ts";
import type { ReferenceGeometry } from "../discrepancies.ts";
import type { LoadCombination, LoadCase, MemberRelease, StructuralConnection, StructuralGroup, StructuralLoad, StructuralMaterial, StructuralMember, StructuralModel, StructuralNode, StructuralProject, StructuralRigidLink, StructuralSection, StructuralSupport, StructuralSurface } from "../model.ts";
import type { ConnectivityReport } from "../connectivity/types.ts";
import type { LoadTransferReport } from "../load-transfer/contracts.ts";
import type { MaterialEvaluation } from "../materials/engine.ts";
import type { SectionEvaluation } from "../sections/engine.ts";
import type { StructuralQuery } from "../query.ts";
import type { createLoadQuery } from "../loads/query.ts";
import type { ValidationTolerance } from "./tolerances.ts";

export type ValidationSeverity = "error" | "warning" | "info";

export type ValidationCategory =
  | "geometry"
  | "section"
  | "material"
  | "boundary"
  | "load"
  | "integrity"
  | "ifc-consistency"
  | "connectivity"
  | "kinematics"
  | "constraints"
  | "mechanism-screening";

export type ValidationRuleStatus =
  | "passed"
  | "failed"
  | "not-applicable"
  | "not-executed"
  | "inconclusive";

export type ValidationExecutionState =
  | "not-validated"
  | "validating"
  | "up-to-date"
  | "outdated"
  | "valid-with-warnings"
  | "invalid"
  | "inconclusive";

/**
 * 2D-ready structural entity taxonomy prepared for V0.4.2 Analytical Surface Core,
 * V0.4.3 Load Transfer Engine, and V0.4.4 Discretization & Mesh Engine.
 */
export type StructuralEntityKind =
  | "node"
  | "member"
  | "surface"
  | "opening"
  | "section"
  | "material"
  | "support"
  | "release"
  | "connection"
  | "rigid-link"
  | "load"
  | "load-case"
  | "combination"
  | "group"
  | "model"
  | "project";

export type EntityDimension = "0d" | "1d" | "2d" | "global";

export type FutureLoadTargetKind = "node" | "member" | "surface" | "region" | "mesh-element" | "model";

export type ValidationProfileId =
  | "standard-3d-frame"
  | "axial-truss"
  | "geometry-only"
  | "full-audit";

export type ValidationRuleScope = "project" | "model" | "entity" | "pair";

export type ValidationOrigin =
  | "ifc"
  | "user"
  | "parametric"
  | "catalog"
  | "cad"
  | "derived"
  | "assumed"
  | "unknown";

export type ValidationFixSafety = "safe-deterministic" | "engineering-decision" | "none";

export interface ValidationFixPreview {
  readonly summaryKey: string;
  readonly affectedEntityIds: readonly string[];
  readonly changes: readonly string[];
}

export interface ValidationFix {
  readonly id: string;
  readonly issueId: string;
  readonly ruleId: string;
  readonly safety: ValidationFixSafety;
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly modelFingerprint: string;
  readonly modelId: string;
  readonly commands: readonly StructuralCommand[];
  readonly preview: ValidationFixPreview;
  readonly preconditions: readonly string[];
}

export interface ValidationEvidence {
  readonly foundValue?: string | number;
  readonly expectedValue?: string | number;
  readonly unit?: string;
  readonly tolerance?: number;
  readonly metrics?: Readonly<Record<string, number | string | boolean>>;
  readonly details?: readonly (string | number)[];
}

export interface ValidationIssue {
  readonly id: string;
  readonly ruleId: string;
  readonly category: ValidationCategory;
  readonly severity: ValidationSeverity;
  readonly entityKind: StructuralEntityKind;
  readonly entityDimension: EntityDimension;
  readonly entityIds: readonly string[];
  readonly properties: readonly string[];
  readonly evidence: ValidationEvidence;
  readonly messageKey: string;
  readonly messageParams?: Readonly<Record<string, string | number>>;
  readonly suggestionKey: string;
  readonly fixSafety: ValidationFixSafety;
  readonly fix?: ValidationFix;
  readonly modelFingerprint: string;
  readonly origin: ValidationOrigin;
}

export interface ValidationRuleOutcome {
  readonly status: ValidationRuleStatus;
  readonly issues: readonly ValidationIssue[];
  readonly checkedCount: number;
  readonly reasonKey?: string;
}

export interface ValidationRuleResult {
  readonly ruleId: string;
  readonly category: ValidationCategory;
  readonly status: ValidationRuleStatus;
  readonly checkedCount: number;
  readonly issueCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly infoCount: number;
  readonly reasonKey?: string;
}

export interface ValidationScope {
  readonly modelId?: string;
  readonly entityIds?: readonly string[];
  readonly categories?: readonly ValidationCategory[];
  readonly ruleIds?: readonly string[];
}

export interface ValidationOptions {
  readonly modelId?: string;
  readonly profile?: ValidationProfileId;
  readonly scope?: ValidationScope;
  readonly tolerances?: Partial<ValidationTolerance>;
  readonly physicalReferences?: readonly ReferenceGeometry[];
  readonly previousReport?: ValidationReport;
}

export interface ValidationContext {
  readonly project: StructuralProject;
  readonly model: StructuralModel;
  readonly modelFingerprint: string;
  readonly profile: ValidationProfileId;
  readonly tolerances: ValidationTolerance;
  readonly scopeEntityIds?: ReadonlySet<string>;
  readonly physicalReferences?: readonly ReferenceGeometry[];
  readonly query: StructuralQuery;
  readonly loadQuery: ReturnType<typeof createLoadQuery>;
  readonly nodesById: ReadonlyMap<string, StructuralNode>;
  readonly membersById: ReadonlyMap<string, StructuralMember>;
  readonly surfacesById: ReadonlyMap<string, StructuralSurface>;
  readonly sectionsById: ReadonlyMap<string, StructuralSection>;
  readonly materialsById: ReadonlyMap<string, StructuralMaterial>;
  readonly supportsById: ReadonlyMap<string, StructuralSupport>;
  readonly releasesById: ReadonlyMap<string, MemberRelease>;
  readonly connectionsById: ReadonlyMap<string, StructuralConnection>;
  readonly rigidLinksById: ReadonlyMap<string, StructuralRigidLink>;
  readonly loadCasesById: ReadonlyMap<string, LoadCase>;
  readonly loadsById: ReadonlyMap<string, StructuralLoad>;
  readonly combinationsById: ReadonlyMap<string, LoadCombination>;
  readonly groupsById: ReadonlyMap<string, StructuralGroup>;
  readonly sectionEvaluations: ReadonlyMap<string, SectionEvaluation>;
  readonly materialEvaluations: ReadonlyMap<string, MaterialEvaluation>;
  readonly sourceIds: ReadonlySet<string>;
  readonly hasIfcSources: boolean;
  readonly supports2DEntities: boolean;
  readonly getConnectivity: () => ConnectivityReport;
  readonly getLoadTransfer: () => LoadTransferReport;
  readonly isInScope: (entityIds: readonly string[]) => boolean;
}

export interface ValidationRule {
  readonly id: string;
  readonly category: ValidationCategory;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly scope: ValidationRuleScope;
  readonly applicableEntities: readonly StructuralEntityKind[];
  readonly applicableDimensions: readonly EntityDimension[];
  readonly defaultSeverity: ValidationSeverity;
  readonly mandatory: boolean;
  readonly dependencies: readonly string[];
  readonly profiles?: readonly ValidationProfileId[];
  readonly isApplicable: (context: ValidationContext) => boolean;
  readonly evaluate: (context: ValidationContext) => ValidationRuleOutcome;
}

export type ValidationReadinessStatusKey =
  | "model-valid-within-checks"
  | "model-valid-with-warnings"
  | "validation-failed"
  | "validation-incomplete"
  | "analysis-preparation-pending";

export interface ValidationReadiness {
  readonly modelValid: boolean;
  readonly topologyValid: boolean;
  readonly connectivityChecked: boolean;
  readonly constraintsChecked: boolean;
  readonly supportConnectivityChecked: boolean;
  readonly mechanismScreeningCompleted: boolean;
  readonly unresolvedMechanismWarnings: number;
  readonly surfaceGeometryValid: "not-applicable" | boolean;
  readonly surfacePropertiesValid: "not-applicable" | boolean;
  readonly surfaceConnectionsChecked: "not-applicable" | boolean;
  readonly surfaceBoundaryConditionsChecked: "not-applicable" | boolean;
  readonly surfaceModelReady: "not-applicable" | boolean;
  readonly surfaceLoadsValid: "not-applicable" | boolean;
  readonly loadTransferEvaluated: "not-applicable" | boolean;
  readonly loadTransferConservationVerified: "not-applicable" | boolean;
  readonly loadTransferResolved: "not-applicable" | boolean;
  readonly loadProjectionDescriptorsValid: "not-applicable" | boolean;
  readonly loadTransferReady: "not-applicable" | boolean;
  readonly meshReady: false;
  readonly numericalStabilityVerified: false;
  readonly referentialIntegrity: boolean;
  readonly geometryValid: boolean;
  readonly propertiesConsistent: boolean;
  readonly loadsValid: boolean;
  readonly boundaryConditionsValid: boolean;
  readonly validationUpToDate: boolean;
  readonly requiredCapabilitiesAvailable: boolean;
  readonly analysisReady: false;
  readonly solverReady: false;
  readonly statusKey: ValidationReadinessStatusKey;
  readonly blockingReasons: readonly string[];
}

export interface ValidationCounts {
  readonly errors: number;
  readonly warnings: number;
  readonly infos: number;
  readonly passedRules: number;
  readonly failedRules: number;
  readonly notApplicableRules: number;
  readonly notExecutedRules: number;
  readonly inconclusiveRules: number;
  readonly totalRules: number;
  readonly fixableIssues: number;
}

export interface ValidationReport {
  readonly engineVersion: "0.4.3";
  readonly projectId: string;
  readonly modelId: string;
  readonly revisionId: string;
  readonly modelFingerprint: string;
  readonly profile: ValidationProfileId;
  readonly tolerances: ValidationTolerance;
  readonly state: ValidationExecutionState;
  readonly counts: ValidationCounts;
  readonly ruleResults: readonly ValidationRuleResult[];
  readonly issues: readonly ValidationIssue[];
  readonly readiness: ValidationReadiness;
  readonly durationMs: number;
  readonly incremental: boolean;
}

export interface ValidationFilter {
  readonly severities?: readonly ValidationSeverity[];
  readonly categories?: readonly ValidationCategory[];
  readonly ruleId?: string;
  readonly entityKind?: StructuralEntityKind;
  readonly entityId?: string;
  readonly origin?: ValidationOrigin;
  readonly fixableOnly?: boolean;
  readonly search?: string;
}
