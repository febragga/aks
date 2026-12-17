import type { Resultant } from "../loads/resultants.ts";
import type {
  Frame,
  LoadActiveRepresentation,
  LoadTransferStrategyId,
  Point2,
  Provenance,
  SurfaceAreaBasis,
  Vector,
} from "../model.ts";
import type { LoadTransferTolerancePolicy } from "./tolerances.ts";

export type LoadTransferDiagnosticSeverity = "error" | "warning" | "info";

export type LoadTransferDiagnosticCode =
  | "ltr-inactive-load"
  | "ltr-invalid-surface"
  | "ltr-unconfirmed-surface"
  | "ltr-invalid-load-case"
  | "ltr-invalid-load-frame"
  | "ltr-invalid-load-magnitude"
  | "ltr-invalid-region"
  | "ltr-region-outside-surface"
  | "ltr-region-fully-clipped-by-opening"
  | "ltr-unsupported-variation"
  | "ltr-inclined-area-basis-missing"
  | "ltr-vertical-projected-area-zero"
  | "ltr-invalid-line-path"
  | "ltr-line-outside-surface"
  | "ltr-point-outside-surface"
  | "ltr-point-inside-opening"
  | "ltr-point-transfer-unresolved"
  | "ltr-line-transfer-unresolved"
  | "ltr-self-weight-missing-section"
  | "ltr-self-weight-invalid-thickness"
  | "ltr-self-weight-missing-material"
  | "ltr-self-weight-invalid-density"
  | "ltr-self-weight-invalid-gravity"
  | "ltr-self-weight-invalid-layer"
  | "ltr-self-weight-duplicate"
  | "ltr-duplicate-load-source"
  | "ltr-no-supporting-members"
  | "ltr-unsupported-cantilever"
  | "ltr-unsupported-one-way-geometry"
  | "ltr-unsupported-two-way-geometry"
  | "ltr-two-way-approximation"
  | "ltr-one-way-assumptions"
  | "ltr-recommended-strategy-resolved"
  | "ltr-eccentricity-moment-generated"
  | "ltr-eccentricity-unaccounted"
  | "ltr-partial-transfer"
  | "ltr-conservation-force-failed"
  | "ltr-conservation-moment-failed"
  | "ltr-conservation-area-failed"
  | "ltr-tributary-overlap-detected"
  | "ltr-fem-member-exclusivity-conflict"
  | "ltr-unsupported-ifc-surface-load"
  | "ltr-opening-partial-transfer";

export interface LoadTransferDiagnostic {
  readonly code: LoadTransferDiagnosticCode;
  readonly severity: LoadTransferDiagnosticSeverity;
  readonly surfaceId?: string;
  readonly loadId?: string;
  readonly memberId?: string;
  readonly message: string;
  readonly metrics?: Readonly<Record<string, number | string | boolean>>;
}

export type ConservationStatus =
  | "verified"
  | "partially-transferred"
  | "unassigned"
  | "unsupported"
  | "numerically-inconclusive"
  | "failed-conservation";

export interface Triangle2D {
  readonly a: Point2;
  readonly b: Point2;
  readonly c: Point2;
}

export interface PolygonWithHoles2D {
  readonly outer: readonly Point2[];
  readonly holes: readonly (readonly Point2[])[];
}

export interface SupportingMemberRef {
  readonly connectionId: string;
  readonly memberId: string;
  readonly memberLabel: string;
  readonly startLocal: Point2;
  readonly endLocal: Point2;
  readonly axisLocal: Point2;
  readonly lengthM: number;
  readonly memberInterval: readonly [number, number];
  readonly reversed: boolean;
  readonly eccentricityM: Vector;
  readonly continuity: "rigid" | "released" | "elastic";
}

export interface TributaryRegion {
  readonly id: string;
  readonly surfaceId: string;
  readonly loadId: string;
  readonly receiverMemberId: string | null;
  readonly kind: "tributary" | "unassigned";
  readonly polygonLocal: readonly Point2[];
  readonly trianglesLocal: readonly Triangle2D[];
  readonly areaM2: number;
  readonly centroidLocal: Point2;
  readonly centroidGlobal: Vector;
  readonly resultant: Resultant;
  readonly method: LoadTransferStrategyId;
  readonly shapeKind?: "rectangle" | "triangle" | "trapezoid" | "polygon";
}

export interface EquivalentMemberLoad {
  readonly id: string;
  readonly sourceLoadId: string;
  readonly sourceSurfaceId: string;
  readonly caseId?: string;
  readonly receiverMemberId: string;
  readonly transferMethod: LoadTransferStrategyId;
  readonly distributionKind: "uniform" | "triangular" | "trapezoidal" | "partial" | "point";
  readonly frame: "global";
  readonly spanBasis: "centerline";
  readonly positionBasis: "relative";
  /** Interval [start, end] in [0, 1] along the receiver member from startNode to endNode. */
  readonly startPosition: number;
  readonly endPosition: number;
  readonly startPointGlobal: Vector;
  readonly endPointGlobal: Vector;
  readonly lengthM: number;
  readonly startForceNPerM?: Vector;
  readonly endForceNPerM?: Vector;
  readonly startMomentNmPerM?: Vector;
  readonly endMomentNmPerM?: Vector;
  readonly pointForceN?: Vector;
  readonly pointMomentNm?: Vector;
  readonly resultant: Resultant;
  readonly activeForSolver: boolean;
  readonly readOnly: true;
  readonly assumptions: readonly string[];
  readonly provenance: Provenance;
}

export type FemLoadDescriptorKind =
  | "pressure"
  | "regional-pressure"
  | "line"
  | "point"
  | "self-weight";

export interface FemLoadDescriptor {
  readonly id: string;
  readonly sourceLoadId: string;
  readonly sourceSurfaceId: string;
  readonly caseId?: string;
  readonly kind: FemLoadDescriptorKind;
  readonly frame: Frame;
  readonly areaBasis: SurfaceAreaBasis;
  readonly intensityGlobalNPerM2?: Vector;
  readonly gradientXGlobalNPerM3?: Vector;
  readonly gradientYGlobalNPerM3?: Vector;
  readonly referenceLocal?: Point2;
  readonly lineStartLocal?: Point2;
  readonly lineEndLocal?: Point2;
  readonly lineStartForceGlobalNPerM?: Vector;
  readonly lineEndForceGlobalNPerM?: Vector;
  readonly lineStartMomentGlobalNmPerM?: Vector;
  readonly lineEndMomentGlobalNmPerM?: Vector;
  readonly pointLocal?: Point2;
  readonly pointForceGlobalN?: Vector;
  readonly pointMomentGlobalNm?: Vector;
  readonly gravityMS2?: Vector;
  readonly massPerAreaKgM2?: number;
  readonly integrationRegionLocal?: PolygonWithHoles2D;
  readonly integrationTrianglesLocal?: readonly Triangle2D[];
  readonly resultant: Resultant;
  /** Mutually exclusive with EquivalentMemberLoad.activeForSolver (LTR-11 / LTR-14). */
  readonly activeForSolver: boolean;
  /** Explicit readiness separation (LTR-11): valid descriptor != projected onto mesh != solved. */
  readonly readiness: {
    readonly descriptorValid: boolean;
    readonly projectedToMesh: false;
    readonly incorporatedInSolver: false;
  };
  /** Documented contract for V0.4.4 Mesh Engine (`fe = ∫ Nᵀp dΩ`). */
  readonly formulationNote: string;
}

/**
 * Mesh-independent projection adapter contract reserved for V0.4.4 Mesh Engine.
 * V0.4.3 never fabricates a finite-element mesh.
 */
export interface FemMeshLoadProjectorContract {
  readonly version: "v0.4.3-contract";
  readonly formulation: "fe = integral(N^T * p dOmega)";
  projectDescriptor(
    descriptor: FemLoadDescriptor,
    meshInput: {
      readonly surfaceId: string;
      readonly nodePositionsLocal: ReadonlyMap<string, Point2>;
      readonly elements: readonly { readonly id: string; readonly nodeIds: readonly string[] }[];
    },
  ): {
    readonly status: "pending-mesh-engine-v044";
    readonly descriptorId: string;
  };
}

export interface ConservationCheck {
  readonly status: ConservationStatus;
  readonly referenceOrigin: Vector;
  readonly sourceForceN: Vector;
  readonly transferredForceN: Vector;
  readonly unassignedForceN: Vector;
  readonly forceResidualN: Vector;
  readonly forceErrorNormN: number;
  readonly forceToleranceN: number;
  readonly forcePassed: boolean;
  readonly sourceMomentNm: Vector;
  readonly transferredMomentNm: Vector;
  readonly unassignedMomentNm: Vector;
  readonly momentResidualNm: Vector;
  readonly momentErrorNormNm: number;
  readonly momentToleranceNm: number;
  readonly momentPassed: boolean;
  readonly loadedAreaM2: number;
  readonly tributaryAreaM2: number;
  readonly unassignedAreaM2: number;
  readonly areaErrorM2: number;
  readonly areaToleranceM2: number;
  readonly areaPassed: boolean;
  readonly overlapAreaM2: number;
  readonly overlapDetected: boolean;
}

export interface LoadProvenanceRecord {
  readonly sourceLoadId: string;
  readonly sourceLoadLabel: string;
  readonly sourceSurfaceId: string;
  readonly sourceSurfaceLabel: string;
  readonly caseId?: string;
  readonly origin: Provenance["origin"];
  readonly requestedStrategy: LoadTransferStrategyId;
  readonly resolvedStrategy: Exclude<LoadTransferStrategyId, "recommended">;
  readonly activeRepresentation: LoadActiveRepresentation;
  readonly receiverMemberIds: readonly string[];
  readonly derivedMemberLoadIds: readonly string[];
  readonly femDescriptorId?: string;
  readonly sourceForceNormN: number;
  readonly transferredForceNormN: number;
  readonly unassignedForceNormN: number;
  readonly conservationStatus: ConservationStatus;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
  readonly dependencyFingerprint: string;
}

export type DependencyNodeKind =
  | "surface"
  | "opening"
  | "source-load"
  | "supporting-member"
  | "material"
  | "surface-section"
  | "load-case"
  | "strategy"
  | "derived-member-load"
  | "fem-descriptor";

export interface DependencyNode {
  readonly id: string;
  readonly kind: DependencyNodeKind;
  readonly entityId: string;
}

export interface DependencyEdge {
  readonly from: string;
  readonly to: string;
  readonly relation: "hosts" | "clips" | "supports" | "characterizes" | "groups" | "configures" | "derives" | "projects";
}

export interface LoadDependencyGraph {
  readonly nodes: readonly DependencyNode[];
  readonly edges: readonly DependencyEdge[];
  readonly dependentsByEntity: ReadonlyMap<string, readonly string[]>;
}

export interface SurfaceLoadTransferResult {
  readonly loadId: string;
  readonly loadLabel: string;
  readonly surfaceId: string;
  readonly surfaceLabel: string;
  readonly caseId?: string;
  readonly actionType: "surface" | "surface-line" | "surface-point" | "self-weight";
  readonly active: boolean;
  readonly requestedStrategy: LoadTransferStrategyId;
  readonly resolvedStrategy: Exclude<LoadTransferStrategyId, "recommended">;
  readonly activeRepresentation: LoadActiveRepresentation;
  readonly areaBasis: SurfaceAreaBasis;
  readonly spanDirectionLocal?: Point2;
  readonly surfaceGrossAreaM2: number;
  readonly surfaceNetAreaM2: number;
  readonly loadedAreaM2: number;
  readonly loadedCentroidLocal?: Point2;
  readonly loadedCentroidGlobal?: Vector;
  readonly loadedRegionLocal?: readonly Point2[];
  readonly loadedTrianglesLocal: readonly Triangle2D[];
  readonly clippedLineSegmentsLocal?: readonly (readonly [Point2, Point2])[];
  readonly pointLocal?: Point2;
  readonly intensityDisplayNPerM2?: Vector;
  readonly sourceResultant: Resultant;
  readonly eligibleSupports: readonly SupportingMemberRef[];
  readonly tributaryRegions: readonly TributaryRegion[];
  readonly equivalentMemberLoads: readonly EquivalentMemberLoad[];
  readonly femDescriptor?: FemLoadDescriptor;
  readonly conservation: ConservationCheck;
  readonly provenance: LoadProvenanceRecord;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
  readonly diagnostics: readonly LoadTransferDiagnostic[];
  readonly dependencyFingerprint: string;
}

export interface MemberReceivedLoadSummary {
  readonly memberId: string;
  readonly derivedLoads: readonly EquivalentMemberLoad[];
  readonly totalForceByCaseN: Readonly<Record<string, Vector>>;
  readonly totalMomentByCaseNm: Readonly<Record<string, Vector>>;
  readonly sourceSurfaceIds: readonly string[];
  readonly sourceLoadIds: readonly string[];
}

export interface LoadTransferReadinessSummary {
  readonly hasSurfaces: boolean;
  readonly hasSurfaceLoads: boolean;
  readonly surfaceLoadsValid: "not-applicable" | boolean;
  readonly loadTransferEvaluated: "not-applicable" | boolean;
  readonly loadTransferConservationVerified: "not-applicable" | boolean;
  readonly loadTransferResolved: "not-applicable" | boolean;
  readonly loadProjectionDescriptorsValid: "not-applicable" | boolean;
  readonly loadTransferReady: "not-applicable" | boolean;
  readonly blockingReasons: readonly string[];
}

export interface LoadTransferReport {
  readonly modelId: string;
  readonly modelFingerprint: string;
  readonly tolerances: LoadTransferTolerancePolicy;
  readonly results: readonly SurfaceLoadTransferResult[];
  readonly equivalentMemberLoads: readonly EquivalentMemberLoad[];
  readonly femDescriptors: readonly FemLoadDescriptor[];
  readonly memberSummaries: ReadonlyMap<string, MemberReceivedLoadSummary>;
  readonly dependencyGraph: LoadDependencyGraph;
  readonly diagnostics: readonly LoadTransferDiagnostic[];
  readonly readiness: LoadTransferReadinessSummary;
  readonly stats: {
    readonly surfaceCount: number;
    readonly surfaceLoadCount: number;
    readonly generatedMemberLoadCount: number;
    readonly unassignedRegionCount: number;
    readonly femDescriptorCount: number;
    readonly cacheHits: number;
    readonly cacheMisses: number;
    readonly elapsedMs: number;
  };
  readonly cancelled?: true;
}

export interface LoadTransferOptions {
  readonly modelId?: string;
  readonly tolerances?: Partial<LoadTransferTolerancePolicy>;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: { readonly completed: number; readonly total: number; readonly surfaceId?: string }) => void;
}
