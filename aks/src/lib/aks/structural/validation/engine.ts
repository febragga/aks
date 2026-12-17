import type { StructuralModel, StructuralProject } from "../model.ts";
import { buildValidationContext } from "./context.ts";
import { computeModelFingerprint } from "./fingerprint.ts";
import { evaluateValidationReadiness } from "./readiness.ts";
import { ValidationRuleRegistry } from "./registry.ts";
import { boundaryRules } from "./rules/boundary.ts";
import { connectivityRules } from "./rules/connectivity.ts";
import { geometryRules } from "./rules/geometry.ts";
import { ifcConsistencyRules } from "./rules/ifc-consistency.ts";
import { integrityRules } from "./rules/integrity.ts";
import { loadRules } from "./rules/loads.ts";
import { loadTransferRules } from "./rules/load-transfer.ts";
import { materialRules } from "./rules/material.ts";
import { sectionRules } from "./rules/section.ts";
import { surfaceRules } from "./rules/surfaces.ts";
import { resolveValidationTolerances } from "./tolerances.ts";
import type {
  ValidationCounts,
  ValidationExecutionState,
  ValidationFilter,
  ValidationIssue,
  ValidationOptions,
  ValidationReport,
  ValidationRule,
  ValidationRuleResult,
  ValidationSeverity,
} from "./types.ts";

const severityRank: Record<ValidationSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

export function sortValidationIssues(issues: readonly ValidationIssue[]): ValidationIssue[] {
  return [...issues].sort((a, b) => {
    const sev = severityRank[a.severity] - severityRank[b.severity];
    if (sev !== 0) return sev;
    const cat = a.category.localeCompare(b.category);
    if (cat !== 0) return cat;
    const rule = a.ruleId.localeCompare(b.ruleId);
    if (rule !== 0) return rule;
    const ent = a.entityIds.join(",").localeCompare(b.entityIds.join(","));
    if (ent !== 0) return ent;
    return a.id.localeCompare(b.id);
  });
}

export function filterValidationIssues(
  issues: readonly ValidationIssue[],
  filter: ValidationFilter,
  entityLabels?: ReadonlyMap<string, string>,
): ValidationIssue[] {
  const keyword = filter.search?.trim().toLowerCase();
  const sevSet = filter.severities?.length ? new Set(filter.severities) : undefined;
  const catSet = filter.categories?.length ? new Set(filter.categories) : undefined;

  return issues.filter((issue) => {
    if (sevSet && !sevSet.has(issue.severity)) return false;
    if (catSet && !catSet.has(issue.category)) return false;
    if (filter.ruleId && issue.ruleId !== filter.ruleId) return false;
    if (filter.entityKind && issue.entityKind !== filter.entityKind) return false;
    if (filter.entityId && !issue.entityIds.includes(filter.entityId)) return false;
    if (filter.origin && issue.origin !== filter.origin) return false;
    if (filter.fixableOnly && (!issue.fix || issue.fix.safety !== "safe-deterministic")) return false;
    if (keyword) {
      const hay = [
        issue.ruleId,
        issue.category,
        issue.entityKind,
        issue.messageKey,
        ...issue.entityIds,
        ...issue.entityIds.map((id) => entityLabels?.get(id) ?? ""),
        ...Object.values(issue.messageParams ?? {}).map(String),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });
}

export function createDefaultValidationRegistry(): ValidationRuleRegistry {
  return new ValidationRuleRegistry([
    ...integrityRules,
    ...geometryRules,
    ...sectionRules,
    ...materialRules,
    ...boundaryRules,
    ...loadRules,
    ...ifcConsistencyRules,
    ...connectivityRules,
    ...surfaceRules,
    ...loadTransferRules,
  ]);
}

export class ValidationEngine {
  readonly registry: ValidationRuleRegistry;
  private readonly cache = new Map<string, ValidationReport>();
  private readonly maxCacheEntries: number;

  constructor(registry = createDefaultValidationRegistry(), maxCacheEntries = 32) {
    this.registry = registry;
    this.maxCacheEntries = Math.max(1, maxCacheEntries);
  }

  clearCache() {
    this.cache.clear();
  }

  isReportUpToDate(project: StructuralProject, modelId: string, report: ValidationReport): boolean {
    const model = project.models.find((m) => m.id === modelId);
    if (!model) return false;
    return computeModelFingerprint(project, model) === report.modelFingerprint;
  }

  markReportOutdated(report: ValidationReport): ValidationReport {
    return {
      ...report,
      state: "outdated",
      readiness: {
        ...report.readiness,
        modelValid: false,
        surfaceModelReady: report.readiness.surfaceModelReady === "not-applicable" ? "not-applicable" : false,
        validationUpToDate: false,
        statusKey: "validation-incomplete",
        blockingReasons: report.readiness.blockingReasons.includes("validation-outdated")
          ? report.readiness.blockingReasons
          : ["validation-outdated", ...report.readiness.blockingReasons],
      },
    };
  }

  validate(project: StructuralProject, options: ValidationOptions = {}): ValidationReport {
    const started = performance.now();
    const targetModelId = options.scope?.modelId ?? options.modelId ?? project.models[0]?.id;
    const model: StructuralModel | undefined = project.models.find((m) => m.id === targetModelId) ?? project.models[0];
    if (!model) {
      throw new Error("StructuralProject contains no models to validate.");
    }

    const profile = options.profile ?? "standard-3d-frame";
    const tolerances = resolveValidationTolerances(project.toleranceM, options.tolerances);
    const context = buildValidationContext(project, model, { ...options, profile, tolerances });

    const isScoped = Boolean(
      options.scope?.entityIds?.length || options.scope?.categories?.length || options.scope?.ruleIds?.length,
    );
    const cacheKey = !isScoped
      ? JSON.stringify([
          context.modelFingerprint,
          profile,
          tolerances,
          options.physicalReferences?.length ?? 0,
          this.registry.list({ profile }).map((r) => r.id),
        ])
      : undefined;

    if (cacheKey) {
      const cached = this.cache.get(cacheKey);
      if (cached) return cached;
    }

    const allProfileRules = this.registry.list({ profile });
    const selectedRules = this.registry.list({
      profile,
      categories: options.scope?.categories,
      ruleIds: options.scope?.ruleIds,
    });
    const selectedSet = new Set(selectedRules.map((r) => r.id));

    const ruleResults: ValidationRuleResult[] = [];
    const collectedIssues: ValidationIssue[] = [];
    const ruleStatusById = new Map<string, ValidationRuleResult["status"]>();

    for (const rule of allProfileRules) {
      if (!selectedSet.has(rule.id)) {
        ruleStatusById.set(rule.id, "not-executed");
        ruleResults.push({
          ruleId: rule.id,
          category: rule.category,
          status: "not-executed",
          checkedCount: 0,
          issueCount: 0,
          errorCount: 0,
          warningCount: 0,
          infoCount: 0,
          reasonKey: "reason.excluded-by-scope",
        });
        continue;
      }

      // Check dependencies: if a dependency failed critically or was not executed, record appropriately
      const missingDep = rule.dependencies.find((depId) => {
        const st = ruleStatusById.get(depId);
        return st === "not-executed";
      });
      if (missingDep) {
        ruleStatusById.set(rule.id, "not-executed");
        ruleResults.push({
          ruleId: rule.id,
          category: rule.category,
          status: "not-executed",
          checkedCount: 0,
          issueCount: 0,
          errorCount: 0,
          warningCount: 0,
          infoCount: 0,
          reasonKey: `reason.dependency-not-executed:${missingDep}`,
        });
        continue;
      }

      if (!rule.isApplicable(context)) {
        ruleStatusById.set(rule.id, "not-applicable");
        ruleResults.push({
          ruleId: rule.id,
          category: rule.category,
          status: "not-applicable",
          checkedCount: 0,
          issueCount: 0,
          errorCount: 0,
          warningCount: 0,
          infoCount: 0,
          reasonKey: "reason.not-applicable",
        });
        continue;
      }

      try {
        const outcome = rule.evaluate(context);
        ruleStatusById.set(rule.id, outcome.status);
        const errCount = outcome.issues.filter((i) => i.severity === "error").length;
        const warnCount = outcome.issues.filter((i) => i.severity === "warning").length;
        const infoCount = outcome.issues.filter((i) => i.severity === "info").length;
        collectedIssues.push(...outcome.issues);
        ruleResults.push({
          ruleId: rule.id,
          category: rule.category,
          status: outcome.status,
          checkedCount: outcome.checkedCount,
          issueCount: outcome.issues.length,
          errorCount: errCount,
          warningCount: warnCount,
          infoCount: infoCount,
          reasonKey: outcome.reasonKey,
        });
      } catch {
        // An unexpected evaluation fault is reported explicitly as inconclusive — NEVER passed!
        ruleStatusById.set(rule.id, "inconclusive");
        ruleResults.push({
          ruleId: rule.id,
          category: rule.category,
          status: "inconclusive",
          checkedCount: 0,
          issueCount: 0,
          errorCount: 0,
          warningCount: 0,
          infoCount: 0,
          reasonKey: "reason.evaluation-error",
        });
      }
    }

    // Incremental merge: when validating an entity subset against a previous report on the same fingerprint/profile
    let finalIssues = sortValidationIssues(collectedIssues);
    if (
      options.previousReport &&
      options.scope?.entityIds?.length &&
      options.previousReport.modelId === model.id &&
      options.previousReport.profile === profile
    ) {
      const scopedSet = new Set(options.scope.entityIds);
      const preserved = options.previousReport.issues.filter(
        (issue) => !issue.entityIds.some((id) => scopedSet.has(id)),
      );
      const mergedMap = new Map<string, ValidationIssue>();
      for (const issue of preserved) mergedMap.set(issue.id, { ...issue, modelFingerprint: context.modelFingerprint });
      for (const issue of collectedIssues) mergedMap.set(issue.id, issue);
      finalIssues = sortValidationIssues([...mergedMap.values()]);
    }

    const counts: ValidationCounts = {
      errors: finalIssues.filter((i) => i.severity === "error").length,
      warnings: finalIssues.filter((i) => i.severity === "warning").length,
      infos: finalIssues.filter((i) => i.severity === "info").length,
      passedRules: ruleResults.filter((r) => r.status === "passed").length,
      failedRules: ruleResults.filter((r) => r.status === "failed").length,
      notApplicableRules: ruleResults.filter((r) => r.status === "not-applicable").length,
      notExecutedRules: ruleResults.filter((r) => r.status === "not-executed").length,
      inconclusiveRules: ruleResults.filter((r) => r.status === "inconclusive").length,
      totalRules: ruleResults.length,
      fixableIssues: finalIssues.filter((i) => i.fix && i.fix.safety === "safe-deterministic").length,
    };

    const hasEntities = model.nodes.length > 0 || model.members.length > 0 || model.surfaces.length > 0;
    const hasPlanarSurfaces = model.surfaces.some((s) => s.type === "planar");
    const loadTransferReadiness = hasPlanarSurfaces ? context.getLoadTransfer().readiness : undefined;
    const readiness = evaluateValidationReadiness({
      rules: allProfileRules,
      ruleResults,
      issues: finalIssues,
      upToDate: !isScoped || Boolean(options.previousReport),
      hasEntities,
      hasSurfaces: model.surfaces.length > 0,
      loadTransferReadiness,
    });

    let state: ValidationExecutionState;
    if (counts.inconclusiveRules > 0 || counts.notExecutedRules > 0) {
      state = "inconclusive";
    } else if (counts.errors > 0) {
      state = "invalid";
    } else if (counts.warnings > 0) {
      state = "valid-with-warnings";
    } else {
      state = "up-to-date";
    }

    const report: ValidationReport = {
      engineVersion: "0.4.3",
      projectId: project.id,
      modelId: model.id,
      revisionId: project.revisionId,
      modelFingerprint: context.modelFingerprint,
      profile,
      tolerances,
      state,
      counts,
      ruleResults,
      issues: finalIssues,
      readiness,
      durationMs: Math.max(0, performance.now() - started),
      incremental: Boolean(isScoped),
    };

    if (cacheKey) {
      if (this.cache.size >= this.maxCacheEntries) {
        const firstKey = this.cache.keys().next().value;
        if (firstKey !== undefined) this.cache.delete(firstKey);
      }
      this.cache.set(cacheKey, report);
    }

    return report;
  }

  getRuleMetadata(): readonly Pick<
    ValidationRule,
    "id" | "category" | "titleKey" | "descriptionKey" | "scope" | "applicableEntities" | "applicableDimensions" | "defaultSeverity" | "mandatory" | "dependencies"
  >[] {
    return this.registry.list().map((r) => ({
      id: r.id,
      category: r.category,
      titleKey: r.titleKey,
      descriptionKey: r.descriptionKey,
      scope: r.scope,
      applicableEntities: r.applicableEntities,
      applicableDimensions: r.applicableDimensions,
      defaultSeverity: r.defaultSeverity,
      mandatory: r.mandatory,
      dependencies: r.dependencies,
    }));
  }
}

export const defaultValidationEngine = new ValidationEngine();

export function validateStructuralProject(
  project: StructuralProject,
  options?: ValidationOptions,
): ValidationReport {
  return defaultValidationEngine.validate(project, options);
}
