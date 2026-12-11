import { degreesOfFreedom, releaseWarnings, validConditions } from "../../supports/conditions.ts";
import { validLoadFrame } from "../../loads/coordinates.ts";
import type { DofConditions, MemberRelease, StructuralSupport } from "../../model.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { deterministicFixId, deterministicIssueId, provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

function canonicalDofs(conditions: DofConditions): string {
  return JSON.stringify(degreesOfFreedom.map((d) => [d, conditions[d] ?? null]));
}

function isUserEditable(origin: string): boolean {
  return origin !== "ifc-declared" && origin !== "ifc-derived";
}

export const boundaryRules: readonly ValidationRule[] = [
  {
    id: "BND-001",
    category: "boundary",
    titleKey: "rule.BND-001.title",
    descriptionKey: "rule.BND-001.desc",
    scope: "entity",
    applicableEntities: ["support"],
    applicableDimensions: ["0d", "1d", "2d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-004"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.supports.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const support of ctx.model.supports) {
        if (!ctx.isInScope([support.id, support.target.id])) continue;
        checked += 1;

        if (!validConditions(support.conditions, true)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-001",
              category: "boundary",
              severity: "error",
              entityKind: "support",
              entityDimension: support.target.kind === "node" ? "0d" : support.target.kind === "member" ? "1d" : "2d",
              entityIds: [support.id],
              properties: ["conditions"],
              evidence: { foundValue: canonicalDofs(support.conditions), expectedValue: "valid 6-DOF conditions with finite positive spring stiffness" },
              messageKey: "issue.BND-001.conditions",
              messageParams: { label: support.label },
              suggestionKey: "suggest.BND-001",
              origin: provenanceToOrigin(support.provenance),
              discriminator: "conditions",
            }),
          );
        }

        if (support.frame && !validLoadFrame(support.frame)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-001",
              category: "boundary",
              severity: "error",
              entityKind: "support",
              entityDimension: "0d",
              entityIds: [support.id],
              properties: ["frame"],
              evidence: { foundValue: "invalid-oriented-frame", expectedValue: "right-handed orthonormal local frame" },
              messageKey: "issue.BND-001.frame",
              messageParams: { label: support.label },
              suggestionKey: "suggest.BND-001",
              origin: provenanceToOrigin(support.provenance),
              discriminator: "frame",
            }),
          );
        }

        if (support.target.kind !== "node") {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-001",
              category: "boundary",
              severity: "warning",
              entityKind: "support",
              entityDimension: support.target.kind === "surface" ? "2d" : "1d",
              entityIds: [support.id],
              properties: ["target.kind"],
              evidence: { foundValue: support.target.kind, expectedValue: "node (V0.4.0 supports nodal boundary conditions)" },
              messageKey: "issue.BND-001.targetKind",
              messageParams: { label: support.label, kind: support.target.kind },
              suggestionKey: "suggest.BND-001",
              origin: provenanceToOrigin(support.provenance),
              discriminator: "target-kind",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "BND-002",
    category: "boundary",
    titleKey: "rule.BND-002.title",
    descriptionKey: "rule.BND-002.desc",
    scope: "entity",
    applicableEntities: ["support", "release"],
    applicableDimensions: ["0d", "1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["BND-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.supports.length > 0 || ctx.model.releases.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const support of ctx.model.supports) {
        if (!ctx.isInScope([support.id, support.target.id])) continue;
        checked += 1;
        const unknownDofs = degreesOfFreedom.filter((d) => !support.conditions[d] || support.conditions[d]?.type === "unknown");
        if (unknownDofs.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-002",
              category: "boundary",
              severity: "warning",
              entityKind: "support",
              entityDimension: "0d",
              entityIds: [support.id],
              properties: unknownDofs.map((d) => `conditions.${d}`),
              evidence: { foundValue: unknownDofs.join(", "), expectedValue: "explicit fixed, free, or spring condition" },
              messageKey: "issue.BND-002.support",
              messageParams: { label: support.label, dofs: unknownDofs.join(", ") },
              suggestionKey: "suggest.BND-002",
              origin: provenanceToOrigin(support.provenance),
              discriminator: "unknown-support-dofs",
            }),
          );
        }
      }

      for (const release of ctx.model.releases) {
        if (!ctx.isInScope([release.id, release.memberId])) continue;
        checked += 1;
        const unknownDofs = degreesOfFreedom.filter((d) => !release.conditions[d] || release.conditions[d]?.type === "unknown");
        if (unknownDofs.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-002",
              category: "boundary",
              severity: "warning",
              entityKind: "release",
              entityDimension: "1d",
              entityIds: [release.id],
              properties: unknownDofs.map((d) => `conditions.${d}`),
              evidence: { foundValue: unknownDofs.join(", "), expectedValue: "explicit fixed, free, or spring condition" },
              messageKey: "issue.BND-002.release",
              messageParams: { label: release.label, dofs: unknownDofs.join(", ") },
              suggestionKey: "suggest.BND-002",
              origin: provenanceToOrigin(release.provenance),
              discriminator: "unknown-release-dofs",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "BND-003",
    category: "boundary",
    titleKey: "rule.BND-003.title",
    descriptionKey: "rule.BND-003.desc",
    scope: "pair",
    applicableEntities: ["support"],
    applicableDimensions: ["0d", "1d", "2d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-004", "BND-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.supports.length >= 2,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const byTarget = new Map<string, StructuralSupport[]>();
      const sorted = [...ctx.model.supports].sort((a, b) => a.id.localeCompare(b.id));

      for (const support of sorted) {
        const key = `${support.target.kind}:${support.target.id}`;
        let list = byTarget.get(key);
        if (!list) {
          list = [];
          byTarget.set(key, list);
        }
        list.push(support);
      }

      for (const list of byTarget.values()) {
        if (list.length < 2) continue;
        const primary = list[0];
        for (let i = 1; i < list.length; i++) {
          const dup = list[i];
          const ids = [primary.id, dup.id].sort();
          if (!ctx.isInScope([...ids, primary.target.id])) continue;
          const identical =
            canonicalDofs(primary.conditions) === canonicalDofs(dup.conditions) &&
            JSON.stringify(primary.frame ?? null) === JSON.stringify(dup.frame ?? null);
          const issueId = deterministicIssueId("BND-003", ids, identical ? "duplicate" : "conflicting");
          const canSafeFix =
            identical &&
            isUserEditable(dup.provenance.origin) &&
            !(ctx.model.groups?.some((g) => g.entityIds.includes(dup.id))) &&
            !ctx.model.physicalAssociations.some((a) => a.analyticalId === dup.id);

          issues.push(
            createIssue(ctx, {
              ruleId: "BND-003",
              category: "boundary",
              severity: identical ? "warning" : "error",
              entityKind: "support",
              entityDimension: primary.target.kind === "node" ? "0d" : primary.target.kind === "member" ? "1d" : "2d",
              entityIds: ids,
              properties: ["target.id", "conditions"],
              evidence: {
                foundValue: identical ? "duplicate-identical-support" : "conflicting-supports",
                metrics: { identical, targetId: primary.target.id },
              },
              messageKey: identical ? "issue.BND-003.duplicate" : "issue.BND-003.conflicting",
              messageParams: { first: primary.label, second: dup.label, targetId: primary.target.id },
              suggestionKey: "suggest.BND-003",
              fixSafety: canSafeFix ? "safe-deterministic" : "engineering-decision",
              origin: provenanceToOrigin(dup.provenance),
              discriminator: identical ? "duplicate" : "conflicting",
              fix: canSafeFix
                ? {
                    id: deterministicFixId(issueId, "remove-duplicate-support"),
                    issueId,
                    ruleId: "BND-003",
                    safety: "safe-deterministic",
                    labelKey: "fix.BND-003.label",
                    descriptionKey: "fix.BND-003.desc",
                    modelFingerprint: ctx.modelFingerprint,
                    modelId: ctx.model.id,
                    commands: [{ type: "remove-support", ids: [dup.id] }],
                    preview: {
                      summaryKey: "fix.BND-003.preview",
                      affectedEntityIds: [dup.id],
                      changes: [`Remove exact duplicate support ${dup.label} (identical to ${primary.label})`],
                    },
                    preconditions: ["identical-target-conditions-frame", "non-ifc-origin"],
                  }
                : undefined,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, sorted.length);
    },
  },
  {
    id: "BND-004",
    category: "boundary",
    titleKey: "rule.BND-004.title",
    descriptionKey: "rule.BND-004.desc",
    scope: "entity",
    applicableEntities: ["release"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-004"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.releases.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const release of ctx.model.releases) {
        if (!ctx.isInScope([release.id, release.memberId])) continue;
        checked += 1;

        if (release.end !== "start" && release.end !== "end") {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-004",
              category: "boundary",
              severity: "error",
              entityKind: "release",
              entityDimension: "1d",
              entityIds: [release.id],
              properties: ["end"],
              evidence: { foundValue: String(release.end), expectedValue: "start | end" },
              messageKey: "issue.BND-004.end",
              messageParams: { label: release.label },
              suggestionKey: "suggest.BND-004",
              origin: provenanceToOrigin(release.provenance),
              discriminator: "invalid-end",
            }),
          );
        }

        if (!validConditions(release.conditions, true)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-004",
              category: "boundary",
              severity: "error",
              entityKind: "release",
              entityDimension: "1d",
              entityIds: [release.id],
              properties: ["conditions"],
              evidence: { foundValue: canonicalDofs(release.conditions), expectedValue: "valid 6-DOF conditions" },
              messageKey: "issue.BND-004.conditions",
              messageParams: { label: release.label },
              suggestionKey: "suggest.BND-004",
              origin: provenanceToOrigin(release.provenance),
              discriminator: "invalid-conditions",
            }),
          );
        }

        const member = ctx.membersById.get(release.memberId);
        if (member && ["cable", "rigid-link", "spring"].includes(member.type)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-004",
              category: "boundary",
              severity: "warning",
              entityKind: "release",
              entityDimension: "1d",
              entityIds: [release.id, member.id],
              properties: ["memberId", "conditions"],
              evidence: { foundValue: member.type, expectedValue: "beam | column | frame | generic" },
              messageKey: "issue.BND-004.incompatibleType",
              messageParams: { label: release.label, member: member.label, type: member.type },
              suggestionKey: "suggest.BND-004",
              origin: provenanceToOrigin(release.provenance),
              discriminator: "incompatible-member-type",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "BND-005",
    category: "boundary",
    titleKey: "rule.BND-005.title",
    descriptionKey: "rule.BND-005.desc",
    scope: "pair",
    applicableEntities: ["release", "member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["BND-004"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.releases.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const sorted = [...ctx.model.releases].sort((a, b) => a.id.localeCompare(b.id));
      const byMember = new Map<string, MemberRelease[]>();
      const byMemberEnd = new Map<string, MemberRelease[]>();

      for (const release of sorted) {
        let mList = byMember.get(release.memberId);
        if (!mList) {
          mList = [];
          byMember.set(release.memberId, mList);
        }
        mList.push(release);

        const endKey = `${release.memberId}:${release.end}`;
        let eList = byMemberEnd.get(endKey);
        if (!eList) {
          eList = [];
          byMemberEnd.set(endKey, eList);
        }
        eList.push(release);
      }

      // 1. Duplicate or conflicting releases on the exact same member end
      for (const list of byMemberEnd.values()) {
        if (list.length < 2) continue;
        const primary = list[0];
        for (let i = 1; i < list.length; i++) {
          const dup = list[i];
          const ids = [primary.id, dup.id].sort();
          if (!ctx.isInScope([...ids, primary.memberId])) continue;
          const identical = canonicalDofs(primary.conditions) === canonicalDofs(dup.conditions);
          const issueId = deterministicIssueId("BND-005", ids, identical ? "dup-end" : "conflict-end");
          const canSafeFix =
            identical &&
            isUserEditable(dup.provenance.origin) &&
            !(ctx.model.groups?.some((g) => g.entityIds.includes(dup.id))) &&
            !ctx.model.physicalAssociations.some((a) => a.analyticalId === dup.id);

          issues.push(
            createIssue(ctx, {
              ruleId: "BND-005",
              category: "boundary",
              severity: identical ? "warning" : "error",
              entityKind: "release",
              entityDimension: "1d",
              entityIds: ids,
              properties: ["memberId", "end", "conditions"],
              evidence: { foundValue: identical ? "duplicate-end-release" : "conflicting-end-release" },
              messageKey: identical ? "issue.BND-005.duplicateEnd" : "issue.BND-005.conflictingEnd",
              messageParams: { first: primary.label, second: dup.label, end: primary.end },
              suggestionKey: "suggest.BND-005",
              fixSafety: canSafeFix ? "safe-deterministic" : "engineering-decision",
              origin: provenanceToOrigin(dup.provenance),
              discriminator: identical ? "dup-end" : "conflict-end",
              fix: canSafeFix
                ? {
                    id: deterministicFixId(issueId, "remove-duplicate-release"),
                    issueId,
                    ruleId: "BND-005",
                    safety: "safe-deterministic",
                    labelKey: "fix.BND-005.label",
                    descriptionKey: "fix.BND-005.desc",
                    modelFingerprint: ctx.modelFingerprint,
                    modelId: ctx.model.id,
                    commands: [{ type: "remove-member-release", ids: [dup.id] }],
                    preview: {
                      summaryKey: "fix.BND-005.preview",
                      affectedEntityIds: [dup.id],
                      changes: [`Remove exact duplicate release ${dup.label} at ${primary.end} of member`],
                    },
                    preconditions: ["identical-member-end-and-conditions", "non-ifc-origin"],
                  }
                : undefined,
            }),
          );
        }
      }

      // 2. Potential local release instability (both ends released in the same DOF, e.g. free axial tx or free torsion rx)
      for (const [memberId, list] of byMember.entries()) {
        if (list.length < 2) continue;
        const member = ctx.membersById.get(memberId);
        if (!member || !ctx.isInScope([memberId])) continue;
        const bothFree = releaseWarnings(list);
        const critical = bothFree.filter((d) => d === "tx" || d === "rx" || d === "ty" || d === "tz");
        if (critical.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "BND-005",
              category: "boundary",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [memberId],
              properties: critical.map((d) => `releases.${d}`),
              evidence: {
                foundValue: critical.join(", "),
                expectedValue: "at least one restrained end per translational/torsional DOF",
                metrics: { bothEndsFreeDofs: critical.join(",") },
              },
              messageKey: "issue.BND-005.bothEndsFree",
              messageParams: { label: member.label, dofs: critical.join(", ") },
              suggestionKey: "suggest.BND-005",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "both-ends-free",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, sorted.length);
    },
  },
  {
    id: "BND-006",
    category: "boundary",
    titleKey: "rule.BND-006.title",
    descriptionKey: "rule.BND-006.desc",
    scope: "model",
    applicableEntities: ["model", "node", "support"],
    applicableDimensions: ["0d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-004", "BND-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.nodes.length > 0 && ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const supportedNodes = new Set(
        ctx.model.supports
          .filter((s) => s.target.kind === "node" && ctx.nodesById.has(s.target.id))
          .filter((s) => degreesOfFreedom.some((d) => s.conditions[d]?.type === "fixed" || s.conditions[d]?.type === "spring"))
          .map((s) => s.target.id),
      );

      if (supportedNodes.size === 0) {
        issues.push(
          createIssue(ctx, {
            ruleId: "BND-006",
            category: "boundary",
            severity: "warning",
            entityKind: "model",
            entityDimension: "global",
            entityIds: [ctx.model.id],
            properties: ["supports"],
            evidence: {
              foundValue: 0,
              expectedValue: ">= 1 restraining support (note: presence does not guarantee numerical stability)",
            },
            messageKey: "issue.BND-006.noSupports",
            messageParams: { label: ctx.model.label },
            suggestionKey: "suggest.BND-006",
            fixSafety: "engineering-decision",
            origin: provenanceToOrigin(ctx.model.provenance),
            discriminator: "no-supports",
          }),
        );
      } else {
        // Preliminary screening: flag connected components that have zero restraining supports.
        // Explicitly does NOT declare supported components mathematically stable.
        const components = ctx.query.getConnectedComponents();
        for (const comp of components) {
          if (comp.length < 2) continue; // Ignore isolated nodes here
          const hasSupport = comp.some((nid) => supportedNodes.has(nid));
          if (!hasSupport) {
            const sortedComp = [...comp].sort();
            if (!ctx.isInScope(sortedComp)) continue;
            issues.push(
              createIssue(ctx, {
                ruleId: "BND-006",
                category: "boundary",
                severity: "warning",
                entityKind: "node",
                entityDimension: "0d",
                entityIds: sortedComp.slice(0, 8),
                properties: ["supports"],
                evidence: {
                  foundValue: 0,
                  metrics: { componentNodeCount: sortedComp.length, stabilityGuaranteed: false },
                },
                messageKey: "issue.BND-006.unsupportedComponent",
                messageParams: { count: sortedComp.length },
                suggestionKey: "suggest.BND-006",
                fixSafety: "engineering-decision",
                origin: provenanceToOrigin(ctx.model.provenance),
                discriminator: `comp:${sortedComp[0]}`,
              }),
            );
          }
        }
      }

      return outcomeFromIssues(issues, ctx.model.nodes.length);
    },
  },
];
