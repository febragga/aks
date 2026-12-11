import { validLoadFrame } from "../../loads/coordinates.ts";
import type { StructuralLoad } from "../../model.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { deterministicFixId, deterministicIssueId, provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

function isUserEditable(origin: string): boolean {
  return origin !== "ifc-declared" && origin !== "ifc-derived";
}

function loadSignature(load: StructuralLoad): string {
  return JSON.stringify({
    caseId: load.caseId ?? null,
    target: load.target,
    frame: load.frame,
    action: load.action,
  });
}

export const loadRules: readonly ValidationRule[] = [
  {
    id: "LOD-001",
    category: "load",
    titleKey: "rule.LOD-001.title",
    descriptionKey: "rule.LOD-001.desc",
    scope: "entity",
    applicableEntities: ["load"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-005"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loads.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (!ctx.isInScope([load.id, load.target.id])) continue;
        checked += 1;
        const evals = ctx.loadQuery.forLoad(load);
        const codes = new Set(evals.flatMap((e) => e.diagnostics.map((d) => d.code)));

        if (codes.has("load-value")) {
          const missingUnits = Boolean(load.declared && Object.values(load.declared).some((v) => v.siValue === undefined));
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-001",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: load.target.kind === "node" ? "0d" : load.target.kind === "member" ? "1d" : load.target.kind === "surface" ? "2d" : "global",
              entityIds: [load.id],
              properties: missingUnits ? ["declared"] : ["action"],
              evidence: {
                foundValue: missingUnits ? "missing-si-unit-conversion" : "invalid-or-empty-magnitude",
                expectedValue: "finite SI load values",
              },
              messageKey: missingUnits ? "issue.LOD-001.units" : "issue.LOD-001.value",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-001",
              origin: provenanceToOrigin(load.provenance),
              discriminator: missingUnits ? "units" : "value",
            }),
          );
        }

        if (codes.has("load-frame") || (typeof load.frame === "object" && !validLoadFrame(load.frame))) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-001",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: load.target.kind === "node" ? "0d" : load.target.kind === "member" ? "1d" : "global",
              entityIds: [load.id],
              properties: ["frame"],
              evidence: { foundValue: typeof load.frame === "string" ? load.frame : "custom-frame", expectedValue: "valid global, local, or orthonormal frame" },
              messageKey: "issue.LOD-001.frame",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-001",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "frame",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "LOD-002",
    category: "load",
    titleKey: "rule.LOD-002.title",
    descriptionKey: "rule.LOD-002.desc",
    scope: "entity",
    applicableEntities: ["load"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-005", "GEO-003"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loads.some((l) => l.target.kind === "member"),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (load.target.kind !== "member") continue;
        if (!ctx.isInScope([load.id, load.target.id])) continue;
        checked += 1;
        const evals = ctx.loadQuery.forLoad(load);
        const codes = new Set(evals.flatMap((e) => e.diagnostics.map((d) => d.code)));

        if (codes.has("load-position")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-002",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id],
              properties: ["action.startPosition", "action.endPosition", "action.position"],
              evidence: { foundValue: "out-of-range-or-inverted-interval", expectedValue: "0 <= start < end <= span" },
              messageKey: "issue.LOD-002.position",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-002",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "position",
            }),
          );
        }
        if (codes.has("load-span")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-002",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id],
              properties: ["action.spanBasis"],
              evidence: { foundValue: "unresolved-span", expectedValue: "valid clear-span or centerline span" },
              messageKey: "issue.LOD-002.span",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-002",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "span",
            }),
          );
        }
        if (codes.has("load-projection")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-002",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id],
              properties: ["action.lengthMetric"],
              evidence: { foundValue: "invalid-projection", expectedValue: "finite non-zero projection axis on force load" },
              messageKey: "issue.LOD-002.projection",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-002",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "projection",
            }),
          );
        }
        if (codes.has("load-zero-projection")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-002",
              category: "load",
              severity: "warning",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id],
              properties: ["action.lengthMetric"],
              evidence: { foundValue: 0, expectedValue: "> 0 projected span factor" },
              messageKey: "issue.LOD-002.zeroProjection",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-002",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "zero-projection",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "LOD-003",
    category: "load",
    titleKey: "rule.LOD-003.title",
    descriptionKey: "rule.LOD-003.desc",
    scope: "entity",
    applicableEntities: ["load"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-005"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loads.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (!ctx.isInScope([load.id, load.target.id])) continue;
        checked += 1;
        const evals = ctx.loadQuery.forLoad(load);
        if (evals.some((e) => e.diagnostics.some((d) => d.code === "load-unsupported"))) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-003",
              category: "load",
              severity: "warning",
              entityKind: "load",
              entityDimension: load.target.kind === "surface" ? "2d" : "1d",
              entityIds: [load.id],
              properties: ["action.type", "target"],
              evidence: {
                foundValue: `${load.action.type} -> ${load.target.kind}`,
                expectedValue: "supported V0.4.0 nodal/member/self-weight/thermal load (surface loads planned for V0.4.3)",
              },
              messageKey: "issue.LOD-003",
              messageParams: { label: load.label, type: load.action.type },
              suggestionKey: "suggest.LOD-003",
              origin: provenanceToOrigin(load.provenance),
              discriminator: load.action.type,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "LOD-004",
    category: "load",
    titleKey: "rule.LOD-004.title",
    descriptionKey: "rule.LOD-004.desc",
    scope: "model",
    applicableEntities: ["load", "member"],
    applicableDimensions: ["1d", "global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-005", "SEC-002", "MAT-004"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loads.some((l) => l.action.type === "self-weight"),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (load.action.type !== "self-weight") continue;
        if (!ctx.isInScope([load.id])) continue;
        checked += 1;
        const evals = ctx.loadQuery.forLoad(load);
        const missingDensityMembers = evals.filter((e) => e.diagnostics.some((d) => d.code === "load-density")).map((e) => e.memberId).filter(Boolean) as string[];
        const missingAreaMembers = evals.filter((e) => e.diagnostics.some((d) => d.code === "load-area")).map((e) => e.memberId).filter(Boolean) as string[];

        if (missingDensityMembers.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-004",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id, ...missingDensityMembers.slice(0, 6)],
              properties: ["action", "densityKgM3"],
              evidence: { foundValue: missingDensityMembers.length, expectedValue: "valid material density ρ >= 0", details: missingDensityMembers.slice(0, 10) },
              messageKey: "issue.LOD-004.density",
              messageParams: { label: load.label, count: missingDensityMembers.length },
              suggestionKey: "suggest.LOD-004",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "missing-density",
            }),
          );
        }
        if (missingAreaMembers.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-004",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id, ...missingAreaMembers.slice(0, 6)],
              properties: ["action", "areaM2"],
              evidence: { foundValue: missingAreaMembers.length, expectedValue: "valid section area A > 0", details: missingAreaMembers.slice(0, 10) },
              messageKey: "issue.LOD-004.area",
              messageParams: { label: load.label, count: missingAreaMembers.length },
              suggestionKey: "suggest.LOD-004",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "missing-area",
            }),
          );
        }
      }

      // Check overlapping self-weight within each load case and combination
      for (const loadCase of ctx.model.loadCases) {
        const summary = ctx.loadQuery.forCase(loadCase.id);
        const overlaps = summary.diagnostics.filter((d) => d.code === "load-overlapping-weight");
        if (overlaps.length > 0 && ctx.isInScope([loadCase.id, ...overlaps.map((o) => o.loadId)])) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-004",
              category: "load",
              severity: "warning",
              entityKind: "load-case",
              entityDimension: "global",
              entityIds: [loadCase.id],
              properties: ["loads"],
              evidence: { foundValue: overlaps.length, expectedValue: "at most one active self-weight per member per case" },
              messageKey: "issue.LOD-004.overlapCase",
              messageParams: { label: loadCase.label, count: overlaps.length },
              suggestionKey: "suggest.LOD-004.overlap",
              origin: provenanceToOrigin(loadCase.provenance),
              discriminator: `overlap-case:${loadCase.id}`,
            }),
          );
        }
      }

      for (const combo of ctx.model.combinations) {
        const summary = ctx.loadQuery.forCombination(combo);
        const overlaps = summary.diagnostics.filter((d) => d.code === "load-overlapping-weight");
        if (overlaps.length > 0 && ctx.isInScope([combo.id])) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-004",
              category: "load",
              severity: "warning",
              entityKind: "combination",
              entityDimension: "global",
              entityIds: [combo.id],
              properties: ["factors"],
              evidence: { foundValue: overlaps.length, expectedValue: "non-overlapping self-weight across combined cases" },
              messageKey: "issue.LOD-004.overlapCombo",
              messageParams: { label: combo.label, count: overlaps.length },
              suggestionKey: "suggest.LOD-004.overlap",
              origin: provenanceToOrigin(combo.provenance),
              discriminator: `overlap-combo:${combo.id}`,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "LOD-005",
    category: "load",
    titleKey: "rule.LOD-005.title",
    descriptionKey: "rule.LOD-005.desc",
    scope: "entity",
    applicableEntities: ["load"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-005", "MAT-001", "SEC-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loads.some((l) => l.action.type === "temperature"),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (load.action.type !== "temperature") continue;
        if (!ctx.isInScope([load.id, load.target.id])) continue;
        checked += 1;
        const evals = ctx.loadQuery.forLoad(load);
        const codes = new Set(evals.flatMap((e) => e.diagnostics.map((d) => d.code)));

        if (codes.has("load-thermal-material")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-005",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id],
              properties: ["thermalExpansionPerK"],
              evidence: { foundValue: "missing-or-anisotropic-alpha", expectedValue: "finite isotropic α (1/K)" },
              messageKey: "issue.LOD-005.material",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-005",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "thermal-material",
            }),
          );
        }
        if (codes.has("load-thermal-section")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-005",
              category: "load",
              severity: "error",
              entityKind: "load",
              entityDimension: "1d",
              entityIds: [load.id],
              properties: ["sectionId"],
              evidence: { foundValue: "missing-section-geometry", expectedValue: "valid cross-section depth for face-delta thermal gradient" },
              messageKey: "issue.LOD-005.section",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-005",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "thermal-section",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "LOD-006",
    category: "load",
    titleKey: "rule.LOD-006.title",
    descriptionKey: "rule.LOD-006.desc",
    scope: "pair",
    applicableEntities: ["load"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "info",
    mandatory: false,
    dependencies: ["REF-005"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loads.length >= 2,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const sorted = [...ctx.model.loads].sort((a, b) => a.id.localeCompare(b.id));
      const buckets = new Map<string, StructuralLoad[]>();
      for (const load of sorted) {
        const sig = loadSignature(load);
        let list = buckets.get(sig);
        if (!list) {
          list = [];
          buckets.set(sig, list);
        }
        list.push(load);
      }

      for (const list of buckets.values()) {
        if (list.length < 2) continue;
        const primary = list[0];
        for (let i = 1; i < list.length; i++) {
          const dup = list[i];
          const ids = [primary.id, dup.id].sort();
          if (!ctx.isInScope(ids)) continue;
          // Same action & case may be intentional superposition if distinct notes or sourceActionId exist.
          const distinctIntent = Boolean(
            (primary.notes && dup.notes && primary.notes !== dup.notes) ||
            (primary.sourceActionId && dup.sourceActionId && primary.sourceActionId !== dup.sourceActionId),
          );
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-006",
              category: "load",
              severity: distinctIntent ? "info" : "warning",
              entityKind: "load",
              entityDimension: primary.target.kind === "node" ? "0d" : primary.target.kind === "member" ? "1d" : "global",
              entityIds: ids,
              properties: ["caseId", "target", "action"],
              evidence: { foundValue: "identical-load-definition", metrics: { distinctIntent } },
              messageKey: "issue.LOD-006",
              messageParams: { first: primary.label, second: dup.label },
              suggestionKey: "suggest.LOD-006",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(dup.provenance),
              discriminator: "duplicate-load",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, sorted.length);
    },
  },
  {
    id: "LOD-007",
    category: "load",
    titleKey: "rule.LOD-007.title",
    descriptionKey: "rule.LOD-007.desc",
    scope: "entity",
    applicableEntities: ["load-case", "load"],
    applicableDimensions: ["global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-005"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.loadCases.length > 0 || ctx.model.loads.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (!ctx.isInScope([load.id])) continue;
        checked += 1;
        if (!load.caseId) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-007",
              category: "load",
              severity: "warning",
              entityKind: "load",
              entityDimension: "global",
              entityIds: [load.id],
              properties: ["caseId"],
              evidence: { foundValue: "unassigned", expectedValue: "assigned LoadCase ID" },
              messageKey: "issue.LOD-007.orphanLoad",
              messageParams: { label: load.label },
              suggestionKey: "suggest.LOD-007",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "orphan-load",
            }),
          );
        }
      }

      for (const loadCase of ctx.model.loadCases) {
        if (!ctx.isInScope([loadCase.id])) continue;
        checked += 1;
        if (loadCase.unavailableActions?.length) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-007",
              category: "load",
              severity: "warning",
              entityKind: "load-case",
              entityDimension: "global",
              entityIds: [loadCase.id],
              properties: ["unavailableActions"],
              evidence: { foundValue: loadCase.unavailableActions.length, expectedValue: 0 },
              messageKey: "issue.LOD-007.unavailableActions",
              messageParams: { label: loadCase.label, count: loadCase.unavailableActions.length },
              suggestionKey: "suggest.LOD-007",
              origin: "ifc",
              discriminator: "unavailable-actions",
            }),
          );
        }
        const assignedCount = ctx.model.loads.filter((l) => l.caseId === loadCase.id).length;
        if (assignedCount === 0 && !loadCase.unavailableActions?.length) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-007",
              category: "load",
              severity: "info",
              entityKind: "load-case",
              entityDimension: "global",
              entityIds: [loadCase.id],
              properties: ["loads"],
              evidence: { foundValue: 0 },
              messageKey: "issue.LOD-007.emptyCase",
              messageParams: { label: loadCase.label },
              suggestionKey: "suggest.LOD-007",
              origin: provenanceToOrigin(loadCase.provenance),
              discriminator: "empty-case",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "LOD-008",
    category: "load",
    titleKey: "rule.LOD-008.title",
    descriptionKey: "rule.LOD-008.desc",
    scope: "entity",
    applicableEntities: ["combination"],
    applicableDimensions: ["global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-006"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.combinations.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const combo of ctx.model.combinations) {
        if (!ctx.isInScope([combo.id])) continue;
        checked += 1;

        if (combo.factors.length === 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-008",
              category: "load",
              severity: "error",
              entityKind: "combination",
              entityDimension: "global",
              entityIds: [combo.id],
              properties: ["factors"],
              evidence: { foundValue: 0, expectedValue: ">= 1 load case factor" },
              messageKey: "issue.LOD-008.empty",
              messageParams: { label: combo.label },
              suggestionKey: "suggest.LOD-008",
              origin: provenanceToOrigin(combo.provenance),
              discriminator: "empty",
            }),
          );
          continue;
        }

        // Negative factors are explicitly legitimate (e.g., wind reversal, favorable/unfavorable actions)!
        const nonFinite = combo.factors.filter((f) => !Number.isFinite(f.factor));
        if (nonFinite.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-008",
              category: "load",
              severity: "error",
              entityKind: "combination",
              entityDimension: "global",
              entityIds: [combo.id],
              properties: ["factors"],
              evidence: { foundValue: "non-finite-factor", expectedValue: "finite numeric coefficient (positive, zero, or negative)" },
              messageKey: "issue.LOD-008.nonFinite",
              messageParams: { label: combo.label },
              suggestionKey: "suggest.LOD-008",
              origin: provenanceToOrigin(combo.provenance),
              discriminator: "non-finite",
            }),
          );
        }

        const seenCases = new Set<string>();
        const duplicateCases = new Set<string>();
        for (const f of combo.factors) {
          if (seenCases.has(f.caseId)) duplicateCases.add(f.caseId);
          seenCases.add(f.caseId);
        }
        if (duplicateCases.size > 0) {
          const dedupFactors: { caseId: string; factor: number }[] = [];
          const added = new Set<string>();
          let allIdenticalForDup = true;
          for (const f of combo.factors) {
            if (!added.has(f.caseId)) {
              added.add(f.caseId);
              dedupFactors.push({ caseId: f.caseId, factor: f.factor });
            } else {
              const first = dedupFactors.find((x) => x.caseId === f.caseId);
              if (!first || first.factor !== f.factor) allIdenticalForDup = false;
            }
          }
          const issueId = deterministicIssueId("LOD-008", [combo.id], "duplicate-case");
          const canSafeFix =
            allIdenticalForDup &&
            isUserEditable(combo.provenance.origin) &&
            dedupFactors.every((f) => ctx.loadCasesById.has(f.caseId) && Number.isFinite(f.factor));

          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-008",
              category: "load",
              severity: "error",
              entityKind: "combination",
              entityDimension: "global",
              entityIds: [combo.id],
              properties: ["factors"],
              evidence: { foundValue: [...duplicateCases].sort().join(", "), expectedValue: "unique load case references per combination" },
              messageKey: "issue.LOD-008.duplicateCase",
              messageParams: { label: combo.label, cases: [...duplicateCases].sort().join(", ") },
              suggestionKey: "suggest.LOD-008",
              fixSafety: canSafeFix ? "safe-deterministic" : "engineering-decision",
              origin: provenanceToOrigin(combo.provenance),
              discriminator: "duplicate-case",
              fix: canSafeFix
                ? {
                    id: deterministicFixId(issueId, "deduplicate-combination-cases"),
                    issueId,
                    ruleId: "LOD-008",
                    safety: "safe-deterministic",
                    labelKey: "fix.LOD-008.label",
                    descriptionKey: "fix.LOD-008.desc",
                    modelFingerprint: ctx.modelFingerprint,
                    modelId: ctx.model.id,
                    commands: [
                      {
                        type: "edit-load-combination",
                        id: combo.id,
                        value: {
                          label: combo.label,
                          factors: dedupFactors,
                          method: combo.method,
                          limitState: combo.limitState,
                          notes: combo.notes,
                        },
                      },
                    ],
                    preview: {
                      summaryKey: "fix.LOD-008.preview",
                      affectedEntityIds: [combo.id],
                      changes: [`Remove exact duplicate load case entries from combination ${combo.label}`],
                    },
                    preconditions: ["duplicate-entries-have-identical-factors", "non-ifc-origin"],
                  }
                : undefined,
            }),
          );
        }

        if (combo.factors.every((f) => f.factor === 0)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "LOD-008",
              category: "load",
              severity: "info",
              entityKind: "combination",
              entityDimension: "global",
              entityIds: [combo.id],
              properties: ["factors"],
              evidence: { foundValue: "all-zero-factors" },
              messageKey: "issue.LOD-008.allZero",
              messageParams: { label: combo.label },
              suggestionKey: "suggest.LOD-008",
              origin: provenanceToOrigin(combo.provenance),
              discriminator: "all-zero",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
];
