import {
  cross,
  distance,
  dot,
  finiteVector,
  magnitude,
  memberGeometry,
  normalized,
  projectPointOnSegment,
  segmentSegmentClosestPoints,
  subtract,
} from "../../geometry.ts";
import { inspectDiscrepancies } from "../../discrepancies.ts";
import type { StructuralMember, Vector } from "../../model.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { deterministicFixId, deterministicIssueId, provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationContext, ValidationIssue, ValidationRule } from "../types.ts";

interface IndexedSegment {
  readonly member: StructuralMember;
  readonly start: Vector;
  readonly end: Vector;
  readonly lengthM: number;
  readonly dir: Vector;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

function buildValidSegments(ctx: ValidationContext): IndexedSegment[] {
  const segments: IndexedSegment[] = [];
  for (const member of ctx.model.members) {
    const startNode = ctx.nodesById.get(member.startNodeId);
    const endNode = ctx.nodesById.get(member.endNodeId);
    if (!startNode || !endNode) continue;
    if (!finiteVector(startNode.position) || !finiteVector(endNode.position)) continue;
    const len = distance(startNode.position, endNode.position);
    if (len <= ctx.tolerances.zeroLengthMemberM) continue;
    const dir = normalized(subtract(endNode.position, startNode.position));
    if (!dir) continue;
    segments.push({
      member,
      start: startNode.position,
      end: endNode.position,
      lengthM: len,
      dir,
      minX: Math.min(startNode.position[0], endNode.position[0]),
      maxX: Math.max(startNode.position[0], endNode.position[0]),
      minY: Math.min(startNode.position[1], endNode.position[1]),
      maxY: Math.max(startNode.position[1], endNode.position[1]),
      minZ: Math.min(startNode.position[2], endNode.position[2]),
      maxZ: Math.max(startNode.position[2], endNode.position[2]),
    });
  }
  return segments.sort((a, b) => a.member.id.localeCompare(b.member.id));
}

function computeBroadPhasePairs(segments: readonly IndexedSegment[], pad: number): [IndexedSegment, IndexedSegment][] {
  if (segments.length < 2) return [];
  // Adaptive spatial hash cell size based on median segment length to stay O(N) average.
  const lengths = segments.map((s) => s.lengthM).sort((a, b) => a - b);
  const medianLen = lengths[Math.floor(lengths.length / 2)] ?? 1;
  const cellSize = Math.max(medianLen, pad * 10, 0.25);

  const buckets = new Map<string, number[]>();
  const largeIndices: number[] = [];

  for (let idx = 0; idx < segments.length; idx++) {
    const s = segments[idx];
    const x0 = Math.floor((s.minX - pad) / cellSize);
    const x1 = Math.floor((s.maxX + pad) / cellSize);
    const y0 = Math.floor((s.minY - pad) / cellSize);
    const y1 = Math.floor((s.maxY + pad) / cellSize);
    const z0 = Math.floor((s.minZ - pad) / cellSize);
    const z1 = Math.floor((s.maxZ + pad) / cellSize);
    const count = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (count > 256) {
      largeIndices.push(idx);
      continue;
    }
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const key = `${x},${y},${z}`;
          let list = buckets.get(key);
          if (!list) {
            list = [];
            buckets.set(key, list);
          }
          list.push(idx);
        }
      }
    }
  }

  const seenPairs = new Set<string>();
  const pairs: [IndexedSegment, IndexedSegment][] = [];
  const tryPair = (i: number, j: number) => {
    const aIdx = i < j ? i : j;
    const bIdx = i < j ? j : i;
    if (aIdx === bIdx) return;
    const key = `${aIdx}:${bIdx}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    const a = segments[aIdx];
    const b = segments[bIdx];
    if (
      a.maxX + pad < b.minX || b.maxX + pad < a.minX ||
      a.maxY + pad < b.minY || b.maxY + pad < a.minY ||
      a.maxZ + pad < b.minZ || b.maxZ + pad < a.minZ
    ) {
      return;
    }
    pairs.push([a, b]);
  };

  for (const list of buckets.values()) {
    // Cap degenerate mega-buckets to prevent quadratic blowup in adversarial overlapping clouds.
    const limit = Math.min(list.length, 128);
    for (let a = 0; a < limit; a++) {
      for (let b = a + 1; b < limit; b++) {
        tryPair(list[a], list[b]);
      }
    }
  }
  for (const large of largeIndices) {
    for (let other = 0; other < segments.length; other++) {
      if (other !== large) tryPair(large, other);
    }
  }

  return pairs;
}

function memberHasDedicatedDependencies(ctx: ValidationContext, memberId: string): boolean {
  if (ctx.model.releases.some((r) => r.memberId === memberId)) return true;
  if (ctx.model.connections.some((c) => c.memberId === memberId)) return true;
  if (ctx.model.loads.some((l) => l.target.kind === "member" && l.target.id === memberId)) return true;
  if (ctx.model.supports.some((s) => s.target.kind === "member" && s.target.id === memberId)) return true;
  if (ctx.model.physicalAssociations.some((a) => a.analyticalId === memberId)) return true;
  if (ctx.model.groups?.some((g) => g.entityIds.includes(memberId))) return true;
  return false;
}

function isUserDeletableMember(ctx: ValidationContext, member: StructuralMember): boolean {
  if (member.provenance.origin === "ifc-declared" || member.provenance.origin === "ifc-derived") return false;
  return !memberHasDedicatedDependencies(ctx, member.id);
}

export const geometryRules: readonly ValidationRule[] = [
  {
    id: "GEO-001",
    category: "geometry",
    titleKey: "rule.GEO-001.title",
    descriptionKey: "rule.GEO-001.desc",
    scope: "entity",
    applicableEntities: ["node"],
    applicableDimensions: ["0d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    isApplicable: (ctx) => ctx.model.nodes.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      const limit = ctx.tolerances.maxCoordinateAbsM;
      for (const node of ctx.model.nodes) {
        if (!ctx.isInScope([node.id])) continue;
        checked += 1;
        const pos = node.position as readonly number[] | undefined;
        const missingOrWrongLen = !Array.isArray(pos) || pos.length !== 3;
        const nonFinite = !missingOrWrongLen && !pos.every((c) => typeof c === "number" && Number.isFinite(c));
        const outOfRange = !missingOrWrongLen && !nonFinite && pos.some((c) => Math.abs(c) > limit);
        if (missingOrWrongLen || nonFinite || outOfRange) {
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-001",
              category: "geometry",
              severity: "error",
              entityKind: "node",
              entityDimension: "0d",
              entityIds: [node.id],
              properties: ["position"],
              evidence: {
                foundValue: missingOrWrongLen ? "missing" : pos.map(String).join(", "),
                expectedValue: `finite coordinates within ±${limit} m`,
                unit: "m",
                tolerance: limit,
              },
              messageKey: outOfRange ? "issue.GEO-001.range" : "issue.GEO-001",
              messageParams: { label: node.label },
              suggestionKey: "suggest.GEO-001",
              origin: provenanceToOrigin(node.provenance),
              discriminator: outOfRange ? "out-of-range" : "non-finite",
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "GEO-002",
    category: "geometry",
    titleKey: "rule.GEO-002.title",
    descriptionKey: "rule.GEO-002.desc",
    scope: "pair",
    applicableEntities: ["node"],
    applicableDimensions: ["0d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-001"],
    isApplicable: (ctx) => ctx.model.nodes.length >= 2,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const tol = ctx.tolerances.coincidentNodeM;
      const cellSize = Math.max(tol, 1e-8);
      const sortedNodes = [...ctx.model.nodes]
        .filter((n) => Array.isArray(n.position) && n.position.length === 3 && finiteVector(n.position))
        .sort((a, b) => a.id.localeCompare(b.id));

      const cells = new Map<string, typeof sortedNodes>();
      const reportedPairs = new Set<string>();

      for (const node of sortedNodes) {
        const cx = Math.floor(node.position[0] / cellSize);
        const cy = Math.floor(node.position[1] / cellSize);
        const cz = Math.floor(node.position[2] / cellSize);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              const bucket = cells.get(`${cx + dx},${cy + dy},${cz + dz}`);
              if (!bucket) continue;
              for (const other of bucket) {
                const dist = distance(node.position, other.position);
                if (dist > tol) continue;
                const pair = [other.id, node.id].sort();
                const pairKey = `${pair[0]}::${pair[1]}`;
                if (reportedPairs.has(pairKey)) continue;
                reportedPairs.add(pairKey);
                if (!ctx.isInScope(pair)) continue;
                issues.push(
                  createIssue(ctx, {
                    ruleId: "GEO-002",
                    category: "geometry",
                    severity: "warning",
                    entityKind: "node",
                    entityDimension: "0d",
                    entityIds: pair,
                    properties: ["position"],
                    evidence: {
                      foundValue: Number(dist.toPrecision(6)),
                      expectedValue: `> ${tol}`,
                      unit: "m",
                      tolerance: tol,
                      metrics: { distanceM: dist, autoMergeAllowed: false },
                    },
                    messageKey: "issue.GEO-002",
                    messageParams: { first: other.label, second: node.label, distance: dist.toExponential(2) },
                    suggestionKey: "suggest.GEO-002",
                    fixSafety: "engineering-decision",
                    origin: provenanceToOrigin(node.provenance),
                    discriminator: pairKey,
                  }),
                );
              }
            }
          }
        }
        const key = `${cx},${cy},${cz}`;
        let list = cells.get(key);
        if (!list) {
          list = [];
          cells.set(key, list);
        }
        if (list.length < 32) list.push(node);
      }
      return outcomeFromIssues(issues, sortedNodes.length);
    },
  },
  {
    id: "GEO-003",
    category: "geometry",
    titleKey: "rule.GEO-003.title",
    descriptionKey: "rule.GEO-003.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-002", "GEO-001"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      const tol = ctx.tolerances.zeroLengthMemberM;
      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        const start = ctx.nodesById.get(member.startNodeId);
        const end = ctx.nodesById.get(member.endNodeId);
        if (!start || !end || !finiteVector(start.position) || !finiteVector(end.position)) continue;
        checked += 1;
        const len = distance(start.position, end.position);
        const selfLoop = member.startNodeId === member.endNodeId;
        if (selfLoop || len <= tol) {
          const issueId = deterministicIssueId("GEO-003", [member.id], "zero-length");
          const canDeleteSafely = selfLoop && isUserDeletableMember(ctx, member);
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-003",
              category: "geometry",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["startNodeId", "endNodeId"],
              evidence: {
                foundValue: len,
                expectedValue: `> ${tol}`,
                unit: "m",
                tolerance: tol,
                metrics: { lengthM: len, selfLoop },
              },
              messageKey: selfLoop ? "issue.GEO-003.selfLoop" : "issue.GEO-003",
              messageParams: { label: member.label, length: len.toExponential(2) },
              suggestionKey: "suggest.GEO-003",
              fixSafety: canDeleteSafely ? "safe-deterministic" : "engineering-decision",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "zero-length",
              fix: canDeleteSafely
                ? {
                    id: deterministicFixId(issueId, "delete-degenerate-self-loop"),
                    issueId,
                    ruleId: "GEO-003",
                    safety: "safe-deterministic",
                    labelKey: "fix.GEO-003.label",
                    descriptionKey: "fix.GEO-003.desc",
                    modelFingerprint: ctx.modelFingerprint,
                    modelId: ctx.model.id,
                    commands: [{ type: "delete-member", id: member.id }],
                    preview: {
                      summaryKey: "fix.GEO-003.preview",
                      affectedEntityIds: [member.id],
                      changes: [`Delete degenerate zero-length self-loop member ${member.label}`],
                    },
                    preconditions: ["self-loop-member", "no-dependent-loads-releases-associations", "non-ifc-origin"],
                  }
                : undefined,
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "GEO-004",
    category: "geometry",
    titleKey: "rule.GEO-004.title",
    descriptionKey: "rule.GEO-004.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-003"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      const minZero = ctx.tolerances.zeroLengthMemberM;
      const warnThreshold = ctx.tolerances.shortMemberWarningM;
      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        const start = ctx.nodesById.get(member.startNodeId);
        const end = ctx.nodesById.get(member.endNodeId);
        if (!start || !end || !finiteVector(start.position) || !finiteVector(end.position)) continue;
        const len = distance(start.position, end.position);
        if (len <= minZero) continue;
        checked += 1;
        if (len < warnThreshold) {
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-004",
              category: "geometry",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["startNodeId", "endNodeId"],
              evidence: {
                foundValue: Number(len.toPrecision(5)),
                expectedValue: `>= ${warnThreshold}`,
                unit: "m",
                tolerance: warnThreshold,
                metrics: { lengthM: len, memberType: member.type },
              },
              messageKey: "issue.GEO-004",
              messageParams: { label: member.label, length: (len * 1000).toFixed(1) },
              suggestionKey: "suggest.GEO-004",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "short-member",
            }),
          );
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "GEO-005",
    category: "geometry",
    titleKey: "rule.GEO-005.title",
    descriptionKey: "rule.GEO-005.desc",
    scope: "pair",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-002"],
    isApplicable: (ctx) => ctx.model.members.length >= 2,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const sortedMembers = [...ctx.model.members].sort((a, b) => a.id.localeCompare(b.id));
      const groups = new Map<string, StructuralMember[]>();

      for (const member of sortedMembers) {
        if (member.startNodeId === member.endNodeId) continue;
        const key = [member.startNodeId, member.endNodeId].sort().join("::");
        let list = groups.get(key);
        if (!list) {
          list = [];
          groups.set(key, list);
        }
        list.push(member);
      }

      for (const list of groups.values()) {
        if (list.length < 2) continue;
        const primary = list[0];
        for (let i = 1; i < list.length; i++) {
          const dup = list[i];
          const pairIds = [primary.id, dup.id].sort();
          if (!ctx.isInScope(pairIds)) continue;
          const inverted = primary.startNodeId === dup.endNodeId && primary.endNodeId === dup.startNodeId;
          const sameProperties =
            primary.type === dup.type &&
            primary.sectionId === dup.sectionId &&
            primary.materialId === dup.materialId &&
            (primary.sectionRotationRad ?? 0) === (dup.sectionRotationRad ?? 0) &&
            Boolean(primary.sectionReflected) === Boolean(dup.sectionReflected) &&
            JSON.stringify(primary.endOffsetsM ?? null) === JSON.stringify(dup.endOffsetsM ?? null);

          const issueId = deterministicIssueId("GEO-005", pairIds, inverted ? "inverted" : "same-dir");
          const safeDelete = sameProperties && !inverted && isUserDeletableMember(ctx, dup);

          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-005",
              category: "geometry",
              severity: sameProperties ? "warning" : "info",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: pairIds,
              properties: ["startNodeId", "endNodeId"],
              evidence: {
                foundValue: inverted ? "inverted-duplicate" : "coincident-duplicate",
                metrics: { inverted, sameProperties },
                details: [primary.label, dup.label],
              },
              messageKey: inverted ? "issue.GEO-005.inverted" : "issue.GEO-005",
              messageParams: { first: primary.label, second: dup.label },
              suggestionKey: "suggest.GEO-005",
              fixSafety: safeDelete ? "safe-deterministic" : "engineering-decision",
              origin: provenanceToOrigin(dup.provenance),
              discriminator: inverted ? "inverted" : "same-dir",
              fix: safeDelete
                ? {
                    id: deterministicFixId(issueId, "remove-exact-duplicate-member"),
                    issueId,
                    ruleId: "GEO-005",
                    safety: "safe-deterministic",
                    labelKey: "fix.GEO-005.label",
                    descriptionKey: "fix.GEO-005.desc",
                    modelFingerprint: ctx.modelFingerprint,
                    modelId: ctx.model.id,
                    commands: [{ type: "delete-member", id: dup.id }],
                    preview: {
                      summaryKey: "fix.GEO-005.preview",
                      affectedEntityIds: [dup.id],
                      changes: [`Delete exact duplicate member ${dup.label} (identical to ${primary.label})`],
                    },
                    preconditions: ["identical-endpoints-and-properties", "no-dependent-loads-releases-associations", "non-ifc-origin"],
                  }
                : undefined,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, sortedMembers.length);
    },
  },
  {
    id: "GEO-006",
    category: "geometry",
    titleKey: "rule.GEO-006.title",
    descriptionKey: "rule.GEO-006.desc",
    scope: "pair",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-003", "GEO-005"],
    isApplicable: (ctx) => ctx.model.members.length >= 2,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const segments = buildValidSegments(ctx);
      const tol = ctx.tolerances.overlapDistanceM;
      const pairs = computeBroadPhasePairs(segments, tol);

      for (const [a, b] of pairs) {
        const pairIds = [a.member.id, b.member.id].sort();
        if (!ctx.isInScope(pairIds)) continue;
        // Skip exact endpoint duplicates already handled by GEO-005
        const sameEndpoints =
          (a.member.startNodeId === b.member.startNodeId && a.member.endNodeId === b.member.endNodeId) ||
          (a.member.startNodeId === b.member.endNodeId && a.member.endNodeId === b.member.startNodeId);
        if (sameEndpoints) continue;

        const parallelCross = magnitude(cross(a.dir, b.dir));
        if (parallelCross > ctx.tolerances.angularToleranceRad) continue;

        // Check collinearity distance from B endpoints to line A
        const lineDistStart = magnitude(cross(subtract(b.start, a.start), a.dir));
        const lineDistEnd = magnitude(cross(subtract(b.end, a.start), a.dir));
        if (lineDistStart > tol || lineDistEnd > tol) continue;

        // Project B onto A's scalar parameter [0, a.lengthM]
        const s0 = dot(subtract(b.start, a.start), a.dir);
        const s1 = dot(subtract(b.end, a.start), a.dir);
        const overlapMin = Math.max(0, Math.min(s0, s1));
        const overlapMax = Math.min(a.lengthM, Math.max(s0, s1));
        const overlapLen = overlapMax - overlapMin;

        if (overlapLen > tol) {
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-006",
              category: "geometry",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: pairIds,
              properties: ["startNodeId", "endNodeId"],
              evidence: {
                foundValue: Number(overlapLen.toPrecision(5)),
                expectedValue: 0,
                unit: "m",
                tolerance: tol,
                metrics: { overlapLengthM: overlapLen },
              },
              messageKey: "issue.GEO-006",
              messageParams: { first: a.member.label, second: b.member.label, length: overlapLen.toFixed(3) },
              suggestionKey: "suggest.GEO-006",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(a.member.provenance),
              discriminator: "overlap",
            }),
          );
        }
      }
      return outcomeFromIssues(issues, segments.length);
    },
  },
  {
    id: "GEO-007",
    category: "geometry",
    titleKey: "rule.GEO-007.title",
    descriptionKey: "rule.GEO-007.desc",
    scope: "pair",
    applicableEntities: ["member", "node"],
    applicableDimensions: ["0d", "1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-003", "GEO-006"],
    isApplicable: (ctx) => ctx.model.members.length >= 2 || (ctx.model.members.length >= 1 && ctx.model.nodes.length >= 3),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const segments = buildValidSegments(ctx);
      const tol = ctx.tolerances.intersectionDistanceM;
      const pairs = computeBroadPhasePairs(segments, tol);

      // 1. Member-member non-nodal 3D crossing (distinct non-shared endpoints)
      for (const [a, b] of pairs) {
        const pairIds = [a.member.id, b.member.id].sort();
        if (!ctx.isInScope(pairIds)) continue;
        const sharesNode =
          a.member.startNodeId === b.member.startNodeId ||
          a.member.startNodeId === b.member.endNodeId ||
          a.member.endNodeId === b.member.startNodeId ||
          a.member.endNodeId === b.member.endNodeId;
        if (sharesNode) continue;

        const closest = segmentSegmentClosestPoints(a.start, a.end, b.start, b.end, tol);
        if (closest.parallel || !closest.intersects || closest.separationM > tol) continue;

        // Ensure intersection is strictly interior to at least one member (not merely touching coincident endpoints already covered by GEO-002)
        const distAEnds = Math.min(distance(closest.pointOnA, a.start), distance(closest.pointOnA, a.end));
        const distBEnds = Math.min(distance(closest.pointOnB, b.start), distance(closest.pointOnB, b.end));
        if (distAEnds <= tol && distBEnds <= tol) continue;

        issues.push(
          createIssue(ctx, {
            ruleId: "GEO-007",
            category: "geometry",
            severity: "warning",
            entityKind: "member",
            entityDimension: "1d",
            entityIds: pairIds,
            properties: ["startNodeId", "endNodeId"],
            evidence: {
              foundValue: Number(closest.separationM.toPrecision(5)),
              unit: "m",
              tolerance: tol,
              metrics: {
                separationM: closest.separationM,
                tA: Number(closest.tA.toFixed(4)),
                tB: Number(closest.tB.toFixed(4)),
              },
            },
            messageKey: "issue.GEO-007.crossing",
            messageParams: { first: a.member.label, second: b.member.label },
            suggestionKey: "suggest.GEO-007",
            fixSafety: "engineering-decision",
            origin: provenanceToOrigin(a.member.provenance),
            discriminator: "crossing",
          }),
        );
      }

      // 2. Node lying strictly on the interior of a member without being connected (T-junction)
      if (segments.length > 0 && ctx.model.nodes.length > 0) {
        const lengths = segments.map((s) => s.lengthM).sort((a, b) => a - b);
        const cellSize = Math.max(lengths[Math.floor(lengths.length / 2)] ?? 1, tol * 10, 0.25);
        const nodeBuckets = new Map<string, { id: string; label: string; position: Vector; origin: ReturnType<typeof provenanceToOrigin> }[]>();
        for (const node of ctx.model.nodes) {
          if (!finiteVector(node.position)) continue;
          const key = `${Math.floor(node.position[0] / cellSize)},${Math.floor(node.position[1] / cellSize)},${Math.floor(node.position[2] / cellSize)}`;
          let list = nodeBuckets.get(key);
          if (!list) {
            list = [];
            nodeBuckets.set(key, list);
          }
          list.push({ id: node.id, label: node.label, position: node.position, origin: provenanceToOrigin(node.provenance) });
        }

        for (const seg of segments) {
          const x0 = Math.floor((seg.minX - tol) / cellSize);
          const x1 = Math.floor((seg.maxX + tol) / cellSize);
          const y0 = Math.floor((seg.minY - tol) / cellSize);
          const y1 = Math.floor((seg.maxY + tol) / cellSize);
          const z0 = Math.floor((seg.minZ - tol) / cellSize);
          const z1 = Math.floor((seg.maxZ + tol) / cellSize);
          if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 256) continue;
          for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
              for (let z = z0; z <= z1; z++) {
                const candidates = nodeBuckets.get(`${x},${y},${z}`);
                if (!candidates) continue;
                for (const node of candidates) {
                  if (node.id === seg.member.startNodeId || node.id === seg.member.endNodeId) continue;
                  const proj = projectPointOnSegment(node.position, seg.start, seg.end);
                  if (proj.distanceM > tol) continue;
                  const distEnds = Math.min(distance(node.position, seg.start), distance(node.position, seg.end));
                  if (distEnds <= tol) continue;
                  const ids = [seg.member.id, node.id].sort();
                  if (!ctx.isInScope(ids)) continue;
                  issues.push(
                    createIssue(ctx, {
                      ruleId: "GEO-007",
                      category: "geometry",
                      severity: "warning",
                      entityKind: "member",
                      entityDimension: "1d",
                      entityIds: ids,
                      properties: ["startNodeId", "endNodeId"],
                      evidence: {
                        foundValue: Number(proj.distanceM.toPrecision(5)),
                        unit: "m",
                        tolerance: tol,
                        metrics: { distanceM: proj.distanceM, parameterT: Number(proj.clampedT.toFixed(4)) },
                      },
                      messageKey: "issue.GEO-007.nodeOnMember",
                      messageParams: { node: node.label, member: seg.member.label },
                      suggestionKey: "suggest.GEO-007",
                      fixSafety: "engineering-decision",
                      origin: node.origin,
                      discriminator: "node-on-member",
                    }),
                  );
                }
              }
            }
          }
        }
      }

      return outcomeFromIssues(issues, segments.length);
    },
  },
  {
    id: "GEO-008",
    category: "geometry",
    titleKey: "rule.GEO-008.title",
    descriptionKey: "rule.GEO-008.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["GEO-003"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      const eps = ctx.tolerances.angularToleranceRad;

      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        const start = ctx.nodesById.get(member.startNodeId);
        const end = ctx.nodesById.get(member.endNodeId);
        if (!start || !end || !finiteVector(start.position) || !finiteVector(end.position)) continue;
        const len = distance(start.position, end.position);
        if (len <= ctx.tolerances.zeroLengthMemberM) continue;
        checked += 1;

        const invalidRoll = member.rollRad !== undefined && !Number.isFinite(member.rollRad);
        const invalidRefZ = member.referenceZ !== undefined && (!finiteVector(member.referenceZ) || magnitude(member.referenceZ) <= ctx.tolerances.numericEpsilon);
        const geom = memberGeometry(start.position, end.position, member.referenceZ, member.rollRad, ctx.tolerances.zeroLengthMemberM);
        const frame = geom.frame;

        if (invalidRoll || invalidRefZ || !frame) {
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-008",
              category: "geometry",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: [
                ...(invalidRoll ? ["rollRad"] : []),
                ...(invalidRefZ ? ["referenceZ"] : []),
                ...(!frame ? ["frame"] : []),
              ],
              evidence: { foundValue: "invalid-frame", expectedValue: "right-handed orthonormal frame" },
              messageKey: "issue.GEO-008.invalid",
              messageParams: { label: member.label },
              suggestionKey: "suggest.GEO-008",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "invalid-frame",
            }),
          );
          continue;
        }

        // Verify orthonormality, right-handedness, and alignment with longitudinal axis
        const axis = normalized(subtract(end.position, start.position))!;
        const normErr = Math.max(
          Math.abs(magnitude(frame.x) - 1),
          Math.abs(magnitude(frame.y) - 1),
          Math.abs(magnitude(frame.z) - 1),
        );
        const orthoErr = Math.max(
          Math.abs(dot(frame.x, frame.y)),
          Math.abs(dot(frame.y, frame.z)),
          Math.abs(dot(frame.z, frame.x)),
        );
        const det = dot(cross(frame.x, frame.y), frame.z);
        const axisDot = dot(frame.x, axis);

        if (normErr > eps || orthoErr > eps || Math.abs(det - 1) > eps || Math.abs(axisDot - 1) > eps) {
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-008",
              category: "geometry",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["frame"],
              evidence: {
                foundValue: `det=${det.toFixed(6)}, ortho=${orthoErr.toExponential(2)}`,
                expectedValue: "det=+1, ortho=0, unit axes",
                metrics: { normErr, orthoErr, det, axisDot },
              },
              messageKey: "issue.GEO-008.invalid",
              messageParams: { label: member.label },
              suggestionKey: "suggest.GEO-008",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "orthonormality",
            }),
          );
        } else if (geom.rejectedReference) {
          issues.push(
            createIssue(ctx, {
              ruleId: "GEO-008",
              category: "geometry",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["referenceZ"],
              evidence: {
                foundValue: member.referenceZ?.join(", ") ?? "collinear",
                expectedValue: "non-collinear referenceZ vector",
              },
              messageKey: "issue.GEO-008.rejectedRef",
              messageParams: { label: member.label },
              suggestionKey: "suggest.GEO-008",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "rejected-refz",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "GEO-009",
    category: "geometry",
    titleKey: "rule.GEO-009.title",
    descriptionKey: "rule.GEO-009.desc",
    scope: "model",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-008"],
    isApplicable: (ctx) => Boolean(ctx.physicalReferences && ctx.physicalReferences.length > 0 && ctx.model.members.length > 0),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const discrepancies = inspectDiscrepancies(
        ctx.model,
        ctx.physicalReferences ?? [],
        ctx.tolerances.physicalAxisDeviationM,
        ctx.project.models,
      );

      for (const item of discrepancies) {
        if (item.category !== "geometric-axis-deviation" && item.category !== "orientation-mismatch" && item.category !== "eccentricity-blocked") {
          continue;
        }
        const entityId = item.analyticalId ?? ctx.model.id;
        if (!ctx.isInScope([entityId])) continue;
        if (item.status === "not-evaluated") continue;

        const member = item.analyticalId ? ctx.membersById.get(item.analyticalId) : undefined;
        // Distinguish declared intentional endOffsets from unjustified axis deviation
        const hasDeclaredOffsets = Boolean(member?.endOffsetsM && item.category === "geometric-axis-deviation");
        const severity = item.category === "eccentricity-blocked" ? "warning" : hasDeclaredOffsets ? "info" : "warning";

        issues.push(
          createIssue(ctx, {
            ruleId: "GEO-009",
            category: "geometry",
            severity,
            entityKind: member ? "member" : "model",
            entityDimension: member ? "1d" : "global",
            entityIds: [entityId],
            properties: item.category === "eccentricity-blocked" ? ["endOffsetsM"] : ["physicalAssociations"],
            evidence: {
              foundValue: item.value,
              unit: item.unit,
              tolerance: item.tolerance,
              metrics: { discrepancyCategory: item.category, hasDeclaredOffsets },
              details: item.evidence,
            },
            messageKey: hasDeclaredOffsets ? "issue.GEO-009.intentionalOffset" : `issue.GEO-009.${item.category}`,
            messageParams: {
              label: member?.label ?? entityId,
              value: item.value !== undefined ? item.value.toFixed(4) : "",
              unit: item.unit ?? "",
            },
            suggestionKey: "suggest.GEO-009",
            origin: "ifc",
            discriminator: item.id,
          }),
        );
      }

      return outcomeFromIssues(issues, ctx.model.members.length);
    },
  },
  {
    id: "GEO-010",
    category: "geometry",
    titleKey: "rule.GEO-010.title",
    descriptionKey: "rule.GEO-010.desc",
    scope: "model",
    applicableEntities: ["model", "member"],
    applicableDimensions: ["1d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["GEO-003"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      const segments = buildValidSegments(ctx);
      if (segments.length === 0) return outcomeFromIssues([], 0);
      const lengths = segments.map((s) => s.lengthM).sort((a, b) => a - b);
      const median = lengths[Math.floor(lengths.length / 2)];
      const minLen = lengths[0];
      const maxLen = lengths[lengths.length - 1];

      if (median < ctx.tolerances.scaleSuspiciousMinMemberM) {
        issues.push(
          createIssue(ctx, {
            ruleId: "GEO-010",
            category: "geometry",
            severity: "warning",
            entityKind: "model",
            entityDimension: "global",
            entityIds: [ctx.model.id],
            properties: ["nodes", "members"],
            evidence: {
              foundValue: Number(median.toPrecision(4)),
              expectedValue: `>= ${ctx.tolerances.scaleSuspiciousMinMemberM}`,
              unit: "m",
              metrics: { medianLengthM: median, minLengthM: minLen, maxLengthM: maxLen },
            },
            messageKey: "issue.GEO-010.tooSmall",
            messageParams: { median: median.toExponential(2) },
            suggestionKey: "suggest.GEO-010",
            origin: provenanceToOrigin(ctx.model.provenance),
            discriminator: "scale-too-small",
          }),
        );
      } else if (median > ctx.tolerances.scaleSuspiciousMaxMemberM) {
        issues.push(
          createIssue(ctx, {
            ruleId: "GEO-010",
            category: "geometry",
            severity: "warning",
            entityKind: "model",
            entityDimension: "global",
            entityIds: [ctx.model.id],
            properties: ["nodes", "members"],
            evidence: {
              foundValue: Number(median.toPrecision(4)),
              expectedValue: `<= ${ctx.tolerances.scaleSuspiciousMaxMemberM}`,
              unit: "m",
              metrics: { medianLengthM: median, minLengthM: minLen, maxLengthM: maxLen },
            },
            messageKey: "issue.GEO-010.tooLarge",
            messageParams: { median: median.toFixed(1) },
            suggestionKey: "suggest.GEO-010",
            origin: provenanceToOrigin(ctx.model.provenance),
            discriminator: "scale-too-large",
          }),
        );
      }

      return outcomeFromIssues(issues, segments.length);
    },
  },
];
