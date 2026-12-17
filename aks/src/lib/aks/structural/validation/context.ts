import { evaluateMaterial } from "../materials/engine.ts";
import { evaluateSection } from "../sections/engine.ts";
import { createLoadQuery } from "../loads/query.ts";
import { structuralQuery } from "../query.ts";
import { analyzeStructuralConnectivity, type ConnectivityReport } from "../connectivity/index.ts";
import { evaluateModelLoadTransfer, type LoadTransferReport } from "../load-transfer/index.ts";
import type { Entity, StructuralModel, StructuralProject } from "../model.ts";
import { computeModelFingerprint, deterministicIssueId } from "./fingerprint.ts";
import { resolveValidationTolerances } from "./tolerances.ts";
import type {
  EntityDimension,
  StructuralEntityKind,
  ValidationCategory,
  ValidationContext,
  ValidationEvidence,
  ValidationFix,
  ValidationFixSafety,
  ValidationIssue,
  ValidationOptions,
  ValidationOrigin,
  ValidationSeverity,
} from "./types.ts";

function indexById<T extends Entity>(items: readonly T[] | undefined): Map<string, T> {
  const map = new Map<string, T>();
  if (!items) return map;
  for (const item of items) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return map;
}

export function buildValidationContext(
  project: StructuralProject,
  model: StructuralModel,
  options: ValidationOptions = {},
): ValidationContext {
  const profile = options.profile ?? "standard-3d-frame";
  const tolerances = resolveValidationTolerances(project.toleranceM, options.tolerances);
  const modelFingerprint = computeModelFingerprint(project, model);
  const scopeEntityIds = options.scope?.entityIds?.length ? new Set(options.scope.entityIds) : undefined;
  const query = structuralQuery(model, tolerances.geometricAbsoluteM);
  const loadQuery = createLoadQuery(model, project.sources, tolerances.geometricAbsoluteM);

  const sectionEvaluations = new Map(model.sections.map((s) => [s.id, evaluateSection(s)]));
  const materialEvaluations = new Map(model.materials.map((m) => [m.id, evaluateMaterial(m)]));
  const sourceIds = new Set(project.sources.map((s) => s.id));
  const hasIfcSources = project.sources.some((s) => s.format === "ifc") || model.physicalAssociations.length > 0;

  let cachedConnectivity: ConnectivityReport | undefined;
  const getConnectivity = (): ConnectivityReport => {
    if (!cachedConnectivity) {
      cachedConnectivity = analyzeStructuralConnectivity(project, {
        modelId: model.id,
        tolerances,
      });
    }
    return cachedConnectivity;
  };

  let cachedLoadTransfer: LoadTransferReport | undefined;
  const getLoadTransfer = (): LoadTransferReport => {
    if (!cachedLoadTransfer) {
      cachedLoadTransfer = evaluateModelLoadTransfer(project, {
        modelId: model.id,
      });
    }
    return cachedLoadTransfer;
  };

  return {
    project,
    model,
    modelFingerprint,
    profile,
    tolerances,
    scopeEntityIds,
    physicalReferences: options.physicalReferences,
    query,
    loadQuery,
    nodesById: indexById(model.nodes),
    membersById: indexById(model.members),
    surfacesById: indexById(model.surfaces),
    sectionsById: indexById(model.sections),
    materialsById: indexById(model.materials),
    supportsById: indexById(model.supports),
    releasesById: indexById(model.releases),
    connectionsById: indexById(model.connections),
    rigidLinksById: indexById(model.rigidLinks),
    loadCasesById: indexById(model.loadCases),
    loadsById: indexById(model.loads),
    combinationsById: indexById(model.combinations),
    groupsById: indexById(model.groups),
    sectionEvaluations,
    materialEvaluations,
    sourceIds,
    hasIfcSources,
    supports2DEntities: true,
    getConnectivity,
    getLoadTransfer,
    isInScope: (entityIds) => {
      if (!scopeEntityIds) return true;
      return entityIds.some((id) => scopeEntityIds.has(id));
    },
  };
}

export function createIssue(
  context: ValidationContext,
  input: {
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
    readonly origin: ValidationOrigin;
    readonly discriminator?: string;
    readonly fixSafety?: ValidationFixSafety;
    readonly fix?: ValidationFix;
  },
): ValidationIssue {
  const sortedEntityIds = [...new Set(input.entityIds)].sort((a, b) => a.localeCompare(b));
  const id = deterministicIssueId(input.ruleId, sortedEntityIds, input.discriminator ?? input.properties.join(","));
  return {
    id,
    ruleId: input.ruleId,
    category: input.category,
    severity: input.severity,
    entityKind: input.entityKind,
    entityDimension: input.entityDimension,
    entityIds: sortedEntityIds,
    properties: [...input.properties],
    evidence: input.evidence,
    messageKey: input.messageKey,
    messageParams: input.messageParams,
    suggestionKey: input.suggestionKey,
    fixSafety: input.fix ? input.fix.safety : (input.fixSafety ?? "none"),
    fix: input.fix,
    modelFingerprint: context.modelFingerprint,
    origin: input.origin,
  };
}

export function outcomeFromIssues(
  issues: readonly ValidationIssue[],
  checkedCount: number,
  options?: { readonly inconclusive?: boolean; readonly reasonKey?: string },
) {
  if (options?.inconclusive) {
    return { status: "inconclusive" as const, issues, checkedCount, reasonKey: options.reasonKey };
  }
  const hasFail = issues.some((issue) => issue.severity === "error");
  return {
    status: hasFail ? ("failed" as const) : ("passed" as const),
    issues,
    checkedCount,
    reasonKey: options?.reasonKey,
  };
}
