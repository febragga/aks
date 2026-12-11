import { entityCollections } from "../../query.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { deterministicFixId, deterministicIssueId, provenanceToOrigin } from "../fingerprint.ts";
import type { StructuralEntityKind, ValidationIssue, ValidationRule } from "../types.ts";

const collectionToKind: Record<typeof entityCollections[number] | "groups", StructuralEntityKind> = {
  nodes: "node",
  members: "member",
  surfaces: "surface",
  sections: "section",
  materials: "material",
  connections: "connection",
  supports: "support",
  releases: "release",
  loadCases: "load-case",
  loads: "load",
  combinations: "combination",
  retained: "model",
  groups: "group",
};

export const integrityRules: readonly ValidationRule[] = [
  {
    id: "REF-001",
    category: "integrity",
    titleKey: "rule.REF-001.title",
    descriptionKey: "rule.REF-001.desc",
    scope: "model",
    applicableEntities: ["node", "member", "surface", "section", "material", "support", "release", "load", "load-case", "combination", "group"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: [],
    isApplicable: () => true,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const seen = new Map<string, { count: number; collections: Set<string>; origin: ReturnType<typeof provenanceToOrigin> }>();
      let checked = 0;

      const scan = (collectionName: string, items: readonly { readonly id: string; readonly provenance?: Parameters<typeof provenanceToOrigin>[0] }[] | undefined) => {
        if (!items) return;
        for (const item of items) {
          checked += 1;
          const entry = seen.get(item.id);
          if (entry) {
            entry.count += 1;
            entry.collections.add(collectionName);
          } else {
            seen.set(item.id, { count: 1, collections: new Set([collectionName]), origin: provenanceToOrigin(item.provenance) });
          }
        }
      };

      for (const col of entityCollections) scan(col, ctx.model[col]);
      scan("groups", ctx.model.groups);

      for (const [id, info] of [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (info.count <= 1) continue;
        if (!ctx.isInScope([id])) continue;
        const cols = [...info.collections].sort();
        const kind = collectionToKind[cols[0] as keyof typeof collectionToKind] ?? "model";
        issues.push(
          createIssue(ctx, {
            ruleId: "REF-001",
            category: "integrity",
            severity: "error",
            entityKind: kind,
            entityDimension: kind === "node" ? "0d" : kind === "member" ? "1d" : kind === "surface" ? "2d" : "global",
            entityIds: [id],
            properties: ["id"],
            evidence: {
              foundValue: info.count,
              expectedValue: 1,
              details: cols,
              metrics: { occurrences: info.count, collections: cols.join(",") },
            },
            messageKey: "issue.REF-001",
            messageParams: { id, count: info.count },
            suggestionKey: "suggest.REF-001",
            origin: info.origin,
            discriminator: cols.join("+"),
          }),
        );
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-002",
    category: "integrity",
    titleKey: "rule.REF-002.title",
    descriptionKey: "rule.REF-002.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        checked += 1;
        const missing: string[] = [];
        if (!ctx.nodesById.has(member.startNodeId)) missing.push("startNodeId");
        if (!ctx.nodesById.has(member.endNodeId)) missing.push("endNodeId");
        if (missing.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-002",
              category: "integrity",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: missing,
              evidence: {
                foundValue: `${member.startNodeId} -> ${member.endNodeId}`,
                expectedValue: "existing node IDs",
                details: missing,
              },
              messageKey: "issue.REF-002",
              messageParams: { label: member.label, missing: missing.join(", ") },
              suggestionKey: "suggest.REF-002",
              origin: provenanceToOrigin(member.provenance),
              discriminator: missing.join(","),
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-003",
    category: "integrity",
    titleKey: "rule.REF-003.title",
    descriptionKey: "rule.REF-003.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        checked += 1;
        if (member.sectionId && !ctx.sectionsById.has(member.sectionId)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-003",
              category: "integrity",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["sectionId"],
              evidence: { foundValue: member.sectionId, expectedValue: "existing section ID" },
              messageKey: "issue.REF-003.section",
              messageParams: { label: member.label, refId: member.sectionId },
              suggestionKey: "suggest.REF-003",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "sectionId",
            }),
          );
        }
        if (member.materialId && !ctx.materialsById.has(member.materialId)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-003",
              category: "integrity",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["materialId"],
              evidence: { foundValue: member.materialId, expectedValue: "existing material ID" },
              messageKey: "issue.REF-003.material",
              messageParams: { label: member.label, refId: member.materialId },
              suggestionKey: "suggest.REF-003",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "materialId",
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-004",
    category: "integrity",
    titleKey: "rule.REF-004.title",
    descriptionKey: "rule.REF-004.desc",
    scope: "entity",
    applicableEntities: ["support", "release", "connection"],
    applicableDimensions: ["0d", "1d", "2d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    isApplicable: (ctx) =>
      ctx.model.supports.length > 0 || ctx.model.releases.length > 0 || ctx.model.connections.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const support of ctx.model.supports) {
        if (!ctx.isInScope([support.id, support.target.id])) continue;
        checked += 1;
        const exists =
          support.target.kind === "node"
            ? ctx.nodesById.has(support.target.id)
            : support.target.kind === "member"
              ? ctx.membersById.has(support.target.id)
              : ctx.surfacesById.has(support.target.id);
        if (!exists) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-004",
              category: "integrity",
              severity: "error",
              entityKind: "support",
              entityDimension: support.target.kind === "node" ? "0d" : support.target.kind === "member" ? "1d" : "2d",
              entityIds: [support.id],
              properties: ["target.id"],
              evidence: { foundValue: `${support.target.kind}:${support.target.id}`, expectedValue: "existing target entity" },
              messageKey: "issue.REF-004.support",
              messageParams: { label: support.label, targetId: support.target.id },
              suggestionKey: "suggest.REF-004",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(support.provenance),
              discriminator: "support-target",
            }),
          );
        }
      }

      for (const release of ctx.model.releases) {
        if (!ctx.isInScope([release.id, release.memberId])) continue;
        checked += 1;
        if (!ctx.membersById.has(release.memberId)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-004",
              category: "integrity",
              severity: "error",
              entityKind: "release",
              entityDimension: "1d",
              entityIds: [release.id],
              properties: ["memberId"],
              evidence: { foundValue: release.memberId, expectedValue: "existing member ID" },
              messageKey: "issue.REF-004.release",
              messageParams: { label: release.label, targetId: release.memberId },
              suggestionKey: "suggest.REF-004",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(release.provenance),
              discriminator: "release-member",
            }),
          );
        }
      }

      for (const conn of ctx.model.connections) {
        if (!ctx.isInScope([conn.id, conn.memberId, conn.nodeId])) continue;
        checked += 1;
        const missing: string[] = [];
        if (!ctx.membersById.has(conn.memberId)) missing.push("memberId");
        if (!ctx.nodesById.has(conn.nodeId)) missing.push("nodeId");
        if (missing.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-004",
              category: "integrity",
              severity: "error",
              entityKind: "connection",
              entityDimension: "1d",
              entityIds: [conn.id],
              properties: missing,
              evidence: { foundValue: `${conn.memberId} <-> ${conn.nodeId}`, details: missing },
              messageKey: "issue.REF-004.connection",
              messageParams: { label: conn.label, missing: missing.join(", ") },
              suggestionKey: "suggest.REF-004",
              origin: provenanceToOrigin(conn.provenance),
              discriminator: "connection-" + missing.join(","),
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-005",
    category: "integrity",
    titleKey: "rule.REF-005.title",
    descriptionKey: "rule.REF-005.desc",
    scope: "entity",
    applicableEntities: ["load"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.model.loads.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const load of ctx.model.loads) {
        if (!ctx.isInScope([load.id, load.target.id])) continue;
        checked += 1;
        if (load.caseId && !ctx.loadCasesById.has(load.caseId)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-005",
              category: "integrity",
              severity: "error",
              entityKind: "load",
              entityDimension: "global",
              entityIds: [load.id],
              properties: ["caseId"],
              evidence: { foundValue: load.caseId, expectedValue: "existing load case ID" },
              messageKey: "issue.REF-005.case",
              messageParams: { label: load.label, caseId: load.caseId },
              suggestionKey: "suggest.REF-005",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "load-case",
            }),
          );
        }

        const targetExists =
          load.target.kind === "node"
            ? ctx.nodesById.has(load.target.id)
            : load.target.kind === "member"
              ? ctx.membersById.has(load.target.id)
              : load.target.kind === "surface"
                ? ctx.surfacesById.has(load.target.id)
                : load.target.id === ctx.model.id;

        if (!targetExists) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-005",
              category: "integrity",
              severity: "error",
              entityKind: "load",
              entityDimension:
                load.target.kind === "node"
                  ? "0d"
                  : load.target.kind === "member"
                    ? "1d"
                    : load.target.kind === "surface"
                      ? "2d"
                      : "global",
              entityIds: [load.id],
              properties: ["target.id"],
              evidence: { foundValue: `${load.target.kind}:${load.target.id}`, expectedValue: "existing target entity" },
              messageKey: "issue.REF-005.target",
              messageParams: { label: load.label, targetId: load.target.id },
              suggestionKey: "suggest.REF-005",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(load.provenance),
              discriminator: "load-target",
            }),
          );
        }

        if (load.action.type === "self-weight" && load.action.scope?.mode === "members") {
          const missingMembers = load.action.scope.memberIds.filter((mid) => !ctx.membersById.has(mid)).sort();
          if (missingMembers.length > 0) {
            issues.push(
              createIssue(ctx, {
                ruleId: "REF-005",
                category: "integrity",
                severity: "error",
                entityKind: "load",
                entityDimension: "1d",
                entityIds: [load.id],
                properties: ["action.scope.memberIds"],
                evidence: { foundValue: missingMembers.join(", "), details: missingMembers },
                messageKey: "issue.REF-005.scope",
                messageParams: { label: load.label, count: missingMembers.length },
                suggestionKey: "suggest.REF-005",
                fixSafety: "engineering-decision",
                origin: provenanceToOrigin(load.provenance),
                discriminator: "self-weight-scope",
              }),
            );
          }
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-006",
    category: "integrity",
    titleKey: "rule.REF-006.title",
    descriptionKey: "rule.REF-006.desc",
    scope: "entity",
    applicableEntities: ["combination"],
    applicableDimensions: ["global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.model.combinations.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const combo of ctx.model.combinations) {
        if (!ctx.isInScope([combo.id])) continue;
        checked += 1;
        const missingCases = combo.factors
          .map((f) => f.caseId)
          .filter((cid) => !ctx.loadCasesById.has(cid))
          .sort();
        if (missingCases.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-006",
              category: "integrity",
              severity: "error",
              entityKind: "combination",
              entityDimension: "global",
              entityIds: [combo.id],
              properties: ["factors"],
              evidence: { foundValue: missingCases.join(", "), details: missingCases },
              messageKey: "issue.REF-006",
              messageParams: { label: combo.label, missing: missingCases.join(", ") },
              suggestionKey: "suggest.REF-006",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(combo.provenance),
              discriminator: "missing-cases",
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-007",
    category: "integrity",
    titleKey: "rule.REF-007.title",
    descriptionKey: "rule.REF-007.desc",
    scope: "entity",
    applicableEntities: ["group"],
    applicableDimensions: ["global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => (ctx.model.groups?.length ?? 0) > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const group of ctx.model.groups ?? []) {
        if (!ctx.isInScope([group.id])) continue;
        checked += 1;
        const orphanIds = group.entityIds.filter((eid) => !ctx.query.getEntity(eid)).sort();
        if (orphanIds.length > 0) {
          const issueId = deterministicIssueId("REF-007", [group.id], "orphan-members");
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-007",
              category: "integrity",
              severity: "warning",
              entityKind: "group",
              entityDimension: "global",
              entityIds: [group.id],
              properties: ["entityIds"],
              evidence: { foundValue: orphanIds.length, expectedValue: 0, details: orphanIds },
              messageKey: "issue.REF-007",
              messageParams: { label: group.label, count: orphanIds.length },
              suggestionKey: "suggest.REF-007",
              origin: provenanceToOrigin(group.provenance),
              discriminator: "orphan-members",
              fix: {
                id: deterministicFixId(issueId, "prune-group-orphans"),
                issueId,
                ruleId: "REF-007",
                safety: "safe-deterministic",
                labelKey: "fix.REF-007.label",
                descriptionKey: "fix.REF-007.desc",
                modelFingerprint: ctx.modelFingerprint,
                modelId: ctx.model.id,
                commands: [{ type: "remove-from-group", groupId: group.id, entityIds: orphanIds }],
                preview: {
                  summaryKey: "fix.REF-007.preview",
                  affectedEntityIds: [group.id],
                  changes: orphanIds.map((id) => `Remove nonexistent entity ${id} from group ${group.label}`),
                },
                preconditions: ["group-exists", "only-nonexistent-entity-ids-removed"],
              },
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "REF-008",
    category: "integrity",
    titleKey: "rule.REF-008.title",
    descriptionKey: "rule.REF-008.desc",
    scope: "model",
    applicableEntities: ["model", "project"],
    applicableDimensions: ["0d", "1d", "2d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.model.physicalAssociations.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const assoc of ctx.model.physicalAssociations) {
        if (!ctx.isInScope([assoc.analyticalId])) continue;
        checked += 1;
        const missingAnalytical = !ctx.query.getEntity(assoc.analyticalId);
        const missingSource = !ctx.sourceIds.has(assoc.physical.sourceId);
        if (missingAnalytical || missingSource) {
          const props = [
            ...(missingAnalytical ? ["analyticalId"] : []),
            ...(missingSource ? ["physical.sourceId"] : []),
          ];
          issues.push(
            createIssue(ctx, {
              ruleId: "REF-008",
              category: "integrity",
              severity: "warning",
              entityKind: "model",
              entityDimension: "global",
              entityIds: [assoc.analyticalId],
              properties: props,
              evidence: {
                foundValue: `${assoc.physical.sourceId}#${assoc.physical.expressId}`,
                details: props,
              },
              messageKey: "issue.REF-008",
              messageParams: { id: assoc.analyticalId, sourceId: assoc.physical.sourceId },
              suggestionKey: "suggest.REF-008",
              origin: "ifc",
              discriminator: `${assoc.physical.sourceId}:${assoc.physical.expressId}`,
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
];
