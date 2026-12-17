import type { LoadTransferDiagnosticCode } from "../../load-transfer/contracts.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

const ruleMappings: readonly {
  readonly id: string;
  readonly codes: readonly LoadTransferDiagnosticCode[];
  readonly properties: readonly string[];
  readonly defaultSeverity: "error" | "warning";
}[] = [
  {
    id: "LTR-001",
    codes: [
      "ltr-invalid-surface",
      "ltr-unconfirmed-surface",
      "ltr-invalid-load-case",
      "ltr-invalid-load-frame",
      "ltr-invalid-load-magnitude",
      "ltr-invalid-region",
      "ltr-region-outside-surface",
      "ltr-region-fully-clipped-by-opening",
      "ltr-unsupported-variation",
      "ltr-inclined-area-basis-missing",
      "ltr-vertical-projected-area-zero",
      "ltr-invalid-line-path",
      "ltr-line-outside-surface",
      "ltr-point-outside-surface",
      "ltr-point-inside-opening",
      "ltr-unsupported-ifc-surface-load",
    ],
    properties: ["action"],
    defaultSeverity: "error",
  },
  {
    id: "LTR-002",
    codes: [
      "ltr-self-weight-missing-section",
      "ltr-self-weight-invalid-thickness",
      "ltr-self-weight-missing-material",
      "ltr-self-weight-invalid-density",
      "ltr-self-weight-invalid-gravity",
      "ltr-self-weight-invalid-layer",
    ],
    properties: ["sectionId", "action"],
    defaultSeverity: "error",
  },
  {
    id: "LTR-003",
    codes: [
      "ltr-no-supporting-members",
      "ltr-unsupported-cantilever",
      "ltr-unsupported-one-way-geometry",
      "ltr-unsupported-two-way-geometry",
    ],
    properties: ["transfer", "connections"],
    defaultSeverity: "error",
  },
  {
    id: "LTR-004",
    codes: ["ltr-conservation-force-failed", "ltr-conservation-moment-failed"],
    properties: ["transfer"],
    defaultSeverity: "error",
  },
  {
    id: "LTR-005",
    codes: ["ltr-conservation-area-failed", "ltr-tributary-overlap-detected"],
    properties: ["transfer"],
    defaultSeverity: "error",
  },
  {
    id: "LTR-006",
    codes: [
      "ltr-point-transfer-unresolved",
      "ltr-line-transfer-unresolved",
      "ltr-partial-transfer",
    ],
    properties: ["transfer"],
    defaultSeverity: "warning",
  },
  {
    id: "LTR-007",
    codes: [
      "ltr-self-weight-duplicate",
      "ltr-duplicate-load-source",
      "ltr-fem-member-exclusivity-conflict",
    ],
    properties: ["loads", "transfer"],
    defaultSeverity: "error",
  },
  {
    id: "LTR-008",
    codes: [],
    properties: ["transfer"],
    defaultSeverity: "error",
  },
];

export const loadTransferRules: readonly ValidationRule[] = ruleMappings.map((spec) => ({
  id: spec.id,
  category: "load",
  titleKey: `rule.${spec.id}.title`,
  descriptionKey: `rule.${spec.id}.desc`,
  scope: "model",
  applicableEntities: ["load", "surface"],
  applicableDimensions: ["2d", "global"],
  defaultSeverity: spec.defaultSeverity,
  mandatory: false,
  dependencies: ["REF-005"],
  profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
  isApplicable: (ctx) => ctx.model.surfaces.some((s) => s.type === "planar"),
  evaluate: (ctx) => {
    const report = ctx.getLoadTransfer();
    const activeResults = report.results.filter((r) => r.active);
    if (!activeResults.length) {
      return { status: "passed", issues: [], checkedCount: 0 };
    }

    const issues: ValidationIssue[] = [];
    if (spec.id === "LTR-008") {
      for (const res of activeResults) {
        if (!ctx.isInScope([res.loadId, res.surfaceId])) continue;
        if (!res.femDescriptor || !res.femDescriptor.readiness.descriptorValid) {
          const load = ctx.loadsById.get(res.loadId);
          issues.push(
            createIssue(ctx, {
              ruleId: "LTR-008",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "2d",
              entityIds: [res.loadId, res.surfaceId],
              properties: [...spec.properties],
              evidence: {
                foundValue: "invalid-or-missing-fem-descriptor",
                expectedValue: "valid mesh-independent FEM load descriptor",
              },
              messageKey: "issue.LTR-008.invalidDescriptor",
              messageParams: { label: res.loadLabel, surface: res.surfaceLabel },
              suggestionKey: "suggest.LTR-008",
              origin: load ? provenanceToOrigin(load.provenance) : "unknown",
              discriminator: `${res.loadId}:${res.surfaceId}`,
            }),
          );
        }
      }
      return outcomeFromIssues(issues, activeResults.length);
    }

    const codeSet = new Set(spec.codes);
    for (const diag of report.diagnostics) {
      if (!codeSet.has(diag.code)) continue;
      const entityIds = [diag.loadId, diag.surfaceId, diag.memberId].filter((v): v is string => Boolean(v));
      if (!entityIds.length || !ctx.isInScope(entityIds)) continue;
      const load = diag.loadId ? ctx.loadsById.get(diag.loadId) : undefined;
      issues.push(
        createIssue(ctx, {
          ruleId: spec.id,
          category: "load",
          severity: diag.severity,
          entityKind: diag.loadId ? "load" : "surface",
          entityDimension: "2d",
          entityIds,
          properties: [...spec.properties],
          evidence: {
            foundValue: diag.code,
            expectedValue: "mechanically valid & conserved load transfer",
            metrics: diag.metrics,
          },
          messageKey: `issue.${spec.id}.${diag.code}`,
          messageParams: {
            label: load?.label ?? diag.loadId ?? diag.surfaceId ?? "",
            detail: diag.message,
          },
          suggestionKey: `suggest.${spec.id}`,
          origin: load ? provenanceToOrigin(load.provenance) : "unknown",
          discriminator: `${diag.code}:${entityIds.join(":")}`,
        }),
      );
    }

    return outcomeFromIssues(issues, activeResults.length);
  },
}));
