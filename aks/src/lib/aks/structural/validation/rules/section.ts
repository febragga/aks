import { createIssue, outcomeFromIssues } from "../context.ts";
import { deterministicFixId, deterministicIssueId, provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

const axialOnlyTypes = new Set(["truss", "cable"]);

export const sectionRules: readonly ValidationRule[] = [
  {
    id: "SEC-001",
    category: "section",
    titleKey: "rule.SEC-001.title",
    descriptionKey: "rule.SEC-001.desc",
    scope: "entity",
    applicableEntities: ["section"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.sections.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const section of ctx.model.sections) {
        if (!ctx.isInScope([section.id])) continue;
        checked += 1;
        const evaluation = ctx.sectionEvaluations.get(section.id);
        if (!evaluation) continue;

        if (evaluation.status === "invalid") {
          const isDxf = section.category === "custom" && Boolean(section.customImport);
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-001",
              category: "section",
              severity: "error",
              entityKind: "section",
              entityDimension: "1d",
              entityIds: [section.id],
              properties: isDxf ? ["geometry", "customImport"] : ["definition", "geometry"],
              evidence: {
                foundValue: evaluation.issue,
                expectedValue: "closed non-self-intersecting section geometry with positive net area",
                metrics: { status: evaluation.status, issue: evaluation.issue, isDxf },
                details: evaluation.field ? [evaluation.issue, evaluation.field] : [evaluation.issue],
              },
              messageKey: isDxf ? "issue.SEC-001.dxf" : "issue.SEC-001",
              messageParams: { label: section.label, detail: evaluation.issue },
              suggestionKey: "suggest.SEC-001",
              origin: provenanceToOrigin(section.provenance),
              discriminator: evaluation.issue,
            }),
          );
        } else if (evaluation.status === "unsupported" || evaluation.status === "incomplete") {
          const hasDeclaredArea = typeof section.properties?.areaM2 === "number" && Number.isFinite(section.properties.areaM2) && section.properties.areaM2 > 0;
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-001",
              category: "section",
              severity: hasDeclaredArea ? "info" : "warning",
              entityKind: "section",
              entityDimension: "1d",
              entityIds: [section.id],
              properties: ["definition", "geometry"],
              evidence: {
                foundValue: evaluation.issue,
                metrics: { status: evaluation.status, hasDeclaredArea },
              },
              messageKey: "issue.SEC-001.incomplete",
              messageParams: { label: section.label, detail: evaluation.issue },
              suggestionKey: "suggest.SEC-001",
              origin: provenanceToOrigin(section.provenance),
              discriminator: evaluation.status,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "SEC-002",
    category: "section",
    titleKey: "rule.SEC-002.title",
    descriptionKey: "rule.SEC-002.desc",
    scope: "entity",
    applicableEntities: ["section"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["SEC-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.sections.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      const detRelTol = ctx.tolerances.inertiaDeterminantRelTol;

      for (const section of ctx.model.sections) {
        if (!ctx.isInScope([section.id])) continue;
        const evaluation = ctx.sectionEvaluations.get(section.id);
        const calc = evaluation && (evaluation.status === "valid" || evaluation.status === "partial") ? evaluation.calculated : undefined;
        const area = calc?.area.value ?? section.properties?.areaM2;
        const iy = calc?.iy.value ?? section.properties?.iyM4;
        const iz = calc?.iz.value ?? section.properties?.izM4;
        const iyz = calc?.iyz.value ?? section.properties?.iyzM4 ?? 0;

        if (area === undefined && iy === undefined && iz === undefined) continue;
        checked += 1;

        if (area !== undefined && (!Number.isFinite(area) || area <= 0)) {
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-002",
              category: "section",
              severity: "error",
              entityKind: "section",
              entityDimension: "1d",
              entityIds: [section.id],
              properties: ["properties.areaM2"],
              evidence: { foundValue: area, expectedValue: "> 0", unit: "m^2" },
              messageKey: "issue.SEC-002.area",
              messageParams: { label: section.label },
              suggestionKey: "suggest.SEC-002",
              origin: provenanceToOrigin(section.provenance),
              discriminator: "area",
            }),
          );
        }

        // Inertia tensor positive-definiteness: Iy > 0, Iz > 0, and Iy * Iz - Iyz^2 > 0
        if (iy !== undefined || iz !== undefined) {
          const invalidMoments =
            (iy !== undefined && (!Number.isFinite(iy) || iy <= 0)) ||
            (iz !== undefined && (!Number.isFinite(iz) || iz <= 0)) ||
            !Number.isFinite(iyz);
          if (invalidMoments) {
            issues.push(
              createIssue(ctx, {
                ruleId: "SEC-002",
                category: "section",
                severity: "error",
                entityKind: "section",
                entityDimension: "1d",
                entityIds: [section.id],
                properties: ["properties.iyM4", "properties.izM4", "properties.iyzM4"],
                evidence: {
                  foundValue: `Iy=${String(iy)}, Iz=${String(iz)}, Iyz=${String(iyz)}`,
                  expectedValue: "Iy > 0, Iz > 0, finite Iyz",
                  unit: "m^4",
                },
                messageKey: "issue.SEC-002.inertia",
                messageParams: { label: section.label },
                suggestionKey: "suggest.SEC-002",
                origin: provenanceToOrigin(section.provenance),
                discriminator: "inertia-positive",
              }),
            );
          } else if (iy !== undefined && iz !== undefined) {
            const det = iy * iz - iyz * iyz;
            const scale = iy * iz;
            if (!Number.isFinite(det) || det <= detRelTol * scale) {
              issues.push(
                createIssue(ctx, {
                  ruleId: "SEC-002",
                  category: "section",
                  severity: "error",
                  entityKind: "section",
                  entityDimension: "1d",
                  entityIds: [section.id],
                  properties: ["properties.iyM4", "properties.izM4", "properties.iyzM4"],
                  evidence: {
                    foundValue: Number(det.toExponential(4)),
                    expectedValue: `> ${(detRelTol * scale).toExponential(2)}`,
                    unit: "m^8",
                    metrics: { iyM4: iy, izM4: iz, iyzM4: iyz, determinant: det },
                  },
                  messageKey: "issue.SEC-002.tensor",
                  messageParams: { label: section.label },
                  suggestionKey: "suggest.SEC-002",
                  origin: provenanceToOrigin(section.provenance),
                  discriminator: "inertia-tensor",
                }),
              );
            }
          }
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "SEC-003",
    category: "section",
    titleKey: "rule.SEC-003.title",
    descriptionKey: "rule.SEC-003.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-003"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        if (member.type === "rigid-link" || member.type === "spring") continue;
        checked += 1;
        if (!member.sectionId) {
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-003",
              category: "section",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["sectionId"],
              evidence: { foundValue: "unassigned", expectedValue: "assigned StructuralSection" },
              messageKey: "issue.SEC-003",
              messageParams: { label: member.label },
              suggestionKey: "suggest.SEC-003",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "missing-section",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "SEC-004",
    category: "section",
    titleKey: "rule.SEC-004.title",
    descriptionKey: "rule.SEC-004.desc",
    scope: "entity",
    applicableEntities: ["member", "section"],
    applicableDimensions: ["1d"],
    defaultSeverity: "info",
    mandatory: false,
    dependencies: ["SEC-002", "SEC-003"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.members.some((m) => Boolean(m.sectionId && ctx.sectionsById.has(m.sectionId))),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        if (!member.sectionId) continue;
        const section = ctx.sectionsById.get(member.sectionId);
        if (!section) continue;
        const evaluation = ctx.sectionEvaluations.get(section.id);
        const calc = evaluation && (evaluation.status === "valid" || evaluation.status === "partial") ? evaluation.calculated : undefined;
        const axialOnly = ctx.profile === "axial-truss" || axialOnlyTypes.has(member.type);

        // Axial-only formulation requires Area only — never invalidate for missing bending/torsion!
        if (axialOnly) {
          checked += 1;
          const area = calc?.area.value ?? section.properties?.areaM2;
          if (area === undefined || area === null || area <= 0) {
            issues.push(
              createIssue(ctx, {
                ruleId: "SEC-004",
                category: "section",
                severity: "error",
                entityKind: "member",
                entityDimension: "1d",
                entityIds: [member.id],
                properties: ["sectionId", "properties.areaM2"],
                evidence: { foundValue: "missing-area", expectedValue: "A > 0 for axial member" },
                messageKey: "issue.SEC-004.axialArea",
                messageParams: { label: member.label, section: section.label },
                suggestionKey: "suggest.SEC-004",
                origin: provenanceToOrigin(section.provenance),
                discriminator: "axial-area",
              }),
            );
          }
          continue;
        }

        if (member.type === "rigid-link" || member.type === "spring") continue;
        checked += 1;
        const torsion = calc?.torsion.value ?? section.properties?.torsionM4;
        if (torsion === undefined || torsion === null) {
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-004",
              category: "section",
              severity: "info",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["sectionId", "properties.torsionM4"],
              evidence: {
                foundValue: "unavailable",
                expectedValue: "J > 0 for 3D frame torsion",
                metrics: { memberType: member.type, sectionCategory: section.category },
              },
              messageKey: "issue.SEC-004.torsion",
              messageParams: { label: member.label, section: section.label },
              suggestionKey: "suggest.SEC-004",
              origin: provenanceToOrigin(section.provenance),
              discriminator: "missing-torsion",
            }),
          );
        } else if (!Number.isFinite(torsion) || torsion <= 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-004",
              category: "section",
              severity: "error",
              entityKind: "section",
              entityDimension: "1d",
              entityIds: [section.id],
              properties: ["properties.torsionM4"],
              evidence: { foundValue: torsion, expectedValue: "> 0", unit: "m^4" },
              messageKey: "issue.SEC-004.invalidTorsion",
              messageParams: { label: section.label },
              suggestionKey: "suggest.SEC-004",
              origin: provenanceToOrigin(section.provenance),
              discriminator: "invalid-torsion",
            }),
          );
        }

        for (const [prop, val] of [
          ["properties.shearAreaYM2", section.properties?.shearAreaYM2],
          ["properties.shearAreaZM2", section.properties?.shearAreaZM2],
        ] as const) {
          if (val !== undefined && (!Number.isFinite(val) || val <= 0)) {
            issues.push(
              createIssue(ctx, {
                ruleId: "SEC-004",
                category: "section",
                severity: "error",
                entityKind: "section",
                entityDimension: "1d",
                entityIds: [section.id],
                properties: [prop],
                evidence: { foundValue: val, expectedValue: "> 0", unit: "m^2" },
                messageKey: "issue.SEC-004.invalidShearArea",
                messageParams: { label: section.label, property: prop },
                suggestionKey: "suggest.SEC-004",
                origin: provenanceToOrigin(section.provenance),
                discriminator: prop,
              }),
            );
          }
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "SEC-005",
    category: "section",
    titleKey: "rule.SEC-005.title",
    descriptionKey: "rule.SEC-005.desc",
    scope: "entity",
    applicableEntities: ["member", "section"],
    applicableDimensions: ["1d"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-003"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.members.length > 0 || ctx.model.sections.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        checked += 1;
        if (member.sectionRotationRad !== undefined && !Number.isFinite(member.sectionRotationRad)) {
          const issueId = deterministicIssueId("SEC-005", [member.id], "member-rotation");
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-005",
              category: "section",
              severity: "error",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["sectionRotationRad"],
              evidence: { foundValue: String(member.sectionRotationRad), expectedValue: "finite angle (rad)", unit: "rad" },
              messageKey: "issue.SEC-005.member",
              messageParams: { label: member.label },
              suggestionKey: "suggest.SEC-005",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "member-rotation",
              fix: {
                id: deterministicFixId(issueId, "reset-section-rotation"),
                issueId,
                ruleId: "SEC-005",
                safety: "safe-deterministic",
                labelKey: "fix.SEC-005.label",
                descriptionKey: "fix.SEC-005.desc",
                modelFingerprint: ctx.modelFingerprint,
                modelId: ctx.model.id,
                commands: [{ type: "rotate-section", memberIds: [member.id], radians: 0 }],
                preview: {
                  summaryKey: "fix.SEC-005.preview",
                  affectedEntityIds: [member.id],
                  changes: [`Reset invalid sectionRotationRad to 0 rad on member ${member.label}`],
                },
                preconditions: ["non-finite-section-rotation"],
              },
            }),
          );
        }
      }

      for (const section of ctx.model.sections) {
        if (!ctx.isInScope([section.id])) continue;
        checked += 1;
        if (section.placement && (!Number.isFinite(section.placement.rotationRad) || !section.placement.originM.every(Number.isFinite))) {
          issues.push(
            createIssue(ctx, {
              ruleId: "SEC-005",
              category: "section",
              severity: "error",
              entityKind: "section",
              entityDimension: "1d",
              entityIds: [section.id],
              properties: ["placement"],
              evidence: { foundValue: "non-finite placement", expectedValue: "finite placement origin and rotation" },
              messageKey: "issue.SEC-005.section",
              messageParams: { label: section.label },
              suggestionKey: "suggest.SEC-005",
              origin: provenanceToOrigin(section.provenance),
              discriminator: "section-placement",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "SEC-006",
    category: "section",
    titleKey: "rule.SEC-006.title",
    descriptionKey: "rule.SEC-006.desc",
    scope: "entity",
    applicableEntities: ["section"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["SEC-002"],
    profiles: ["standard-3d-frame", "full-audit"],
    isApplicable: (ctx) => ctx.model.sections.some((s) => Boolean(s.properties && (s.definition || s.geometry))),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;
      for (const section of ctx.model.sections) {
        if (!ctx.isInScope([section.id])) continue;
        if (!section.properties) continue;
        const evaluation = ctx.sectionEvaluations.get(section.id);
        if (!evaluation || (evaluation.status !== "valid" && evaluation.status !== "partial")) continue;
        checked += 1;

        const pairs: readonly [string, number | undefined, number | null][] = [
          ["areaM2", section.properties.areaM2, evaluation.calculated.area.value],
          ["iyM4", section.properties.iyM4, evaluation.calculated.iy.value],
          ["izM4", section.properties.izM4, evaluation.calculated.iz.value],
        ];
        for (const [prop, declaredVal, calcVal] of pairs) {
          if (declaredVal === undefined || calcVal === null || !Number.isFinite(declaredVal) || calcVal <= 0) continue;
          const relDiff = Math.abs(declaredVal - calcVal) / calcVal;
          if (relDiff > 0.05) {
            issues.push(
              createIssue(ctx, {
                ruleId: "SEC-006",
                category: "section",
                severity: "warning",
                entityKind: "section",
                entityDimension: "1d",
                entityIds: [section.id],
                properties: [`properties.${prop}`],
                evidence: {
                  foundValue: declaredVal,
                  expectedValue: Number(calcVal.toPrecision(6)),
                  tolerance: 0.05,
                  metrics: { relativeDifference: relDiff },
                },
                messageKey: "issue.SEC-006",
                messageParams: { label: section.label, property: prop, pct: (relDiff * 100).toFixed(1) },
                suggestionKey: "suggest.SEC-006",
                origin: provenanceToOrigin(section.provenance),
                discriminator: prop,
              }),
            );
          }
        }
      }
      return outcomeFromIssues(issues, checked);
    },
  },
];
