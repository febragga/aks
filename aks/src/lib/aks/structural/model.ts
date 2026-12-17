import type { MaterialCatalogReference, MaterialDiagnosticCode, MaterialPropertyKey, MaterialPropertySource } from "./materials/types.ts";

export type Vector = readonly [number, number, number];
export type Point2 = readonly [number, number];

export interface Frame {
  readonly origin: Vector;
  readonly x: Vector;
  readonly y: Vector;
  readonly z: Vector;
  readonly basis: "declared" | "derived";
}

export interface SourceReference {
  readonly sourceId: string;
  readonly className: string;
  readonly expressId: number;
  readonly globalId?: string;
}

export interface Provenance {
  readonly origin: "ifc-declared" | "ifc-derived" | "user" | "parametric" | "catalog" | "cad" | "computed" | "assumed" | "unknown";
  readonly confidence?: "verified-data" | "partial" | "unknown";
  readonly method?: string;
  readonly references?: readonly SourceReference[];
}

export interface SourceUnit {
  readonly unit: string;
  readonly siFactor: number | null;
  readonly siOffset?: number;
}

export interface StructuralSource {
  readonly id: string;
  readonly revisionId: string;
  readonly format: "ifc" | "manual" | "parametric" | "cad";
  readonly name: string;
  readonly schema?: string;
  readonly sha256?: string;
  readonly units?: Readonly<Record<string, SourceUnit>>;
  readonly crs?: string;
}

export interface Entity {
  readonly id: string;
  readonly label: string;
  readonly provenance: Provenance;
}

export interface StructuralNode extends Entity {
  readonly position: Vector;
}

export type MemberType = "generic" | "beam" | "column" | "frame" | "truss" | "cable" | "rigid-link" | "spring";
export interface StructuralMember extends Entity {
  readonly startNodeId: string;
  readonly endNodeId: string;
  readonly type: MemberType;
  readonly declaredType?: string;
  readonly referenceZ?: Vector;
  readonly rollRad?: number;
  readonly sectionId?: string;
  readonly sectionRotationRad?: number;
  readonly sectionReflected?: boolean;
  readonly materialId?: string;
  readonly endOffsetsM?: Readonly<{ start?: Vector; end?: Vector }>;
  readonly endOffsetsFrame?: "global" | "local";
  readonly unresolvedEndOffsets?: true;
  readonly parentMemberId?: string;
  readonly ifcMaterialAssociations?: readonly SourceReference[];
}

export type SourceAttributes = Readonly<Record<string, string | number | boolean | null | readonly (string | number | boolean | null)[]>>;
export interface LegacyStructuralSurface extends Entity {
  readonly type: "surface" | "plate" | "shell" | "membrane";
  readonly contoursM?: readonly (readonly Vector[])[];
  readonly placement?: Frame;
  readonly attributes?: SourceAttributes;
}

export type SurfaceKind = "slab" | "wall" | "foundation-slab" | "roof-slab" | "ramp" | "generic";
export type SurfaceBehavior = "plate" | "membrane" | "shell" | "unspecified";
export type SurfaceReference = { readonly kind: "top" | "middle" | "bottom" }
  | { readonly kind: "custom"; readonly offsetM: number };
export type SurfaceConfirmation = "proposed" | "confirmed";
export type SurfaceDomain = { readonly kind: "point"; readonly point: Point2 }
  | { readonly kind: "line"; readonly start: Point2; readonly end: Point2 };

export interface SurfaceOpening extends Entity {
  readonly kind: "through" | "recess" | "niche" | "interference" | "candidate";
  readonly loop: readonly Point2[];
  readonly confirmation: SurfaceConfirmation;
}

export interface SurfaceConnection extends Entity {
  readonly target: { readonly kind: "node" | "member" | "surface"; readonly id: string };
  readonly domain: SurfaceDomain;
  readonly targetDomain?: SurfaceDomain;
  readonly memberInterval?: readonly [number, number];
  readonly eccentricityM?: Vector;
  readonly continuity: "contact" | "undefined" | "rigid" | "released" | "elastic";
  readonly conditions?: DofConditions;
  readonly frame?: "global" | "surface-local";
  readonly confirmation: SurfaceConfirmation;
}

export interface SurfaceBoundaryCondition extends Entity {
  readonly kind: "point-support" | "line-support" | "edge-restraint" | "free-edge";
  readonly domain: SurfaceDomain;
  readonly conditions: DofConditions;
  readonly frame: "global" | "surface-local";
}

export interface PlanarStructuralSurface extends Entity {
  readonly type: "planar";
  readonly physicalKind: SurfaceKind;
  readonly behavior: SurfaceBehavior;
  readonly frame: Frame;
  readonly outer: readonly Point2[];
  readonly sectionId?: string;
  readonly reference: SurfaceReference;
  readonly openings: readonly SurfaceOpening[];
  readonly connections: readonly SurfaceConnection[];
  readonly boundaries: readonly SurfaceBoundaryCondition[];
  readonly confirmation: SurfaceConfirmation;
  readonly metadata?: SourceAttributes;
}

export type StructuralSurface = LegacyStructuralSurface | PlanarStructuralSurface;

export interface SurfaceLayer {
  readonly id: string;
  readonly label: string;
  readonly thicknessM: number;
  readonly materialId?: string;
}

export interface SurfaceSection extends Entity {
  readonly family: "homogeneous-constant" | "multilayer";
  readonly thicknessM: number;
  readonly materialId?: string;
  readonly layers?: readonly SurfaceLayer[];
  readonly constitutiveModel: "linear-elastic-isotropic" | "unspecified";
  readonly assumptions?: readonly string[];
  readonly metadata?: SourceAttributes;
}

export interface SectionGeometry {
  readonly outer: readonly (readonly Point2[])[];
  readonly holes: readonly (readonly Point2[])[];
  readonly toleranceM: number;
  readonly referenceOriginM?: Point2;
  readonly approximated?: boolean;
  readonly maxChordDeviationM?: number;
}

export type DxfUnit = "mm" | "cm" | "m" | "in" | "ft";

export interface DxfRepair {
  readonly ends: readonly [Point2, Point2];
  readonly midpoint: Point2;
  readonly distanceM: number;
}

export interface DxfCurveTrace {
  readonly entityId: string;
  readonly kind: "ARC" | "CIRCLE" | "bulge";
  readonly centerM: Vector;
  readonly radiusM: number;
  readonly normal: Vector;
  readonly startDirection: Vector;
  readonly sweepRad: number;
  readonly chordDeviationM: number;
}

export interface CustomSectionImportMetadata {
  readonly format: "dxf";
  readonly fileName: string;
  readonly sha256?: string;
  readonly version?: string;
  readonly declaredUnitCode?: number;
  readonly confirmedUnit: DxfUnit;
  readonly metersPerUnit: number;
  readonly originWcsM: Vector;
  readonly yAxisWcs: Vector;
  readonly zAxisWcs: Vector;
  readonly planarDeviationM: number;
  readonly planarityToleranceM: number;
  readonly coincidenceToleranceM: number;
  readonly sourceEntityCount: number;
  readonly unsupportedEntityCount: number;
  readonly selectedLayers: readonly string[];
  readonly selectedEntityIds: readonly string[];
  readonly regionIndex?: number;
  readonly duplicateSegmentsRemoved: number;
  readonly degenerateSegmentsRemoved: number;
  readonly maxCoincidenceShiftM: number;
  readonly advancedProperties: "unavailable";
  readonly repairs: readonly DxfRepair[];
  readonly curves: readonly DxfCurveTrace[];
}

export type SectionFamily = "rectangle" | "square" | "circle" | "ellipse" | "triangle"
  | "i" | "channel" | "angle" | "tee" | "zee" | "rhs" | "shs" | "chs";

export interface SectionDefinition {
  readonly family: SectionFamily;
  readonly dimensionsM: Readonly<Record<string, number>>;
}

export interface SectionCatalogReference {
  readonly id: string;
  readonly source: string;
  readonly edition: string;
  readonly url: string;
  readonly region: string;
  readonly originalUnits: string;
  readonly license: string;
}

export interface SectionProperties {
  readonly areaM2?: number;
  readonly centroidM?: Point2;
  readonly iyM4?: number;
  readonly izM4?: number;
  readonly iyzM4?: number;
  readonly principalRotationRad?: number;
  readonly torsionM4?: number;
  readonly elasticModulusYM3?: number;
  readonly elasticModulusZM3?: number;
  readonly shearAreaYM2?: number;
  readonly shearAreaZM2?: number;
  readonly warpingM6?: number;
}

export interface StructuralSection extends Entity {
  readonly category: "ifc" | "parametric" | "catalog" | "custom";
  readonly profileType?: string;
  readonly dimensionsM?: Readonly<Record<string, number>>;
  readonly geometry?: SectionGeometry;
  readonly properties?: SectionProperties;
  readonly attributes?: SourceAttributes;
  readonly definition?: SectionDefinition;
  readonly revision?: number;
  readonly catalog?: SectionCatalogReference;
  /** Position of profile origin in source transverse coordinates. */
  readonly placement?: Readonly<{ originM: Point2; rotationRad: number }>;
  readonly useSourceOrigin?: boolean;
  readonly insertionM?: Point2;
  readonly customImport?: CustomSectionImportMetadata;
}

export interface DeclaredValue {
  readonly value: number;
  readonly unit: string;
  readonly siValue?: number;
  readonly reference?: SourceReference;
  readonly attachedTo?: SourceReference;
  readonly unitSource?: "explicit" | "project" | "dimensionless";
}

export interface StructuralMaterial extends Entity {
  readonly category?: string;
  readonly suggestedCategory?: string;
  readonly ifcConstitutiveModel?: string;
  readonly idealizationSource?: "ifc-category-and-mechanical-pset" | "user-confirmed";
  readonly structuralClass?: string;
  readonly constitutiveModel?: string;
  readonly elastic?: Readonly<{ ePa?: number; gPa?: number; poisson?: number; bulkPa?: number }>;
  readonly strength?: Readonly<{ compressionPa?: number; tensionPa?: number; yieldPa?: number; ultimatePa?: number }>;
  readonly densityKgM3?: number;
  readonly unitWeightNPerM3?: number;
  readonly thermalExpansionPerK?: number;
  readonly declared?: Readonly<Record<string, DeclaredValue>>;
  readonly propertySources?: Readonly<Partial<Record<MaterialPropertyKey, MaterialPropertySource>>>;
  readonly catalog?: MaterialCatalogReference;
  readonly appearance?: Readonly<{ colorHex: string }>;
  readonly revision?: number;
  readonly notes?: string;
  readonly extendedParameters?: Readonly<Record<string, number | string | boolean>>;
  /** Identity of the imported definition, independent of editable copies and property provenance. */
  readonly imported?: true;
  readonly composition?: Readonly<{ root: SourceReference; constituents: readonly SourceReference[];
    attributes: SourceAttributes; records?: readonly { readonly reference: SourceReference; readonly attributes: SourceAttributes }[] }>;
  readonly importConflicts?: readonly MaterialPropertyKey[];
  readonly ifcAttributes?: SourceAttributes;
}

export type DegreeOfFreedom = "tx" | "ty" | "tz" | "rx" | "ry" | "rz";
export type DofCondition = { readonly type: "free" | "fixed" | "unknown" }
  | { readonly type: "spring"; readonly stiffness: number };
export type DofConditions = Readonly<Partial<Record<DegreeOfFreedom, DofCondition>>>;
export type SupportPreset = "fixed" | "pinned" | "roller-x" | "roller-y" | "roller-z"
  | "roller-normal-z" | "elastic" | "oriented" | "custom";
export type ReleasePreset = "pinned-bending" | "pinned-ry" | "pinned-rz"
  | "axial-slider" | "torsion-free" | "partial-spring" | "custom";

export interface StructuralConnection extends Entity {
  readonly memberId: string;
  readonly nodeId: string;
  readonly end?: "start" | "end";
  readonly status: "declared" | "proposed";
  readonly conditions?: DofConditions;
  readonly frame?: Frame;
  readonly eccentricityM?: Vector;
}
export type RigidLinkKind = "rigid-full" | "rigid-translational" | "diaphragm-xy" | "custom";
export interface StructuralRigidLink extends Entity {
  readonly masterNodeId: string;
  readonly slaveNodeId: string;
  readonly eccentricityM?: Vector;
  readonly kind: RigidLinkKind;
  readonly dofs: readonly DegreeOfFreedom[];
  readonly frame: "global" | "local" | Frame;
  readonly physicalReferences?: readonly SourceReference[];
  readonly notes?: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface StructuralSupport extends Entity {
  readonly target: { readonly kind: "node" | "member" | "surface"; readonly id: string };
  readonly conditions: DofConditions;
  readonly frame?: Frame;
  readonly preset?: SupportPreset;
  readonly notes?: string;
}
export interface MemberRelease extends Entity {
  readonly memberId: string;
  readonly end: "start" | "end";
  readonly conditions: DofConditions;
  readonly preset?: ReleasePreset;
  readonly notes?: string;
}

export interface LoadCase extends Entity {
  readonly category?: string;
  readonly description?: string;
  readonly unavailableActions?: readonly SourceReference[];
}
export type MemberSpanBasis = "clear-span" | "centerline";
export type MemberPositionBasis = "relative" | "absolute-m";
export type LoadLengthMetric = { readonly kind: "true" }
  | { readonly kind: "projected"; readonly projectionAxis: "global-x" | "global-y" | "global-z" | Vector };
export type SurfaceAreaBasis = "actual-surface" | "projected-horizontal";
export type LoadTransferStrategyId = "one-way" | "two-way-tributary" | "direct" | "fem-surface" | "recommended";
export type LoadActiveRepresentation = "member-equivalent" | "fem-surface";
export interface SurfaceLoadTransferConfig {
  readonly strategy: LoadTransferStrategyId;
  readonly spanDirectionLocal?: Point2;
  readonly supportMemberIds?: readonly string[];
  readonly activeRepresentation?: LoadActiveRepresentation;
  readonly eligible?: boolean;
}
export type SurfaceLoadVariation =
  | {
      readonly kind: "linear";
      readonly referenceLocal: Point2;
      readonly gradientXPaPerM: Vector;
      readonly gradientYPaPerM: Vector;
    }
  | {
      readonly kind: "unsupported";
      readonly description?: string;
    };
export type SelfWeightScope =
  | { readonly mode: "all-members" }
  | { readonly mode: "members"; readonly memberIds: readonly string[] }
  | { readonly mode: "all-surfaces" }
  | { readonly mode: "surfaces"; readonly surfaceIds: readonly string[] }
  | { readonly mode: "all-structural" };
export type StructuralLoadAction =
  | { readonly type: "point"; readonly forceN?: Vector; readonly momentNm?: Vector; readonly positionM?: number;
      readonly position?: number; readonly positionBasis?: MemberPositionBasis; readonly spanBasis?: MemberSpanBasis }
  | { readonly type: "line"; readonly forceNPerM?: Vector; readonly endForceNPerM?: Vector;
      readonly momentNmPerM?: Vector; readonly endMomentNmPerM?: Vector;
      readonly startPosition?: number; readonly endPosition?: number; readonly positionBasis?: MemberPositionBasis;
      readonly spanBasis?: MemberSpanBasis; readonly lengthMetric?: LoadLengthMetric }
  | { readonly type: "surface"; readonly pressurePa: Vector; readonly areaBasis?: SurfaceAreaBasis;
      readonly regionM?: readonly Vector[]; readonly regionLocal?: readonly Point2[];
      readonly variation?: SurfaceLoadVariation }
  | { readonly type: "surface-line"; readonly startLocal: Point2; readonly endLocal: Point2;
      readonly forceNPerM: Vector; readonly endForceNPerM?: Vector;
      readonly momentNmPerM?: Vector; readonly endMomentNmPerM?: Vector }
  | { readonly type: "surface-point"; readonly pointLocal: Point2;
      readonly forceN?: Vector; readonly momentNm?: Vector }
  | { readonly type: "temperature"; readonly changeK: number; readonly gradientBasis?: "face-delta-k" | "gradient-k-per-m";
      readonly deltaY?: number; readonly deltaZ?: number; readonly spanBasis?: MemberSpanBasis }
  | { readonly type: "displacement"; readonly translationM?: Vector; readonly rotationRad?: Vector }
  | { readonly type: "self-weight"; readonly accelerationMS2: Vector; readonly factor?: number; readonly spanBasis?: MemberSpanBasis;
      readonly scope?: SelfWeightScope };
export interface StructuralLoad extends Entity {
  readonly caseId?: string;
  readonly target: { readonly kind: "node" | "member" | "surface" | "model"; readonly id: string };
  readonly frame: "global" | "local" | Frame;
  readonly action: StructuralLoadAction;
  readonly active?: boolean;
  readonly transfer?: SurfaceLoadTransferConfig;
  readonly notes?: string;
  readonly sourceActionId?: string;
  readonly declared?: Readonly<Record<string, DeclaredValue>>;
}
export interface LoadCombination extends Entity {
  readonly factors: readonly { readonly caseId: string; readonly factor: number; readonly reference?: SourceReference }[];
  readonly method?: "linear-superposition";
  readonly limitState?: "uls" | "sls" | "custom";
  readonly notes?: string;
}

export interface PhysicalAssociation {
  readonly analyticalId: string;
  readonly physical: SourceReference;
  readonly relation: SourceReference;
  readonly method: "ifc-explicit" | "ifc-derived";
}

export interface RetainedRecord extends Entity {
  readonly attributes: SourceAttributes;
  readonly representationIds: readonly number[];
}

export type DiagnosticCode = MaterialDiagnosticCode
  | "invalid-position" | "invalid-reference" | "short-member" | "isolated-node" | "coincident-nodes"
  | "duplicate-member" | "invalid-frame" | "missing-section" | "missing-material" | "missing-section-properties"
  | "missing-material-properties" | "unknown-length-unit" | "unsupported-representation" | "unsupported-record"
  | "unresolved-connection" | "unassigned-items" | "ambiguous-assignment" | "ambiguous-property"
  | "physical-only" | "partial-conditions"
  | "missing-load-units" | "ambiguous-projected-load"
  | "modified-from-ifc" | "non-transferable-property" | "conflicting-boundary-condition"
  | "invalid-section-geometry" | "unsupported-section-geometry" | "missing-section-torsion" | "invalid-section-orientation"
  | "affected-adjacent-members" | "apparent-crossing-rejected";

export interface StructuralDiagnostic {
  readonly code: DiagnosticCode;
  readonly category: "integrity" | "geometry" | "import" | "readiness" | "authoring";
  readonly severity: "error" | "warning" | "info";
  readonly entityId?: string;
  readonly evidence?: readonly (string | number)[];
  readonly provenance: Provenance;
}

export interface StructuralGroup extends Entity {
  readonly entityIds: readonly string[];
  readonly visible?: boolean;
  readonly color?: string;
}

export interface EntitySnapshot {
  readonly label: string;
  readonly position?: Vector;
  readonly startNodeId?: string;
  readonly endNodeId?: string;
  readonly type?: MemberType;
  readonly referenceZ?: Vector;
  readonly rollRad?: number;
  readonly sectionAssignment?: Readonly<{ sectionId?: string; rotationRad?: number; reflected?: boolean }>;
  readonly materialAssignment?: Readonly<{ materialId?: string }>;
}

export interface EntityModification {
  readonly entityId: string;
  readonly kind: "node" | "member";
  readonly original: EntitySnapshot;
  readonly modifiedAt: string;
  readonly reason?: string;
}

export type CPlanePreset =
  | "world-xy" | "world-xz" | "world-yz"
  | "top" | "bottom" | "front" | "back" | "left" | "right"
  | "custom";

export interface ConstructionPlaneData {
  readonly id: string;
  readonly label: string;
  readonly preset: CPlanePreset;
  readonly origin: Vector;
  readonly u: Vector;
  readonly v: Vector;
  readonly normal: Vector;
}

export interface StructuralGridSettings {
  readonly visible: boolean;
  readonly snapEnabled: boolean;
  readonly majorSpacingM: number;
  readonly minorSpacingM: number;
  readonly subdivisions: number;
  readonly extentM: number;
}

export interface ModelingSettings {
  readonly cplane?: ConstructionPlaneData;
  readonly grid?: StructuralGridSettings;
  readonly polarIncrementDeg?: number;
}

export interface StructuralModel extends Entity {
  readonly nodes: readonly StructuralNode[];
  readonly members: readonly StructuralMember[];
  readonly surfaces: readonly StructuralSurface[];
  readonly surfaceSections?: readonly SurfaceSection[];
  readonly sections: readonly StructuralSection[];
  readonly materials: readonly StructuralMaterial[];
  readonly connections: readonly StructuralConnection[];
  readonly supports: readonly StructuralSupport[];
  readonly releases: readonly MemberRelease[];
  readonly loadCases: readonly LoadCase[];
  readonly loads: readonly StructuralLoad[];
  readonly combinations: readonly LoadCombination[];
  readonly physicalAssociations: readonly PhysicalAssociation[];
  readonly retained: readonly RetainedRecord[];
  readonly importDiagnostics: readonly StructuralDiagnostic[];
  readonly rigidLinks?: readonly StructuralRigidLink[];
  readonly groups?: readonly StructuralGroup[];
  readonly modifications?: readonly EntityModification[];
}

export const CURRENT_SCHEMA_VERSION = 1 as const;

export interface StructuralProject {
  readonly id: string;
  readonly revisionId: string;
  readonly schemaVersion: 1;
  readonly name: string;
  readonly units: "SI";
  readonly displayLength: "m" | "mm" | "cm";
  readonly coordinateSystem: "right-handed-z-up";
  readonly toleranceM: number;
  readonly sources: readonly StructuralSource[];
  readonly models: readonly StructuralModel[];
  readonly modeling?: ModelingSettings;
}

export const geometryToleranceM = 1e-8;
export const userProvenance: Provenance = { origin: "user" };

export function emptyStructuralModel(id: string, label: string, provenance: Provenance): StructuralModel {
  return {
    id, label, provenance, nodes: [], members: [], surfaces: [], sections: [], materials: [], connections: [],
    supports: [], releases: [], loadCases: [], loads: [], combinations: [], physicalAssociations: [], retained: [],
    importDiagnostics: [],
  };
}

export function newStructuralProject(name: string, id = crypto.randomUUID() as string): StructuralProject {
  return {
    id, revisionId: id + "/1", schemaVersion: 1, name, units: "SI", displayLength: "m",
    coordinateSystem: "right-handed-z-up", toleranceM: geometryToleranceM,
    sources: [], models: [emptyStructuralModel(id + "/manual", name, userProvenance)],
  };
}

export function importedId(scopeId: string, className: string, globalId: string | null, expressId: number) {
  return [scopeId, className, globalId ?? "#" + expressId].map(encodeURIComponent).join("/");
}
