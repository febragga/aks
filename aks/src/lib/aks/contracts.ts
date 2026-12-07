import type { ModelScope, Vec3 } from "../akg/model.ts";

/**
 * Conceptual pipeline boundaries for AKS (Architecture, Knowledge & Structures).
 * V0.1.0 implements Stages 1–3 inspection/inventory contracts only; no solver execution.
 *
 *   IFC Source -> Physical Model -> Analytical Model -> Structural Properties
 *   -> Boundary Conditions & Loads -> Validation -> Solver Input
 *   -> Solver -> Solver Output -> Results Visualization
 */
export type AksRepresentationKind = "physical" | "analytical" | "results";

export type LoadBearingEvidence =
  | "declared-structural"
  | "declared-non-structural"
  | "undeclared";

export interface DeclaredProfileSummary {
  readonly expressId: number;
  readonly className: string;
  readonly name: string;
  readonly dimensions: Readonly<Record<string, number | string>>;
  readonly provenance: string;
}

export interface StructuralQuantityEntry {
  readonly setName: string;
  readonly name: string;
  readonly value: number | string | boolean | null;
  readonly unit: string | null;
  readonly provenance: string;
}

export interface StructuralElementRecord {
  readonly expressId: number;
  readonly componentId: string | null;
  readonly globalId: string | null;
  readonly className: string;
  readonly name: string;
  readonly typeName: string | null;
  readonly predefinedType: string | null;
  readonly storeyName: string | null;
  readonly loadBearing: LoadBearingEvidence;
  readonly loadBearingProvenance: string | null;
  readonly isExternal: boolean | null;
  readonly materials: readonly string[];
  readonly profiles: readonly DeclaredProfileSummary[];
  readonly quantities: readonly StructuralQuantityEntry[];
  readonly structuralProperties: readonly StructuralQuantityEntry[];
  readonly relationshipCount: number;
  readonly hasGeometry: boolean;
  readonly linkedAnalyticalIds: readonly number[];
}

export type AnalyticalCoverageStatus =
  | "physical-only"
  | "partial-analytical"
  | "structured-analytical"
  | "unsupported-only";

export interface AnalyticalEntityRecord {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly className: string;
  readonly category: AnalyticalCategoryId;
  readonly name: string;
  readonly hasGeometry: boolean;
  readonly relationshipCount: number;
  readonly preservedFields: readonly { readonly key: string; readonly value: string }[];
}

export type AnalyticalCategoryId =
  | "analysisModel"
  | "structuralMember"
  | "structuralConnection"
  | "memberConnectionRel"
  | "boundaryCondition"
  | "structuralAction"
  | "structuralLoad"
  | "loadGroup"
  | "loadCase"
  | "resultGroup";

export interface AnalyticalCategoryCount {
  readonly id: AnalyticalCategoryId;
  readonly ifcClasses: readonly string[];
  readonly count: number;
  readonly withoutGeometry: number;
}

export interface AnalyticalDataInventory {
  readonly scope: ModelScope;
  readonly schema: string;
  readonly status: AnalyticalCoverageStatus;
  /** Always false in V0.1.0: presence of IFC analytical entities does not validate solver readiness. */
  readonly solverReady: false;
  readonly totalAnalyticalEntities: number;
  readonly totalAnalyticalRelationships: number;
  readonly entitiesWithoutGeometry: number;
  readonly categories: readonly AnalyticalCategoryCount[];
  readonly countsByClass: Readonly<Record<string, number>>;
  readonly entities: readonly AnalyticalEntityRecord[];
  readonly relationships: readonly {
    readonly expressId: number;
    readonly className: string;
    readonly fromId: number;
    readonly fromClass: string;
    readonly toId: number;
    readonly toClass: string;
  }[];
  readonly missingCategories: readonly AnalyticalCategoryId[];
  readonly unsupportedEntities: readonly {
    readonly expressId: number;
    readonly className: string;
    readonly name: string;
  }[];
  readonly importerLimitations: readonly string[];
}

export interface GeometryDiagnosticsReport {
  readonly schema: string;
  readonly experimentalSchema: boolean;
  readonly application: string | null;
  readonly lengthUnit: string | null;
  readonly lengthUnitConfirmed: boolean;
  readonly sourceEntities: number;
  readonly totalProducts: number;
  readonly renderedProducts: number;
  readonly productsWithoutRepresentation: number;
  readonly failedProducts: number;
  readonly totalMeshes: number;
  readonly totalVertices: number;
  readonly totalTriangles: number;
  readonly estimatedDrawCalls: number;
  readonly sceneBoundsMeters: Vec3;
  readonly duplicateGlobalIds: number;
  readonly invalidGlobalIds: number;
  readonly incompleteRelationships: number;
  readonly warnings: readonly string[];
}

/**
 * Future V0.3+ Results Model contract (documented placeholder; never populated with mock data in V0.1.0).
 */
export interface ResultsModelContract {
  readonly status: "unimplemented-v0.1";
  readonly supportedOutputs: readonly (
    | "reactions"
    | "displacements"
    | "deformedShape"
    | "axialForce"
    | "shearForce"
    | "bendingMoment"
    | "torsion"
    | "stresses"
  )[];
}

export const RESULTS_MODEL_PLACEHOLDER: ResultsModelContract = Object.freeze({
  status: "unimplemented-v0.1" as const,
  supportedOutputs: [
    "reactions",
    "displacements",
    "deformedShape",
    "axialForce",
    "shearForce",
    "bendingMoment",
    "torsion",
    "stresses",
  ] as const,
});
