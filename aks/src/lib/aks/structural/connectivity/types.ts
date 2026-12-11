import type {
  DegreeOfFreedom,
  MemberRelease,
  PhysicalAssociation,
  SourceReference,
  StructuralConnection,
  StructuralLoad,
  StructuralMember,
  StructuralRigidLink,
  StructuralSupport,
  Vector,
} from "../model.ts";
import type { StructuralCommand } from "../commands.ts";

export type InvalidationKind =
  | "geometric"
  | "topological"
  | "kinematic"
  | "mechanical"
  | "semantic"
  | "visual";

export type ConnectivityRelationDimension =
  | "0d-0d"
  | "0d-1d"
  | "1d-1d"
  | "0d-2d"
  | "1d-2d"
  | "2d-2d";

export type ConnectivityRelationKind =
  | "member-incidence"
  | "rigid-link"
  | "explicit-connection"
  | "support"
  | "release"
  | "surface-point-connection"
  | "surface-line-connection"
  | "surface-surface-connection";

export interface StructuralIncidence {
  readonly memberId: string;
  readonly nodeId: string;
  readonly otherNodeId: string;
  readonly end: "start" | "end";
  readonly releaseId?: string;
  readonly hasOffset: boolean;
}

export interface ConnectivityNode {
  readonly id: string;
  readonly label: string;
  readonly position: Vector;
  readonly degree: number;
  readonly incidentMemberIds: readonly string[];
  readonly incidences: readonly StructuralIncidence[];
  readonly rigidLinkIds: readonly string[];
  readonly supportIds: readonly string[];
  readonly connectionIds: readonly string[];
  readonly nodalLoadIds: readonly string[];
  readonly physicalAssociations: readonly PhysicalAssociation[];
  readonly isIsolated: boolean;
  readonly hasSupport: boolean;
}

export interface ConnectivityRelation {
  readonly id: string;
  readonly dimension: ConnectivityRelationDimension;
  readonly kind: ConnectivityRelationKind;
  readonly sourceId: string;
  readonly targetId: string;
  readonly directed: boolean;
  readonly constrainedDofs?: readonly DegreeOfFreedom[];
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface StructuralConnectivityGraph {
  readonly modelId: string;
  readonly modelFingerprint: string;
  readonly topologicalFingerprint: string;
  readonly kinematicFingerprint: string;
  readonly nodes: readonly ConnectivityNode[];
  readonly nodeById: ReadonlyMap<string, ConnectivityNode>;
  readonly adjacency: ReadonlyMap<string, readonly string[]>;
  readonly surfaceById: ReadonlyMap<string, import("../model.ts").PlanarStructuralSurface>;
  readonly surfaceAdjacency: ReadonlyMap<string, readonly string[]>;
  readonly surfaceSupports: ReadonlyMap<string, readonly string[]>;
  readonly memberAdjacency: ReadonlyMap<string, readonly StructuralIncidence[]>;
  readonly rigidLinksByNode: ReadonlyMap<string, readonly StructuralRigidLink[]>;
  readonly supportsByNode: ReadonlyMap<string, readonly StructuralSupport[]>;
  readonly releasesByMember: ReadonlyMap<string, readonly MemberRelease[]>;
  readonly connectionsByNode: ReadonlyMap<string, readonly StructuralConnection[]>;
  readonly loadsByEntity: ReadonlyMap<string, readonly StructuralLoad[]>;
  readonly relations: readonly ConnectivityRelation[];
  readonly buildDurationMs: number;
}

export interface BoundingBox3D {
  readonly min: Vector;
  readonly max: Vector;
}

export type ComponentConnectivityStatus =
  | "supported"
  | "unsupported"
  | "isolated-node"
  | "isolated-member"
  | "loaded-unsupported"
  | "independent-substructure";

export interface ConnectedComponent {
  readonly id: string;
  readonly index: number;
  readonly nodeIds: readonly string[];
  readonly surfaceIds: readonly string[];
  readonly memberIds: readonly string[];
  readonly rigidLinkIds: readonly string[];
  readonly supportIds: readonly string[];
  readonly loadIds: readonly string[];
  readonly ifcReferences: readonly SourceReference[];
  readonly boundingBox: BoundingBox3D | null;
  readonly status: ComponentConnectivityStatus;
  readonly hasSupports: boolean;
  readonly hasLoads: boolean;
  readonly hasKinematicReleases: boolean;
  readonly coincidentOtherComponentIds: readonly string[];
  readonly fingerprint: string;
}

export type IntersectionClass =
  | "connected"
  | "coincident-disconnected"
  | "potential-connection"
  | "intentional-separation"
  | "geometric-overlap"
  | "ambiguous"
  | "no-intersection";

export type IntersectionGeometryKind =
  | "end-end"
  | "end-interior"
  | "interior-interior"
  | "collinear-overlap"
  | "full-overlap"
  | "apparent-xy-crossing"
  | "different-planes"
  | "near-disconnected";

export interface IntersectionRecord {
  readonly id: string;
  readonly classification: IntersectionClass;
  readonly geometryKind: IntersectionGeometryKind;
  readonly memberAId: string;
  readonly memberBId: string;
  readonly pointA: Vector;
  readonly pointB: Vector;
  readonly midpoint: Vector;
  readonly distance3DM: number;
  readonly distanceXYM: number;
  readonly elevationDeltaZM: number;
  readonly paramA: number;
  readonly paramB: number;
  readonly overlapLengthM?: number;
  readonly angleRad?: number;
  readonly existingSharedNodeId?: string;
  readonly canConnectAtomically: boolean;
}

export interface MergeCandidateGroup {
  readonly id: string;
  readonly nodeIds: readonly string[];
  readonly maxPairwiseDistanceM: number;
  readonly centroid: Vector;
  readonly transitiveSplitCount: number;
  readonly recommendedSurvivorId: string;
}

export interface MergeConflict {
  readonly code:
    | "conflicting-supports"
    | "conflicting-nodal-loads"
    | "degenerate-member"
    | "duplicate-member"
    | "degenerate-rigid-link"
    | "ifc-evidence-protected"
    | "intentional-eccentricity";
  readonly severity: "error" | "warning";
  readonly entityIds: readonly string[];
  readonly detail: string;
}

export interface MergePreview {
  readonly valid: boolean;
  readonly modelFingerprint: string;
  readonly nodeIds: readonly string[];
  readonly survivorNodeId: string;
  readonly targetPosition: Vector;
  readonly maxDistanceM: number;
  readonly affectedMemberIds: readonly string[];
  readonly affectedSupportIds: readonly string[];
  readonly affectedLoadIds: readonly string[];
  readonly affectedRigidLinkIds: readonly string[];
  readonly conflicts: readonly MergeConflict[];
  readonly commands: readonly StructuralCommand[];
}

export interface SplitPreview {
  readonly valid: boolean;
  readonly modelFingerprint: string;
  readonly memberId: string;
  readonly splitPoints: readonly Vector[];
  readonly parameters: readonly number[];
  readonly reusedNodeId?: string;
  readonly resultingSegmentCount: number;
  readonly preservedReleasesCount: number;
  readonly remappedLoadsCount: number;
  readonly preservedPhysicalAssociationsCount: number;
  readonly hasEndOffsets: boolean;
  readonly blockedReason?: string;
  readonly commands: readonly StructuralCommand[];
}

export interface SupportConnectivitySummary {
  readonly totalComponents: number;
  readonly supportedComponents: number;
  readonly unsupportedComponentIds: readonly string[];
  readonly loadedUnsupportedComponentIds: readonly string[];
  readonly orphanSupportIds: readonly string[];
  readonly conflictingSupportNodeIds: readonly string[];
  readonly underdefinedSupportIds: readonly string[];
  readonly componentSupportMap: ReadonlyMap<string, readonly string[]>;
}

export interface ReleaseCompatibilityEntry {
  readonly releaseId: string;
  readonly memberId: string;
  readonly end: "start" | "end";
  readonly memberType: StructuralMember["type"];
  readonly releasedLocalDofs: readonly DegreeOfFreedom[];
  readonly globalReleaseDirections: readonly { readonly dof: DegreeOfFreedom; readonly axisGlobal: Vector }[];
  readonly status: "compatible" | "warning" | "incompatible";
  readonly findings: readonly string[];
}

export interface RigidLinkKinematicEvaluation {
  readonly linkId: string;
  readonly masterNodeId: string;
  readonly slaveNodeId: string;
  readonly geometricVectorR: Vector;
  readonly effectiveEccentricityR: Vector;
  readonly eccentricityMismatchM: number;
  readonly status: "valid" | "warning" | "error" | "inconclusive";
  readonly findings: readonly string[];
  readonly inCycle: boolean;
  readonly chainDepth: number;
  readonly conflictsWithSupport: boolean;
  readonly conflictsWithRelease: boolean;
}

export interface EndOffsetEvaluation {
  readonly memberId: string;
  readonly nodeToNodeLengthM: number;
  readonly deformableLengthM: number;
  readonly startNodePosition: Vector;
  readonly endNodePosition: Vector;
  readonly effectiveStartPosition: Vector;
  readonly effectiveEndPosition: Vector;
  readonly startOffsetGlobalM: Vector;
  readonly endOffsetGlobalM: Vector;
  readonly frame: "global" | "local";
  readonly status: "valid" | "warning" | "error";
  readonly findings: readonly string[];
  readonly overlapsRigidLinkIds: readonly string[];
}

export type MechanismScreeningStatus =
  | "no-issue-detected"
  | "potential-mechanism"
  | "unrestrained-component"
  | "constraint-conflict"
  | "insufficient-information"
  | "unsupported-configuration"
  | "numerical-verification-required";

export interface MechanismScreeningFinding {
  readonly id: string;
  readonly level: 1 | 2 | 3 | 4;
  readonly status: MechanismScreeningStatus;
  readonly severity: "error" | "warning" | "info";
  readonly componentId?: string;
  readonly entityIds: readonly string[];
  readonly code: string;
  readonly hypothesis: string;
  readonly detail: string;
  readonly limitation: string;
}

export interface MechanismScreeningReport {
  readonly overallStatus: MechanismScreeningStatus;
  readonly numericalStabilityVerified: false;
  readonly findings: readonly MechanismScreeningFinding[];
  readonly componentStatuses: ReadonlyMap<string, MechanismScreeningStatus>;
  readonly constraintRankSummary: readonly {
    readonly componentId: string;
    readonly rigidBodyDofs: 6;
    readonly supportConstraintRank: number;
    readonly deficientRigidModes: number;
  }[];
  readonly disclaimer: string;
}

export interface PotentialLoadPathReport {
  readonly inspectionKind: "potential-load-path-topological";
  readonly sourceKind: "load" | "node" | "member" | "surface" | "component" | "support" | "load-case";
  readonly sourceId: string;
  readonly originNodeIds: readonly string[];
  readonly reachableNodeIds: readonly string[];
  readonly reachableMemberIds: readonly string[];
  readonly reachableSurfaceIds: readonly string[];
  readonly reachableRigidLinkIds: readonly string[];
  readonly reachableSupportIds: readonly string[];
  readonly involvedComponentIds: readonly string[];
  readonly interrupted: boolean;
  readonly interruptionReason?: string;
  readonly ambiguousRelationIds: readonly string[];
  readonly releaseBoundaryMemberIds: readonly string[];
  readonly status: "supports-reachable" | "no-support-reachable" | "inconclusive";
  readonly disclaimer: string;
}

export interface ConnectivityReport {
  readonly engineVersion: "0.4.2";
  readonly modelId: string;
  readonly modelFingerprint: string;
  readonly topologicalFingerprint: string;
  readonly kinematicFingerprint: string;
  readonly graph: StructuralConnectivityGraph;
  readonly components: readonly ConnectedComponent[];
  readonly intersections: readonly IntersectionRecord[];
  readonly mergeCandidates: readonly MergeCandidateGroup[];
  readonly supportConnectivity: SupportConnectivitySummary;
  readonly releaseCompatibility: readonly ReleaseCompatibilityEntry[];
  readonly rigidLinkEvaluations: readonly RigidLinkKinematicEvaluation[];
  readonly endOffsetEvaluations: readonly EndOffsetEvaluation[];
  readonly mechanismScreening: MechanismScreeningReport;
  readonly durationMs: number;
  readonly cacheHit: boolean;
}

export type ConnectivityOverlayMode =
  | "none"
  | "connected-components"
  | "disconnected-nodes"
  | "potential-intersections"
  | "support-connectivity"
  | "release-visualization"
  | "rigid-links"
  | "end-offsets"
  | "potential-load-paths"
  | "mechanism-screening";
