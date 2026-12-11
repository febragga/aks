import { createIssue, outcomeFromIssues } from "../context.ts";
import { provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

/**
 * V0.4.1 — Modular Connectivity, Kinematics, Constraints & Mechanism Screening Rules (CON-001 .. CON-010).
 * Backed by the derived StructuralConnectivityGraph (no duplication of GEO-002/006/007 or BND-006).
 */
export const connectivityRules: readonly ValidationRule[] = [
  {
    id: "CON-001",
    category: "connectivity",
    titleKey: "rule.CON-001.title",
    descriptionKey: "rule.CON-001.desc",
    scope: "model",
    applicableEntities: ["node", "member"],
    applicableDimensions: ["0d", "1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-002", "GEO-001"],
    isApplicable: (ctx) => ctx.model.nodes.length > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const comp of conn.components) {
        checked += 1;
        if (comp.status === "isolated-node") {
          const nodeId = comp.nodeIds[0];
          if (!ctx.isInScope([nodeId])) continue;
          const node = ctx.nodesById.get(nodeId);
          issues.push(
            createIssue(ctx, {
              ruleId: "CON-001",
              category: "connectivity",
              severity: "info",
              entityKind: "node",
              entityDimension: "0d",
              entityIds: [nodeId],
              properties: ["connectivity.degree"],
              evidence: { foundValue: 0, expectedValue: ">= 1 incident member or rigid link" },
              messageKey: "issue.CON-001.isolatedNode",
              messageParams: { label: node?.label ?? nodeId },
              suggestionKey: "suggest.CON-001",
              origin: provenanceToOrigin(node?.provenance),
              discriminator: "isolated-node",
            }),
          );
        } else if (comp.status === "isolated-member") {
          const memberId = comp.memberIds[0];
          if (!ctx.isInScope([memberId])) continue;
          const mem = ctx.membersById.get(memberId);
          issues.push(
            createIssue(ctx, {
              ruleId: "CON-001",
              category: "connectivity",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [memberId],
              properties: ["connectivity.component"],
              evidence: { foundValue: "isolated-member", expectedValue: "connected to supported structure" },
              messageKey: "issue.CON-001.isolatedMember",
              messageParams: { label: mem?.label ?? memberId },
              suggestionKey: "suggest.CON-001",
              origin: provenanceToOrigin(mem?.provenance),
              discriminator: "isolated-member",
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "CON-002",
    category: "connectivity",
    titleKey: "rule.CON-002.title",
    descriptionKey: "rule.CON-002.desc",
    scope: "model",
    applicableEntities: ["model", "member", "support"],
    applicableDimensions: ["0d", "1d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["CON-001", "BND-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      for (const comp of conn.components) {
        if (comp.memberIds.length === 0) continue;
        if (!ctx.isInScope([...comp.nodeIds, ...comp.memberIds])) continue;
        if (comp.status === "loaded-unsupported") {
          issues.push(
            createIssue(ctx, {
              ruleId: "CON-002",
              category: "connectivity",
              severity: "error",
              entityKind: "model",
              entityDimension: "global",
              entityIds: comp.memberIds.slice(0, 8),
              properties: ["supports", "loads"],
              evidence: {
                foundValue: `${comp.loadIds.length} load(s), 0 supports`,
                expectedValue: ">= 1 support path",
                metrics: { componentIndex: comp.index, memberCount: comp.memberIds.length, loadCount: comp.loadIds.length },
              },
              messageKey: "issue.CON-002.loadedUnsupported",
              messageParams: { index: comp.index, members: comp.memberIds.length, loads: comp.loadIds.length },
              suggestionKey: "suggest.CON-002",
              origin: "derived",
              discriminator: `${comp.id}:loaded-unsupported`,
            }),
          );
        } else if (comp.status === "unsupported") {
          issues.push(
            createIssue(ctx, {
              ruleId: "CON-002",
              category: "connectivity",
              severity: "warning",
              entityKind: "model",
              entityDimension: "global",
              entityIds: comp.memberIds.slice(0, 8),
              properties: ["supports"],
              evidence: {
                foundValue: "0 supports",
                expectedValue: "external boundary conditions",
                metrics: { componentIndex: comp.index, memberCount: comp.memberIds.length },
              },
              messageKey: "issue.CON-002.unsupported",
              messageParams: { index: comp.index, members: comp.memberIds.length },
              suggestionKey: "suggest.CON-002",
              origin: "derived",
              discriminator: `${comp.id}:unsupported`,
            }),
          );
        } else if (comp.status === "independent-substructure") {
          issues.push(
            createIssue(ctx, {
              ruleId: "CON-002",
              category: "connectivity",
              severity: "info",
              entityKind: "model",
              entityDimension: "global",
              entityIds: comp.memberIds.slice(0, 4),
              properties: ["connectivity.components"],
              evidence: {
                foundValue: `independent substructure #${comp.index}`,
                metrics: { componentIndex: comp.index, supports: comp.supportIds.length },
              },
              messageKey: "issue.CON-002.independentSubstructure",
              messageParams: { index: comp.index, members: comp.memberIds.length, supports: comp.supportIds.length },
              suggestionKey: "suggest.CON-002.independent",
              origin: "derived",
              discriminator: `${comp.id}:independent`,
            }),
          );
        }
      }
      return outcomeFromIssues(issues, conn.components.length);
    },
  },
  {
    id: "CON-003",
    category: "connectivity",
    titleKey: "rule.CON-003.title",
    descriptionKey: "rule.CON-003.desc",
    scope: "pair",
    applicableEntities: ["node"],
    applicableDimensions: ["0d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["CON-001", "GEO-002"],
    isApplicable: (ctx) => ctx.model.nodes.length >= 2,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      const seen = new Set<string>();
      for (const comp of conn.components) {
        for (const otherId of comp.coincidentOtherComponentIds) {
          const key = [comp.id, otherId].sort().join("::");
          if (seen.has(key)) continue;
          seen.add(key);
          if (!ctx.isInScope(comp.nodeIds)) continue;
          issues.push(
            createIssue(ctx, {
              ruleId: "CON-003",
              category: "connectivity",
              severity: "warning",
              entityKind: "node",
              entityDimension: "0d",
              entityIds: comp.nodeIds.slice(0, 4),
              properties: ["connectivity.components"],
              evidence: { foundValue: `${comp.id} <-> ${otherId}`, expectedValue: "intentional separation or controlled merge" },
              messageKey: "issue.CON-003",
              messageParams: { index: comp.index },
              suggestionKey: "suggest.CON-003",
              fixSafety: "engineering-decision",
              origin: "derived",
              discriminator: key,
            }),
          );
        }
      }
      return outcomeFromIssues(issues, conn.components.length);
    },
  },
  {
    id: "CON-004",
    category: "connectivity",
    titleKey: "rule.CON-004.title",
    descriptionKey: "rule.CON-004.desc",
    scope: "pair",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-007"],
    isApplicable: (ctx) => ctx.model.members.length >= 2,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      for (const ix of conn.intersections) {
        if (ix.classification !== "ambiguous") continue;
        if (!ctx.isInScope([ix.memberAId, ix.memberBId])) continue;
        const mA = ctx.membersById.get(ix.memberAId);
        const mB = ctx.membersById.get(ix.memberBId);
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-004",
            category: "connectivity",
            severity: "warning",
            entityKind: "member",
            entityDimension: "1d",
            entityIds: [ix.memberAId, ix.memberBId],
            properties: ["geometry.proximity"],
            evidence: {
              foundValue: Number(ix.distance3DM.toPrecision(4)),
              expectedValue: "explicitly connected or clearly separated",
              unit: "m",
              metrics: { geometryKind: ix.geometryKind, elevationDeltaZM: ix.elevationDeltaZM },
            },
            messageKey: "issue.CON-004.nearDisconnected",
            messageParams: { first: mA?.label ?? ix.memberAId, second: mB?.label ?? ix.memberBId, distance: (ix.distance3DM * 1000).toFixed(1) },
            suggestionKey: "suggest.CON-004",
            fixSafety: "engineering-decision",
            origin: "derived",
            discriminator: ix.id,
          }),
        );
      }
      return outcomeFromIssues(issues, conn.intersections.length);
    },
  },
  {
    id: "CON-005",
    category: "kinematics",
    titleKey: "rule.CON-005.title",
    descriptionKey: "rule.CON-005.desc",
    scope: "entity",
    applicableEntities: ["release", "member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-004", "BND-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.releases.length > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const entry of conn.releaseCompatibility) {
        if (!ctx.isInScope([entry.releaseId, entry.memberId])) continue;
        checked += 1;
        if (entry.status === "compatible") continue;
        const mem = ctx.membersById.get(entry.memberId);
        const rel = ctx.releasesById.get(entry.releaseId);
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-005",
            category: "kinematics",
            severity: entry.status === "incompatible" ? "error" : "warning",
            entityKind: "release",
            entityDimension: "1d",
            entityIds: [entry.releaseId, entry.memberId],
            properties: ["conditions"],
            evidence: {
              foundValue: entry.findings.join(", "),
              metrics: { memberType: entry.memberType, releasedCount: entry.releasedLocalDofs.length },
            },
            messageKey: "issue.CON-005",
            messageParams: { label: rel?.label ?? entry.releaseId, member: mem?.label ?? entry.memberId, detail: entry.findings.join(", ") },
            suggestionKey: "suggest.CON-005",
            origin: provenanceToOrigin(rel?.provenance),
            discriminator: `${entry.releaseId}:${entry.findings.join(",")}`,
          }),
        );
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "CON-006",
    category: "constraints",
    titleKey: "rule.CON-006.title",
    descriptionKey: "rule.CON-006.desc",
    scope: "entity",
    applicableEntities: ["rigid-link"],
    applicableDimensions: ["0d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001", "GEO-001"],
    isApplicable: (ctx) => (ctx.model.rigidLinks?.length ?? 0) > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const ev of conn.rigidLinkEvaluations) {
        if (!ctx.isInScope([ev.linkId, ev.masterNodeId, ev.slaveNodeId])) continue;
        checked += 1;
        if (ev.status === "valid" || ev.status === "inconclusive") continue;
        const link = ctx.rigidLinksById.get(ev.linkId);
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-006",
            category: "constraints",
            severity: ev.status === "error" ? "error" : "warning",
            entityKind: "rigid-link",
            entityDimension: "0d",
            entityIds: [ev.linkId, ev.masterNodeId, ev.slaveNodeId],
            properties: ["masterNodeId", "slaveNodeId", "dofs", "eccentricityM"],
            evidence: {
              foundValue: ev.findings.join(", "),
              metrics: { eccentricityMismatchM: ev.eccentricityMismatchM, chainDepth: ev.chainDepth },
            },
            messageKey: "issue.CON-006",
            messageParams: { label: link?.label ?? ev.linkId, detail: ev.findings.join(", ") },
            suggestionKey: "suggest.CON-006",
            origin: provenanceToOrigin(link?.provenance),
            discriminator: `${ev.linkId}:${ev.status}`,
          }),
        );
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "CON-007",
    category: "constraints",
    titleKey: "rule.CON-007.title",
    descriptionKey: "rule.CON-007.desc",
    scope: "model",
    applicableEntities: ["rigid-link"],
    applicableDimensions: ["0d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["CON-006"],
    isApplicable: (ctx) => (ctx.model.rigidLinks?.length ?? 0) > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      let hasInconclusive = false;
      for (const ev of conn.rigidLinkEvaluations) {
        if (ev.status !== "inconclusive") continue;
        hasInconclusive = true;
        if (!ctx.isInScope([ev.linkId, ev.masterNodeId, ev.slaveNodeId])) continue;
        const link = ctx.rigidLinksById.get(ev.linkId);
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-007",
            category: "constraints",
            severity: "warning",
            entityKind: "rigid-link",
            entityDimension: "0d",
            entityIds: [ev.linkId, ev.masterNodeId, ev.slaveNodeId],
            properties: ["masterNodeId", "slaveNodeId", "dofs"],
            evidence: {
              foundValue: ev.findings.join(", "),
              metrics: { inCycle: ev.inCycle },
            },
            messageKey: "issue.CON-007",
            messageParams: { label: link?.label ?? ev.linkId, detail: ev.findings.join(", ") },
            suggestionKey: "suggest.CON-007",
            origin: provenanceToOrigin(link?.provenance),
            discriminator: `${ev.linkId}:inconclusive`,
          }),
        );
      }
      if (hasInconclusive) {
        return { status: "inconclusive", issues, checkedCount: conn.rigidLinkEvaluations.length, reasonKey: "rigid-link-compatibility-inconclusive" };
      }
      return outcomeFromIssues(issues, conn.rigidLinkEvaluations.length);
    },
  },
  {
    id: "CON-008",
    category: "constraints",
    titleKey: "rule.CON-008.title",
    descriptionKey: "rule.CON-008.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["GEO-003", "GEO-008"],
    isApplicable: (ctx) => ctx.model.members.some((m) => Boolean(m.endOffsetsM?.start || m.endOffsetsM?.end || m.unresolvedEndOffsets)),
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const ev of conn.endOffsetEvaluations) {
        if (!ctx.isInScope([ev.memberId])) continue;
        checked += 1;
        if (ev.status === "valid") continue;
        const mem = ctx.membersById.get(ev.memberId);
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-008",
            category: "constraints",
            severity: ev.status === "error" ? "error" : "warning",
            entityKind: "member",
            entityDimension: "1d",
            entityIds: [ev.memberId, ...ev.overlapsRigidLinkIds],
            properties: ["endOffsetsM", "endOffsetsFrame"],
            evidence: {
              foundValue: Number(ev.deformableLengthM.toPrecision(5)),
              expectedValue: `> ${ctx.tolerances.zeroLengthMemberM}`,
              unit: "m",
              metrics: {
                nodeToNodeLengthM: ev.nodeToNodeLengthM,
                deformableLengthM: ev.deformableLengthM,
                frame: ev.frame,
                findings: ev.findings.join(", "),
              },
            },
            messageKey: "issue.CON-008",
            messageParams: { label: mem?.label ?? ev.memberId, detail: ev.findings.join(", ") },
            suggestionKey: "suggest.CON-008",
            origin: provenanceToOrigin(mem?.provenance),
            discriminator: `${ev.memberId}:${ev.findings.join(",")}`,
          }),
        );
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "CON-009",
    category: "mechanism-screening",
    titleKey: "rule.CON-009.title",
    descriptionKey: "rule.CON-009.desc",
    scope: "model",
    applicableEntities: ["model", "support"],
    applicableDimensions: ["0d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["CON-002", "BND-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.supports.length > 0 && ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      for (const finding of conn.mechanismScreening.findings) {
        if (finding.level !== 2) continue;
        if (!ctx.isInScope(finding.entityIds)) continue;
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-009",
            category: "mechanism-screening",
            severity: finding.severity,
            entityKind: "support",
            entityDimension: "global",
            entityIds: finding.entityIds,
            properties: ["supports.conditions"],
            evidence: {
              foundValue: finding.code,
              details: [finding.detail, finding.limitation],
            },
            messageKey: "issue.CON-009",
            messageParams: { detail: finding.detail },
            suggestionKey: "suggest.CON-009",
            origin: "derived",
            discriminator: finding.id,
          }),
        );
      }
      return outcomeFromIssues(issues, conn.mechanismScreening.constraintRankSummary.length);
    },
  },
  {
    id: "CON-010",
    category: "mechanism-screening",
    titleKey: "rule.CON-010.title",
    descriptionKey: "rule.CON-010.desc",
    scope: "model",
    applicableEntities: ["node", "member", "release"],
    applicableDimensions: ["0d", "1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["CON-005", "CON-009"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const conn = ctx.getConnectivity();
      const issues: ValidationIssue[] = [];
      for (const finding of conn.mechanismScreening.findings) {
        if (finding.level !== 3) continue;
        if (!ctx.isInScope(finding.entityIds)) continue;
        issues.push(
          createIssue(ctx, {
            ruleId: "CON-010",
            category: "mechanism-screening",
            severity: finding.severity,
            entityKind: "member",
            entityDimension: "1d",
            entityIds: finding.entityIds,
            properties: ["releases", "connectivity"],
            evidence: {
              foundValue: finding.code,
              details: [finding.detail, finding.limitation],
            },
            messageKey: "issue.CON-010",
            messageParams: { detail: finding.detail },
            suggestionKey: "suggest.CON-010",
            origin: "derived",
            discriminator: finding.id,
          }),
        );
      }
      return outcomeFromIssues(issues, conn.components.length);
    },
  },
];
