import { inspectDiscrepancies } from "../../discrepancies.ts";
import { entityCollections } from "../../query.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

export const ifcConsistencyRules: readonly ValidationRule[] = [
  {
    id: "IFC-001",
    category: "ifc-consistency",
    titleKey: "rule.IFC-001.title",
    descriptionKey: "rule.IFC-001.desc",
    scope: "model",
    applicableEntities: ["node", "member", "surface", "section", "material"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.hasIfcSources,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      const globalIds = new Map<string, string[]>();

      for (const col of entityCollections) {
        for (const entity of ctx.model[col]) {
          const refs = entity.provenance.references;
          if (!refs?.length) continue;
          checked += 1;
          for (const ref of refs) {
            if (!ref.globalId) continue;
            const key = `${ref.sourceId}::${ref.globalId}`;
            let list = globalIds.get(key);
            if (!list) {
              list = [];
              globalIds.set(key, list);
            }
            if (!list.includes(entity.id)) list.push(entity.id);
          }
        }
      }

      for (const [key, entityIds] of [...globalIds.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (entityIds.length <= 1) continue;
        // Multiple analytical entities referencing the same physical IFC GlobalId can be intentional (1:N); report as info unless identical entity kinds duplicate unexpectedly.
        const sortedIds = [...entityIds].sort();
        if (!ctx.isInScope(sortedIds)) continue;
        const globalId = key.split("::")[1] ?? key;
        const memberCount = sortedIds.filter((id) => ctx.membersById.has(id)).length;
        const nodeCount = sortedIds.filter((id) => ctx.nodesById.has(id)).length;
        const sameKindDup = memberCount > 1 || nodeCount > 1;
        issues.push(
          createIssue(ctx, {
            ruleId: "IFC-001",
            category: "ifc-consistency",
            severity: sameKindDup ? "warning" : "info",
            entityKind: memberCount > 0 ? "member" : nodeCount > 0 ? "node" : "model",
            entityDimension: memberCount > 0 ? "1d" : nodeCount > 0 ? "0d" : "global",
            entityIds: sortedIds,
            properties: ["provenance.references.globalId"],
            evidence: { foundValue: globalId, metrics: { entityCount: sortedIds.length, sameKindDup } },
            messageKey: "issue.IFC-001.sharedGlobalId",
            messageParams: { globalId, count: sortedIds.length },
            suggestionKey: "suggest.IFC-001",
            origin: "ifc",
            discriminator: globalId,
          }),
        );
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "IFC-002",
    category: "ifc-consistency",
    titleKey: "rule.IFC-002.title",
    descriptionKey: "rule.IFC-002.desc",
    scope: "model",
    applicableEntities: ["member", "model"],
    applicableDimensions: ["1d", "2d", "global"],
    defaultSeverity: "info",
    mandatory: false,
    dependencies: ["REF-008"],
    isApplicable: (ctx) => ctx.hasIfcSources && Boolean(ctx.physicalReferences && ctx.physicalReferences.length > 0),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const discrepancies = inspectDiscrepancies(
        ctx.model,
        ctx.physicalReferences ?? [],
        ctx.tolerances.physicalAxisDeviationM,
        ctx.project.models,
      );

      for (const item of discrepancies) {
        if (item.category !== "physical-without-analytical" && item.category !== "analytical-without-physical" && item.category !== "incomplete-ifc-reference") {
          continue;
        }
        // Manually authored analytical elements without IFC origin are legitimate — never flag as errors!
        if (item.category === "analytical-without-physical" && item.analyticalId) {
          const entity = ctx.query.getEntity(item.analyticalId);
          if (entity && entity.provenance.origin === "user") continue;
        }
        const entityId = item.analyticalId ?? ctx.model.id;
        if (!ctx.isInScope([entityId])) continue;
        issues.push(
          createIssue(ctx, {
            ruleId: "IFC-002",
            category: "ifc-consistency",
            severity: item.category === "incomplete-ifc-reference" ? "warning" : "info",
            entityKind: item.analyticalId && ctx.membersById.has(item.analyticalId) ? "member" : "model",
            entityDimension: item.analyticalId && ctx.membersById.has(item.analyticalId) ? "1d" : "global",
            entityIds: [entityId],
            properties: ["physicalAssociations"],
            evidence: {
              foundValue: item.category,
              details: item.provenance ? [item.provenance.className, item.provenance.expressId] : item.evidence,
            },
            messageKey: `issue.IFC-002.${item.category}`,
            messageParams: {
              label: item.analyticalLabel ?? (item.provenance ? `${item.provenance.className} #${item.provenance.expressId}` : entityId),
            },
            suggestionKey: "suggest.IFC-002",
            origin: "ifc",
            discriminator: item.id,
          }),
        );
      }

      return outcomeFromIssues(issues, ctx.model.members.length + (ctx.physicalReferences?.length ?? 0));
    },
  },
  {
    id: "IFC-003",
    category: "ifc-consistency",
    titleKey: "rule.IFC-003.title",
    descriptionKey: "rule.IFC-003.desc",
    scope: "model",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["IFC-002"],
    isApplicable: (ctx) => ctx.hasIfcSources && Boolean(ctx.physicalReferences && ctx.physicalReferences.length > 0),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const discrepancies = inspectDiscrepancies(
        ctx.model,
        ctx.physicalReferences ?? [],
        ctx.tolerances.physicalAxisDeviationM,
        ctx.project.models,
      );

      for (const item of discrepancies) {
        if (item.category !== "material-divergence" && item.category !== "section-missing-or-divergent") continue;
        if (item.status !== "proven-divergence") continue;
        const entityId = item.analyticalId ?? ctx.model.id;
        if (!ctx.isInScope([entityId])) continue;
        issues.push(
          createIssue(ctx, {
            ruleId: "IFC-003",
            category: "ifc-consistency",
            severity: "warning",
            entityKind: "member",
            entityDimension: "1d",
            entityIds: [entityId],
            properties: item.category === "material-divergence" ? ["materialId"] : ["sectionId"],
            evidence: { foundValue: item.category, details: item.evidence },
            messageKey: item.category === "material-divergence" ? "issue.IFC-003.material" : "issue.IFC-003.section",
            messageParams: { label: item.analyticalLabel ?? entityId },
            suggestionKey: "suggest.IFC-003",
            origin: "ifc",
            discriminator: item.id,
          }),
        );
      }

      return outcomeFromIssues(issues, ctx.model.members.length);
    },
  },
  {
    id: "IFC-004",
    category: "ifc-consistency",
    titleKey: "rule.IFC-004.title",
    descriptionKey: "rule.IFC-004.desc",
    scope: "project",
    applicableEntities: ["project"],
    applicableDimensions: ["global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: [],
    isApplicable: (ctx) => ctx.project.sources.some((s) => s.format === "ifc"),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const source of ctx.project.sources) {
        if (source.format !== "ifc") continue;
        checked += 1;
        const lengthUnit = source.units?.LENGTHUNIT;
        if (lengthUnit && (lengthUnit.siFactor === null || !Number.isFinite(lengthUnit.siFactor) || lengthUnit.siFactor <= 0)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "IFC-004",
              category: "ifc-consistency",
              severity: "error",
              entityKind: "project",
              entityDimension: "global",
              entityIds: [ctx.model.id],
              properties: ["sources.units.LENGTHUNIT"],
              evidence: { foundValue: lengthUnit.unit, expectedValue: "known SI conversion factor > 0" },
              messageKey: "issue.IFC-004.lengthUnit",
              messageParams: { source: source.name, unit: lengthUnit.unit },
              suggestionKey: "suggest.IFC-004",
              origin: "ifc",
              discriminator: `unit:${source.id}`,
            }),
          );
        }
        if (source.schema?.toUpperCase().startsWith("IFC4X3")) {
          issues.push(
            createIssue(ctx, {
              ruleId: "IFC-004",
              category: "ifc-consistency",
              severity: "info",
              entityKind: "project",
              entityDimension: "global",
              entityIds: [ctx.model.id],
              properties: ["sources.schema"],
              evidence: { foundValue: source.schema },
              messageKey: "issue.IFC-004.experimentalSchema",
              messageParams: { source: source.name, schema: source.schema },
              suggestionKey: "suggest.IFC-004",
              origin: "ifc",
              discriminator: `schema:${source.id}`,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "IFC-005",
    category: "ifc-consistency",
    titleKey: "rule.IFC-005.title",
    descriptionKey: "rule.IFC-005.desc",
    scope: "model",
    applicableEntities: ["model", "node", "member"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "info",
    mandatory: false,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.hasIfcSources && (ctx.model.importDiagnostics.length > 0 || (ctx.model.modifications?.length ?? 0) > 0),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const diag of ctx.model.importDiagnostics) {
        if (diag.code === "modified-from-ifc") continue;
        const targetId = diag.entityId ?? ctx.model.id;
        if (!ctx.isInScope([targetId])) continue;
        checked += 1;
        issues.push(
          createIssue(ctx, {
            ruleId: "IFC-005",
            category: "ifc-consistency",
            severity: diag.severity === "error" ? "warning" : diag.severity,
            entityKind: diag.entityId && ctx.membersById.has(diag.entityId) ? "member" : diag.entityId && ctx.nodesById.has(diag.entityId) ? "node" : "model",
            entityDimension: diag.entityId && ctx.membersById.has(diag.entityId) ? "1d" : diag.entityId && ctx.nodesById.has(diag.entityId) ? "0d" : "global",
            entityIds: [targetId],
            properties: ["importDiagnostics"],
            evidence: { foundValue: diag.code, details: diag.evidence },
            messageKey: "issue.IFC-005.importDiagnostic",
            messageParams: { code: diag.code },
            suggestionKey: "suggest.IFC-005",
            origin: provenanceToOrigin(diag.provenance),
            discriminator: `diag:${diag.code}:${JSON.stringify(diag.evidence ?? [])}`,
          }),
        );
      }

      for (const mod of ctx.model.modifications ?? []) {
        if (!ctx.isInScope([mod.entityId])) continue;
        checked += 1;
        const entity = ctx.query.getEntity(mod.entityId);
        issues.push(
          createIssue(ctx, {
            ruleId: "IFC-005",
            category: "ifc-consistency",
            severity: "info",
            entityKind: mod.kind,
            entityDimension: mod.kind === "node" ? "0d" : "1d",
            entityIds: [mod.entityId],
            properties: ["modifications"],
            evidence: { foundValue: mod.reason ?? "edited-over-ifc" },
            messageKey: "issue.IFC-005.modified",
            messageParams: { label: entity?.label ?? mod.entityId },
            suggestionKey: "suggest.IFC-005",
            origin: "user",
            discriminator: `mod:${mod.entityId}`,
          }),
        );
      }

      return outcomeFromIssues(issues, checked);
    },
  },
];
