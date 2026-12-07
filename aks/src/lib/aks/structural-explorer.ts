import type { IfcEntity, IfcScalar } from "../geogen/importers/ifc/types.ts";
import { effectiveIfcProperties, type indexIfc } from "../geogen/importers/ifc/index.ts";
import type {
  DeclaredProfileSummary,
  LoadBearingEvidence,
  StructuralElementRecord,
  StructuralQuantityEntry,
} from "./contracts.ts";

type IfcIndex = ReturnType<typeof indexIfc>;

export const STRUCTURAL_CANDIDATE_CLASSES = new Set([
  "IfcBeam",
  "IfcBeamStandardCase",
  "IfcColumn",
  "IfcColumnStandardCase",
  "IfcMember",
  "IfcMemberStandardCase",
  "IfcPlate",
  "IfcPlateStandardCase",
  "IfcSlab",
  "IfcSlabStandardCase",
  "IfcSlabElementedCase",
  "IfcWall",
  "IfcWallStandardCase",
  "IfcWallElementedCase",
  "IfcFooting",
  "IfcPile",
  "IfcReinforcingBar",
  "IfcReinforcingMesh",
  "IfcTendon",
  "IfcTendonAnchor",
  "IfcBuildingElementProxy",
]);

const PROFILE_DIMENSION_KEYS = [
  "OverallDepth",
  "OverallWidth",
  "WebThickness",
  "FlangeThickness",
  "FilletRadius",
  "XDim",
  "YDim",
  "Radius",
  "WallThickness",
  "Depth",
  "Width",
  "Thickness",
  "TopFlangeWidth",
  "BottomFlangeWidth",
  "TopFlangeThickness",
  "BottomFlangeThickness",
  "ProfileType",
];

const STRUCTURAL_PROP_PATTERN =
  /^(LoadBearing|IsExternal|Span|Slope|PitchAngle|Roll|Reference|ThermalTransmittance|StrengthClass|ConcreteCover|ExposureClass|FireRating|NominalDiameter|BarSurface|SteelGrade|CrossSectionArea|MomentOfInertia|SectionModulus)/i;

function scalarString(value: IfcScalar | readonly IfcScalar[] | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return null;
}

function extractProfiles(materials: readonly IfcEntity[]): DeclaredProfileSummary[] {
  const profiles: DeclaredProfileSummary[] = [];
  const seen = new Set<number>();
  for (const entity of materials) {
    if (seen.has(entity.expressId)) continue;
    const isProfileDef = /ProfileDef$/i.test(entity.className);
    const isMaterialProfile = entity.className === "IfcMaterialProfile";
    if (!isProfileDef && !isMaterialProfile) continue;
    seen.add(entity.expressId);
    const dims: Record<string, number | string> = {};
    for (const key of PROFILE_DIMENSION_KEYS) {
      const raw = entity.attributes[key];
      if (typeof raw === "number" && Number.isFinite(raw)) dims[key] = raw;
      else if (typeof raw === "string" && raw.trim()) dims[key] = raw.trim();
    }
    const profileName =
      scalarString(entity.attributes.ProfileName) ??
      scalarString(entity.attributes.Name) ??
      entity.name;
    profiles.push({
      expressId: entity.expressId,
      className: entity.className,
      name: profileName,
      dimensions: dims,
      provenance: `#${entity.expressId} (${entity.className})`,
    });
  }
  return profiles;
}

export interface StructuralExplorerSummary {
  readonly totalCandidates: number;
  readonly declaredStructural: number;
  readonly declaredNonStructural: number;
  readonly undeclaredLoadBearing: number;
  readonly withMaterial: number;
  readonly withProfile: number;
  readonly withQuantities: number;
  readonly withAnalyticalLink: number;
  readonly countsByClass: Readonly<Record<string, number>>;
  readonly elements: readonly StructuralElementRecord[];
}

export interface BuildStructuralExplorerOptions {
  readonly index: IfcIndex;
  readonly expressToComponent?: ReadonlyMap<number, string>;
  readonly geometryExpressIds?: ReadonlySet<number>;
}

/**
 * Inspects physical IFC entities for structural engineering metadata without assuming
 * that every Beam/Column/Slab/Wall is load-bearing and without fabricating properties.
 */
export function buildStructuralExplorer({
  index,
  expressToComponent,
  geometryExpressIds,
}: BuildStructuralExplorerOptions): StructuralExplorerSummary {
  const elements: StructuralElementRecord[] = [];
  const countsByClass: Record<string, number> = Object.create(null);

  let declaredStructural = 0;
  let declaredNonStructural = 0;
  let undeclaredLoadBearing = 0;
  let withMaterial = 0;
  let withProfile = 0;
  let withQuantities = 0;
  let withAnalyticalLink = 0;

  for (const entity of index.byId.values()) {
    if (entity.kind !== "product") continue;
    const isCandidateClass = STRUCTURAL_CANDIDATE_CLASSES.has(entity.className);
    const effectiveProps = effectiveIfcProperties(index.properties(entity.expressId));

    let loadBearing: LoadBearingEvidence = "undeclared";
    let loadBearingProvenance: string | null = null;
    let isExternal: boolean | null = null;
    const quantities: StructuralQuantityEntry[] = [];
    const structuralProperties: StructuralQuantityEntry[] = [];

    for (const { set, property, inherited } of effectiveProps) {
      const originLabel = `${set.name}.${property.name}${inherited ? " (type)" : ""}`;
      if (property.name === "LoadBearing" && typeof property.value === "boolean") {
        loadBearing = property.value ? "declared-structural" : "declared-non-structural";
        loadBearingProvenance = originLabel;
      }
      if (property.name === "IsExternal" && typeof property.value === "boolean") {
        isExternal = property.value;
      }
      const flatValue: string | number | boolean | null = Array.isArray(property.value)
        ? property.value.join(", ")
        : (property.value as string | number | boolean | null);
      if (set.kind === "quantities") {
        quantities.push({
          setName: set.name,
          name: property.name,
          value: flatValue,
          unit: property.unitInfo?.label ?? property.unit ?? null,
          provenance: originLabel,
        });
      } else if (STRUCTURAL_PROP_PATTERN.test(property.name) || /Struct/i.test(set.name)) {
        structuralProperties.push({
          setName: set.name,
          name: property.name,
          value: flatValue,
          unit: property.unitInfo?.label ?? property.unit ?? null,
          provenance: originLabel,
        });
      }
    }

    // Include elements that are structural candidate classes OR explicitly declare LoadBearing=true
    if (!isCandidateClass && loadBearing !== "declared-structural") continue;

    const pathIds = index.path(entity.expressId);
    const storey = pathIds
      .map((id) => index.byId.get(id))
      .findLast((item) => item?.className === "IfcBuildingStorey");
    const typeId = index.typeIds(entity.expressId)[0];
    const typeEntity = typeId !== undefined ? index.byId.get(typeId) : undefined;
    const materialEntities = index.materialDetails(entity.expressId);
    const materialNames = [
      ...new Set(
        materialEntities
          .filter((item) => item.className === "IfcMaterial")
          .map((item) => item.name)
          .filter(Boolean)
      ),
    ];
    const profiles = extractProfiles(materialEntities);
    const incident = index.incident.get(entity.expressId) ?? [];
    const linkedAnalyticalIds = [
      ...new Set(
        incident.flatMap((edge) => {
          const otherId = edge.from === entity.expressId ? edge.to : edge.from;
          const other = index.byId.get(otherId);
          return other && other.className.startsWith("IfcStructural") ? [otherId] : [];
        })
      ),
    ];

    const hasGeometry =
      geometryExpressIds?.has(entity.expressId) ??
      Boolean(entity.representation !== null && expressToComponent?.has(entity.expressId));

    countsByClass[entity.className] = (countsByClass[entity.className] ?? 0) + 1;
    if (loadBearing === "declared-structural") declaredStructural++;
    else if (loadBearing === "declared-non-structural") declaredNonStructural++;
    else undeclaredLoadBearing++;
    if (materialNames.length > 0) withMaterial++;
    if (profiles.length > 0) withProfile++;
    if (quantities.length > 0) withQuantities++;
    if (linkedAnalyticalIds.length > 0) withAnalyticalLink++;

    elements.push({
      expressId: entity.expressId,
      componentId: expressToComponent?.get(entity.expressId) ?? null,
      globalId: entity.globalId,
      className: entity.className,
      name: entity.name,
      typeName: typeEntity?.name ?? null,
      predefinedType:
        scalarString(entity.attributes.PredefinedType) ??
        scalarString(typeEntity?.attributes.PredefinedType) ??
        null,
      storeyName: storey?.name ?? null,
      loadBearing,
      loadBearingProvenance,
      isExternal,
      materials: materialNames,
      profiles,
      quantities,
      structuralProperties,
      relationshipCount: incident.length,
      hasGeometry,
      linkedAnalyticalIds,
    });
  }

  return {
    totalCandidates: elements.length,
    declaredStructural,
    declaredNonStructural,
    undeclaredLoadBearing,
    withMaterial,
    withProfile,
    withQuantities,
    withAnalyticalLink,
    countsByClass,
    elements,
  };
}
