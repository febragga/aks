import { createIssue, outcomeFromIssues } from "../context.ts";
import { provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationIssue, ValidationRule } from "../types.ts";

export const materialRules: readonly ValidationRule[] = [
  {
    id: "MAT-001",
    category: "material",
    titleKey: "rule.MAT-001.title",
    descriptionKey: "rule.MAT-001.desc",
    scope: "entity",
    applicableEntities: ["material"],
    applicableDimensions: ["1d", "2d", "global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.materials.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const material of ctx.model.materials) {
        if (!ctx.isInScope([material.id])) continue;
        checked += 1;
        const evaluation = ctx.materialEvaluations.get(material.id);
        if (!evaluation) continue;

        for (const item of evaluation.issues) {
          if (item.code !== "invalid-material-properties" && item.code !== "material-numerical-range" && item.code !== "unusual-material-range") {
            continue;
          }
          if (item.property === "densityKgM3" || item.property === "unitWeightNPerM3" || item.property === "ultimatePa" || item.property === "yieldPa") {
            continue; // Covered explicitly by MAT-004
          }
          issues.push(
            createIssue(ctx, {
              ruleId: "MAT-001",
              category: "material",
              severity: item.severity,
              entityKind: "material",
              entityDimension: "global",
              entityIds: [material.id],
              properties: item.property ? [`elastic.${item.property}`] : ["elastic"],
              evidence: {
                foundValue: item.property ? evaluation.declared[item.property] : "out-of-range",
                expectedValue: item.property === "poisson" ? "-1 < ν < 0.5" : "> 0 finite SI",
                metrics: { code: item.code },
              },
              messageKey: item.code === "unusual-material-range" ? "issue.MAT-001.unusual" : "issue.MAT-001",
              messageParams: { label: material.label, property: item.property ?? "elastic" },
              suggestionKey: "suggest.MAT-001",
              origin: provenanceToOrigin(material.provenance),
              discriminator: `${item.code}:${item.property ?? "elastic"}`,
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "MAT-002",
    category: "material",
    titleKey: "rule.MAT-002.title",
    descriptionKey: "rule.MAT-002.desc",
    scope: "entity",
    applicableEntities: ["material"],
    applicableDimensions: ["1d", "2d", "global"],
    defaultSeverity: "warning",
    mandatory: true,
    dependencies: ["MAT-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.materials.some((m) => m.constitutiveModel === "linear-isotropic" && !m.composition),
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const material of ctx.model.materials) {
        if (!ctx.isInScope([material.id])) continue;
        // Never apply isotropic E-G-nu identity to orthotropic, anisotropic, or composite materials!
        if (material.constitutiveModel !== "linear-isotropic" || material.composition) continue;
        const evaluation = ctx.materialEvaluations.get(material.id);
        if (!evaluation) continue;
        checked += 1;

        for (const item of evaluation.issues) {
          if (item.code !== "inconsistent-material-constants") continue;
          if (item.property === "unitWeightNPerM3" || item.property === "densityKgM3") continue;
          const e = evaluation.declared.ePa;
          const nu = evaluation.declared.poisson;
          const expectedG = e !== undefined && nu !== undefined && 1 + nu > 0 ? e / (2 * (1 + nu)) : undefined;
          issues.push(
            createIssue(ctx, {
              ruleId: "MAT-002",
              category: "material",
              severity: item.severity,
              entityKind: "material",
              entityDimension: "global",
              entityIds: [material.id],
              properties: [item.property ? `elastic.${item.property}` : "elastic"],
              evidence: {
                foundValue: item.property ? evaluation.declared[item.property] : "conflict",
                expectedValue: item.property === "gPa" && expectedG !== undefined ? Number(expectedG.toPrecision(6)) : "G = E / [2(1 + ν)]",
                tolerance: item.severity === "error" ? ctx.tolerances.elasticWarningRelTol : ctx.tolerances.elasticInfoRelTol,
                metrics: {
                  ...(item.relativeDifference !== undefined ? { relativeDifference: item.relativeDifference } : {}),
                },
              },
              messageKey: "issue.MAT-002",
              messageParams: {
                label: material.label,
                property: item.property ?? "G",
                pct: item.relativeDifference !== undefined ? (item.relativeDifference * 100).toFixed(2) : "?",
              },
              suggestionKey: "suggest.MAT-002",
              origin: provenanceToOrigin(material.provenance),
              discriminator: item.property ?? "elastic",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "MAT-003",
    category: "material",
    titleKey: "rule.MAT-003.title",
    descriptionKey: "rule.MAT-003.desc",
    scope: "entity",
    applicableEntities: ["material"],
    applicableDimensions: ["1d", "2d", "global"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.materials.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const material of ctx.model.materials) {
        if (!ctx.isInScope([material.id])) continue;
        checked += 1;
        const evaluation = ctx.materialEvaluations.get(material.id);
        if (!evaluation) continue;

        for (const item of evaluation.issues) {
          if (item.code === "unsupported-material-model") {
            issues.push(
              createIssue(ctx, {
                ruleId: "MAT-003",
                category: "material",
                severity: "warning",
                entityKind: "material",
                entityDimension: "global",
                entityIds: [material.id],
                properties: ["constitutiveModel"],
                evidence: {
                  foundValue: material.composition ? "composite-ifc" : (material.constitutiveModel ?? "unspecified"),
                  expectedValue: "linear-isotropic (V0.4–V0.5)",
                },
                messageKey: "issue.MAT-003.unsupported",
                messageParams: { label: material.label, model: material.constitutiveModel ?? "composite" },
                suggestionKey: "suggest.MAT-003",
                origin: provenanceToOrigin(material.provenance),
                discriminator: "unsupported-model",
              }),
            );
          } else if (item.code === "unconfirmed-constitutive-model") {
            issues.push(
              createIssue(ctx, {
                ruleId: "MAT-003",
                category: "material",
                severity: "warning",
                entityKind: "material",
                entityDimension: "global",
                entityIds: [material.id],
                properties: ["constitutiveModel"],
                evidence: { foundValue: "unspecified", expectedValue: "explicitly confirmed constitutiveModel" },
                messageKey: "issue.MAT-003.unconfirmed",
                messageParams: { label: material.label },
                suggestionKey: "suggest.MAT-003",
                origin: provenanceToOrigin(material.provenance),
                discriminator: "unconfirmed-model",
              }),
            );
          } else if (item.code === "material-idealization") {
            issues.push(
              createIssue(ctx, {
                ruleId: "MAT-003",
                category: "material",
                severity: "info",
                entityKind: "material",
                entityDimension: "global",
                entityIds: [material.id],
                properties: ["category", "constitutiveModel"],
                evidence: { foundValue: `${material.category} as linear-isotropic` },
                messageKey: "issue.MAT-003.idealization",
                messageParams: { label: material.label, category: material.category ?? "material" },
                suggestionKey: "suggest.MAT-003",
                origin: provenanceToOrigin(material.provenance),
                discriminator: "idealization",
              }),
            );
          }
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "MAT-004",
    category: "material",
    titleKey: "rule.MAT-004.title",
    descriptionKey: "rule.MAT-004.desc",
    scope: "entity",
    applicableEntities: ["material"],
    applicableDimensions: ["1d", "2d", "global"],
    defaultSeverity: "error",
    mandatory: true,
    dependencies: ["REF-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.materials.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const material of ctx.model.materials) {
        if (!ctx.isInScope([material.id])) continue;
        checked += 1;
        const evaluation = ctx.materialEvaluations.get(material.id);
        if (!evaluation) continue;

        for (const item of evaluation.issues) {
          if (item.property === "densityKgM3" || item.property === "unitWeightNPerM3") {
            issues.push(
              createIssue(ctx, {
                ruleId: "MAT-004",
                category: "material",
                severity: item.severity,
                entityKind: "material",
                entityDimension: "global",
                entityIds: [material.id],
                properties: [item.property],
                evidence: {
                  foundValue: evaluation.declared[item.property],
                  expectedValue: "γ = ρ·g (non-negative finite)",
                  metrics: {
                    code: item.code,
                    ...(item.relativeDifference !== undefined ? { relativeDifference: item.relativeDifference } : {}),
                  },
                },
                messageKey: item.code === "inconsistent-material-constants" ? "issue.MAT-004.densityMismatch" : "issue.MAT-004.densityInvalid",
                messageParams: { label: material.label },
                suggestionKey: "suggest.MAT-004",
                origin: provenanceToOrigin(material.provenance),
                discriminator: `${item.code}:${item.property}`,
              }),
            );
          } else if (item.property === "ultimatePa" || item.property === "yieldPa") {
            issues.push(
              createIssue(ctx, {
                ruleId: "MAT-004",
                category: "material",
                severity: "error",
                entityKind: "material",
                entityDimension: "global",
                entityIds: [material.id],
                properties: ["strength.yieldPa", "strength.ultimatePa"],
                evidence: {
                  foundValue: `fy=${String(evaluation.declared.yieldPa)}, fu=${String(evaluation.declared.ultimatePa)}`,
                  expectedValue: "fu >= fy > 0",
                  unit: "Pa",
                },
                messageKey: "issue.MAT-004.strength",
                messageParams: { label: material.label },
                suggestionKey: "suggest.MAT-004",
                origin: provenanceToOrigin(material.provenance),
                discriminator: `strength:${item.property}`,
              }),
            );
          }
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "MAT-005",
    category: "material",
    titleKey: "rule.MAT-005.title",
    descriptionKey: "rule.MAT-005.desc",
    scope: "entity",
    applicableEntities: ["member"],
    applicableDimensions: ["1d"],
    defaultSeverity: "warning",
    mandatory: false,
    dependencies: ["REF-003", "MAT-001", "MAT-002"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.members.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const member of ctx.model.members) {
        if (!ctx.isInScope([member.id])) continue;
        if (member.type === "rigid-link" || member.type === "spring") continue;
        checked += 1;
        if (!member.materialId) {
          issues.push(
            createIssue(ctx, {
              ruleId: "MAT-005",
              category: "material",
              severity: "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["materialId"],
              evidence: { foundValue: "unassigned", expectedValue: "assigned StructuralMaterial" },
              messageKey: "issue.MAT-005.unassigned",
              messageParams: { label: member.label },
              suggestionKey: "suggest.MAT-005",
              fixSafety: "engineering-decision",
              origin: provenanceToOrigin(member.provenance),
              discriminator: "unassigned",
            }),
          );
          continue;
        }
        const evaluation = ctx.materialEvaluations.get(member.materialId);
        if (evaluation && !evaluation.readiness.linearIsotropicElastic) {
          const mat = ctx.materialsById.get(member.materialId);
          issues.push(
            createIssue(ctx, {
              ruleId: "MAT-005",
              category: "material",
              severity: evaluation.status === "invalid" ? "error" : "warning",
              entityKind: "member",
              entityDimension: "1d",
              entityIds: [member.id],
              properties: ["materialId"],
              evidence: {
                foundValue: evaluation.status,
                expectedValue: "complete coherent linear-isotropic elastic constants",
              },
              messageKey: "issue.MAT-005.incomplete",
              messageParams: { label: member.label, material: mat?.label ?? member.materialId },
              suggestionKey: "suggest.MAT-005",
              origin: provenanceToOrigin(mat?.provenance),
              discriminator: "incomplete-elastic",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
  {
    id: "MAT-006",
    category: "material",
    titleKey: "rule.MAT-006.title",
    descriptionKey: "rule.MAT-006.desc",
    scope: "entity",
    applicableEntities: ["material"],
    applicableDimensions: ["1d", "2d", "global"],
    defaultSeverity: "info",
    mandatory: false,
    dependencies: ["REF-001"],
    profiles: ["standard-3d-frame", "axial-truss", "full-audit"],
    isApplicable: (ctx) => ctx.model.materials.length > 0,
    evaluate: (ctx) => {
      const issues: ValidationIssue[] = [];
      let checked = 0;

      for (const material of ctx.model.materials) {
        if (!ctx.isInScope([material.id])) continue;
        checked += 1;
        const unconfirmedProps = Object.entries(material.propertySources ?? {})
          .filter(([, src]) => src?.basis === "unspecified" && !src.standard)
          .map(([k]) => k)
          .sort();
        const materialAssumed = material.provenance.origin === "assumed" || material.provenance.confidence === "partial";
        if (materialAssumed || unconfirmedProps.length > 0) {
          issues.push(
            createIssue(ctx, {
              ruleId: "MAT-006",
              category: "material",
              severity: "info",
              entityKind: "material",
              entityDimension: "global",
              entityIds: [material.id],
              properties: unconfirmedProps.length > 0 ? unconfirmedProps : ["provenance"],
              evidence: {
                foundValue: unconfirmedProps.length > 0 ? unconfirmedProps.join(", ") : (material.provenance.origin === "assumed" ? "assumed-provenance" : "partial-confidence"),
                details: unconfirmedProps,
              },
              messageKey: "issue.MAT-006",
              messageParams: { label: material.label, properties: unconfirmedProps.join(", ") || "material" },
              suggestionKey: "suggest.MAT-006",
              origin: material.provenance.origin === "assumed" ? "assumed" : provenanceToOrigin(material.provenance),
              discriminator: "estimated-properties",
            }),
          );
        }
      }

      return outcomeFromIssues(issues, checked);
    },
  },
];
