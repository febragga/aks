import type { ModelScope } from "../akg/model.ts";
import type { indexIfc } from "../geogen/importers/ifc/index.ts";
import type { IfcEntity, IfcScalar } from "../geogen/importers/ifc/types.ts";
import type {
  AnalyticalCategoryCount,
  AnalyticalCategoryId,
  AnalyticalCoverageStatus,
  AnalyticalDataInventory,
  AnalyticalEntityRecord,
} from "./contracts.ts";

type IfcIndex = ReturnType<typeof indexIfc>;

interface CategoryRule {
  readonly id: AnalyticalCategoryId;
  readonly classes: readonly string[];
  readonly match: (className: string) => boolean;
}

const ANALYTICAL_CATEGORY_RULES: readonly CategoryRule[] = [
  {
    id: "analysisModel",
    classes: ["IfcStructuralAnalysisModel"],
    match: (c) => c === "IfcStructuralAnalysisModel",
  },
  {
    id: "structuralMember",
    classes: [
      "IfcStructuralMember",
      "IfcStructuralCurveMember",
      "IfcStructuralCurveMemberVarying",
      "IfcStructuralSurfaceMember",
      "IfcStructuralSurfaceMemberVarying",
    ],
    match: (c) =>
      c === "IfcStructuralMember" ||
      c.startsWith("IfcStructuralCurveMember") ||
      c.startsWith("IfcStructuralSurfaceMember"),
  },
  {
    id: "structuralConnection",
    classes: [
      "IfcStructuralConnection",
      "IfcStructuralPointConnection",
      "IfcStructuralCurveConnection",
      "IfcStructuralSurfaceConnection",
    ],
    match: (c) =>
      c === "IfcStructuralConnection" ||
      c === "IfcStructuralPointConnection" ||
      c === "IfcStructuralCurveConnection" ||
      c === "IfcStructuralSurfaceConnection",
  },
  {
    id: "memberConnectionRel",
    classes: ["IfcRelConnectsStructuralMember", "IfcRelConnectsWithEccentricity"],
    match: (c) =>
      c === "IfcRelConnectsStructuralMember" || c === "IfcRelConnectsWithEccentricity",
  },
  {
    id: "boundaryCondition",
    classes: [
      "IfcBoundaryCondition",
      "IfcBoundaryNodeCondition",
      "IfcBoundaryNodeConditionWarping",
      "IfcBoundaryEdgeCondition",
      "IfcBoundaryFaceCondition",
    ],
    match: (c) => c.startsWith("IfcBoundary") && c.includes("Condition"),
  },
  {
    id: "structuralAction",
    classes: [
      "IfcStructuralAction",
      "IfcStructuralPointAction",
      "IfcStructuralCurveAction",
      "IfcStructuralSurfaceAction",
      "IfcStructuralLinearAction",
      "IfcStructuralPlanarAction",
    ],
    match: (c) => c.startsWith("IfcStructural") && c.endsWith("Action"),
  },
  {
    id: "structuralLoad",
    classes: [
      "IfcStructuralLoad",
      "IfcStructuralLoadSingleForce",
      "IfcStructuralLoadSingleForceWarping",
      "IfcStructuralLoadLinearForce",
      "IfcStructuralLoadPlanarForce",
      "IfcStructuralLoadSingleDisplacement",
      "IfcStructuralLoadTemperature",
      "IfcStructuralLoadConfiguration",
    ],
    match: (c) =>
      c.startsWith("IfcStructuralLoad") &&
      c !== "IfcStructuralLoadGroup" &&
      c !== "IfcStructuralLoadCase",
  },
  {
    id: "loadGroup",
    classes: ["IfcStructuralLoadGroup"],
    match: (c) => c === "IfcStructuralLoadGroup",
  },
  {
    id: "loadCase",
    classes: ["IfcStructuralLoadCase"],
    match: (c) => c === "IfcStructuralLoadCase",
  },
  {
    id: "resultGroup",
    classes: ["IfcStructuralResultGroup", "IfcStructuralReaction"],
    match: (c) => c === "IfcStructuralResultGroup" || c.startsWith("IfcStructural") && c.endsWith("Reaction"),
  },
];

function classifyAnalyticalEntity(className: string): AnalyticalCategoryId | null {
  for (const rule of ANALYTICAL_CATEGORY_RULES) {
    if (rule.match(className)) return rule.id;
  }
  return null;
}

function isAnyStructuralAnalyticalClass(className: string): boolean {
  return (
    className.startsWith("IfcStructural") ||
    (className.startsWith("IfcBoundary") && className.includes("Condition")) ||
    className === "IfcRelConnectsStructuralMember" ||
    className === "IfcRelConnectsWithEccentricity" ||
    className === "IfcRelConnectsStructuralActivity"
  );
}

function formatField(value: IfcScalar | readonly IfcScalar[]): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return value.map((v) => (v === null ? "null" : String(v))).join(", ");
  return String(value);
}

function summarizePreservedFields(entity: IfcEntity): { key: string; value: string }[] {
  const skip = new Set(["GlobalId", "OwnerHistory", "Name"]);
  const out: { key: string; value: string }[] = [];
  for (const [key, value] of Object.entries(entity.attributes)) {
    if (skip.has(key) || value === null || value === undefined) continue;
    out.push({ key, value: formatField(value) });
    if (out.length >= 12) break;
  }
  return out;
}

export interface BuildAnalyticalInventoryOptions {
  readonly scope: ModelScope;
  readonly schema: string;
  readonly index: IfcIndex;
  readonly geometryExpressIds?: ReadonlySet<number>;
}

/**
 * Inventories structural analytical IFC entities, relationships, missing categories,
 * and importer limitations without fabricating an analytical model from physical meshes.
 */
export function buildAnalyticalDataInventory({
  scope,
  schema,
  index,
  geometryExpressIds,
}: BuildAnalyticalInventoryOptions): AnalyticalDataInventory {
  const countsByClass: Record<string, number> = Object.create(null);
  const categoryCounts = new Map<AnalyticalCategoryId, { count: number; withoutGeometry: number }>();
  for (const rule of ANALYTICAL_CATEGORY_RULES) {
    categoryCounts.set(rule.id, { count: 0, withoutGeometry: 0 });
  }

  const entities: AnalyticalEntityRecord[] = [];
  const unsupportedEntities: { expressId: number; className: string; name: string }[] = [];
  const recognizedExpressIds = new Set<number>();

  for (const entity of index.byId.values()) {
    if (!isAnyStructuralAnalyticalClass(entity.className)) continue;

    const category = classifyAnalyticalEntity(entity.className);
    if (!category) {
      // e.g., IfcRelConnectsStructuralActivity is tracked as relationship, others as unsupported/unclassified
      if (entity.className !== "IfcRelConnectsStructuralActivity") {
        unsupportedEntities.push({
          expressId: entity.expressId,
          className: entity.className,
          name: entity.name,
        });
      }
      continue;
    }

    recognizedExpressIds.add(entity.expressId);
    countsByClass[entity.className] = (countsByClass[entity.className] ?? 0) + 1;
    const hasGeometry =
      geometryExpressIds?.has(entity.expressId) ?? entity.representation !== null;
    const bucket = categoryCounts.get(category)!;
    bucket.count++;
    if (!hasGeometry) bucket.withoutGeometry++;

    const incident = index.incident.get(entity.expressId) ?? [];
    entities.push({
      expressId: entity.expressId,
      globalId: entity.globalId,
      className: entity.className,
      category,
      name: entity.name,
      hasGeometry,
      relationshipCount: incident.length,
      preservedFields: summarizePreservedFields(entity),
    });
  }

  const relationships: {
    expressId: number;
    className: string;
    fromId: number;
    fromClass: string;
    toId: number;
    toClass: string;
  }[] = [];
  for (const edge of index.sourceTables.edges) {
    const from = index.byId.get(edge.from);
    const to = index.byId.get(edge.to);
    if (!from || !to) continue;
    const touchesAnalytical =
      recognizedExpressIds.has(edge.from) ||
      recognizedExpressIds.has(edge.to) ||
      edge.className.startsWith("IfcRelConnectsStructural") ||
      edge.className === "IfcRelConnectsWithEccentricity";
    if (!touchesAnalytical) continue;
    relationships.push({
      expressId: edge.expressId,
      className: edge.className,
      fromId: edge.from,
      fromClass: from.className,
      toId: edge.to,
      toClass: to.className,
    });
  }

  const categories: AnalyticalCategoryCount[] = ANALYTICAL_CATEGORY_RULES.map((rule) => {
    const stats = categoryCounts.get(rule.id)!;
    return {
      id: rule.id,
      ifcClasses: rule.classes,
      count: stats.count,
      withoutGeometry: stats.withoutGeometry,
    };
  });

  const missingCategories = categories.filter((c) => c.count === 0).map((c) => c.id);
  const entitiesWithoutGeometry = entities.filter((e) => !e.hasGeometry).length;

  // Determine honest coverage classification
  let status: AnalyticalCoverageStatus;
  if (entities.length === 0 && unsupportedEntities.length === 0) {
    status = "physical-only";
  } else if (entities.length === 0 && unsupportedEntities.length > 0) {
    status = "unsupported-only";
  } else {
    const hasMembers = (categoryCounts.get("structuralMember")?.count ?? 0) > 0;
    const hasConnections = (categoryCounts.get("structuralConnection")?.count ?? 0) > 0;
    const hasTopologyRel =
      (categoryCounts.get("memberConnectionRel")?.count ?? 0) > 0 || relationships.length > 0;
    status =
      hasMembers && hasConnections && hasTopologyRel
        ? "structured-analytical"
        : "partial-analytical";
  }

  const importerLimitations: string[] = [
    "analytical-topological-derivation-deferred-v0.2",
    "analytical-wireframe-overlay-not-generated-from-physical-meshes",
    "presence-of-analytical-entities-does-not-validate-solver-readiness",
  ];
  if (schema.toUpperCase().startsWith("IFC4X3")) {
    importerLimitations.push("ifc4x3-experimental-support");
  }

  return {
    scope,
    schema,
    status,
    solverReady: false,
    totalAnalyticalEntities: entities.length,
    totalAnalyticalRelationships: relationships.length,
    entitiesWithoutGeometry,
    categories,
    countsByClass,
    entities,
    relationships,
    missingCategories,
    unsupportedEntities,
    importerLimitations,
  };
}
