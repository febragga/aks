import { evaluateSurfaceBoundary, evaluateSurfaceCapabilities, evaluateSurfaceConnection, surfaceModelIndex } from "../../surfaces/engine.ts";
import { createIssue, outcomeFromIssues } from "../context.ts";
import { provenanceToOrigin } from "../fingerprint.ts";
import type { ValidationCategory, ValidationContext, ValidationRule } from "../types.ts";

const rules = [
  ["SRF-GEO-001", "geometry", "outer"],
  ["SRF-REF-001", "geometry", "frame"],
  ["SRF-OPN-001", "geometry", "openings"],
  ["SRF-SEC-001", "section", "sectionId"],
  ["SRF-MAT-001", "material", "materialId"],
  ["SRF-CON-001", "connectivity", "connections"],
  ["SRF-BND-001", "boundary", "boundaries"],
  ["SRF-IFC-001", "ifc-consistency", "confirmation"],
] as const satisfies readonly (readonly [string, ValidationCategory, string])[];

type RuleId = typeof rules[number][0];
type Finding = { readonly rule: RuleId; readonly code: string; readonly id: string; readonly related?: string;
  readonly label: string; readonly origin: ReturnType<typeof provenanceToOrigin>; readonly incomplete?: true };

const cache = new WeakMap<ValidationContext, readonly Finding[]>();
function getFindings(context: ValidationContext) {
  const cached = cache.get(context);
  if (cached) return cached;
  const findings: Finding[] = [];
  const index = surfaceModelIndex(context.model);
  const tolerance = context.project.toleranceM;
  for (const surface of context.model.surfaces) {
    const add = (rule: RuleId, code: string, related?: string, incomplete?: true) => findings.push({
      rule, code, related, incomplete, id: surface.id, label: surface.label, origin: provenanceToOrigin(surface.provenance),
    });
    if (surface.type !== "planar") {
      add("SRF-IFC-001", "unsupported", undefined, true);
      continue;
    }
    const evaluation = evaluateSurfaceCapabilities(surface, context.model, tolerance, index);
    for (const code of evaluation.geometry.issues) add(
      code === "frame" ? "SRF-REF-001" : code.startsWith("opening") ? "SRF-OPN-001" : "SRF-GEO-001", code);
    if (!evaluation.referenceValid) add("SRF-REF-001", "offset");
    if (!evaluation.section.validThickness) add("SRF-SEC-001", surface.sectionId ? "thickness" : "missing-section",
      surface.sectionId, surface.sectionId ? undefined : true);
    if (!evaluation.section.mechanicallyCharacterized) add("SRF-MAT-001", evaluation.section.material ? "constitutive" : "missing-material",
      surface.sectionId, true);
    for (const item of surface.connections) {
      const issue = evaluateSurfaceConnection(surface, item, index, tolerance);
      if (issue || item.confirmation !== "confirmed")
        add("SRF-CON-001", issue ?? "proposed", item.id, item.confirmation === "proposed" ? true : undefined);
    }
    for (const item of surface.boundaries) {
      const issue = evaluateSurfaceBoundary(surface, item, tolerance);
      if (issue) add("SRF-BND-001", issue, item.id);
    }
    if (surface.confirmation !== "confirmed" || surface.behavior === "unspecified")
      add("SRF-IFC-001", surface.confirmation === "confirmed" ? "behavior" : "proposed", undefined, true);
    for (const item of surface.openings) if (item.kind !== "through" || item.confirmation !== "confirmed")
      add("SRF-OPN-001", "proposed", item.id, true);
  }
  cache.set(context, findings);
  return findings;
}

export const surfaceRules: readonly ValidationRule[] = rules.map(([id, category, property]) => ({
  id, category, titleKey: "rule." + id + ".title", descriptionKey: "rule." + id + ".desc",
  scope: "model", applicableEntities: ["surface"], applicableDimensions: ["2d"],
  defaultSeverity: "error", mandatory: false, dependencies: [],
  isApplicable: (context) => context.model.surfaces.length > 0,
  evaluate(context) {
    const found = getFindings(context).filter((item) => item.rule === id && context.isInScope(item.related ? [item.id, item.related] : [item.id]));
    const issues = found.map((item) => createIssue(context, {
      ruleId: id, category, entityKind: "surface", entityDimension: "2d", entityIds: [item.id],
      properties: [property], severity: item.incomplete ? "warning" : "error",
      evidence: { foundValue: item.code, ...(item.related && { expectedValue: item.related }) },
      messageKey: "issue." + id + "." + item.code, messageParams: { label: item.label },
      suggestionKey: "suggest." + id, origin: item.origin, discriminator: item.code + ":" + (item.related ?? ""),
    }));
    return outcomeFromIssues(issues, context.model.surfaces.length, { inconclusive: found.length > 0 && found.every((item) => item.incomplete) });
  },
}));
