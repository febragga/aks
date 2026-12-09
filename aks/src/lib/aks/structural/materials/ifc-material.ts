import type { indexIfc } from "../../../geogen/importers/ifc/index.ts";
import type { IfcEntity } from "../../../geogen/importers/ifc/types.ts";
import { importedId, type DeclaredValue, type SourceReference, type StructuralMaterial } from "../model.ts";
import { constitutiveModels, type MaterialCategory, type MaterialPropertyKey, type MaterialPropertySource } from "./types.ts";
import { evaluateMaterial } from "./engine.ts";

const stress = ["PRESSUREUNIT", "MODULUSOFELASTICITYUNIT"];
const properties: Readonly<Record<string, readonly [MaterialPropertyKey, readonly string[]]>> = {
  YoungModulus: ["ePa", stress], ShearModulus: ["gPa", stress], BulkModulus: ["bulkPa", stress],
  PoissonRatio: ["poisson", ["NUMBERUNIT"]], MassDensity: ["densityKgM3", ["MASSDENSITYUNIT"]],
  SpecificWeight: ["unitWeightNPerM3", ["FORCEPERUNITVOLUMEUNIT", "UNITWEIGHTUNIT"]],
  ThermalExpansionCoefficient: ["thermalExpansionPerK", ["THERMALEXPANSIONCOEFFICIENTUNIT"]],
  CompressiveStrength: ["compressionPa", ["PRESSUREUNIT"]], TensileStrength: ["tensionPa", ["PRESSUREUNIT"]],
  YieldStress: ["yieldPa", ["PRESSUREUNIT"]], UltimateStress: ["ultimatePa", ["PRESSUREUNIT"]],
};

function classify(value: string): MaterialCategory | undefined {
  const words = value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().split(/[^a-z0-9]+/);
  const contains = (...terms: string[]) => terms.some((term) => words.includes(term));
  if (contains("composite", "composito", "cfrp", "gfrp", "frp")) return "composite";
  if (contains("wood", "timber", "madeira", "bois", "glulam", "clt")) return "timber";
  if (contains("masonry", "alvenaria", "maconnerie", "brick", "block", "brique", "tijolo")) return "masonry";
  if (contains("concrete", "concreto", "beton")) return "concrete";
  if (contains("rebar", "armature", "vergalhao")) return "reinforcement";
  if (contains("steel", "aco", "acier")) return "steel";
  if (contains("aluminium", "aluminum", "aluminio")) return "aluminum";
}

const isDirectionalCategory = (category?: MaterialCategory) => category === "timber" || category === "masonry" || category === "composite";
const isElasticKey = (key: MaterialPropertyKey) => ["ePa", "gPa", "bulkPa", "poisson"].includes(key);
const isMechanicalSet = (name: string) => /^Pset_MaterialMechanical$|^IfcMechanical(?:Concrete|Steel)?MaterialProperties$/i.test(name);

export function interpretIfcMaterial(index: ReturnType<typeof indexIfc>, root: IfcEntity, scope: string, sourceId: string) {
  const reference = (record: IfcEntity): SourceReference => ({
    sourceId, expressId: record.expressId, className: record.className, globalId: record.globalId ?? undefined,
  });
  const tree = index.materialTree([root]);
  const simple = root.className.toUpperCase() === "IFCMATERIAL";
  const composition = simple ? undefined : {
    root: reference(root), constituents: tree.filter((record) => record !== root).map(reference),
    attributes: root.attributes, records: tree.slice(1).map((record) => ({ reference: reference(record), attributes: record.attributes })),
  };
  const declared: Record<string, DeclaredValue> = {};
  const candidates = new Map<MaterialPropertyKey, { value: number; source: MaterialPropertySource; mechanical: boolean }[]>();
  const missingUnits = new Set<MaterialPropertyKey>();
  const classNames = new Set<string>();
  const models = new Set<string>();
  const sets = index.properties(root.expressId).filter(({ inherited }) => !inherited);
  for (const { set } of sets) for (const property of set.properties) {
    if (typeof property.value === "string" && ["StrengthClass", "StructuralGrade", "Grade"].includes(property.name) && property.value.trim()) {
      classNames.add(property.value);
    }
    if (property.name === "ConstitutiveModel" && typeof property.value === "string" && property.value.trim()) models.add(property.value.trim());
    if (typeof property.value !== "number" || !Number.isFinite(property.value)) continue;
    const info = property.unitInfo;
    const mapping = Object.hasOwn(properties, property.name) ? properties[property.name] : undefined;
    const scaled = info?.siFactor != null && info.siFactor > 0 && !info.siOffset
      ? property.value * info.siFactor : undefined;
    const siValue = scaled !== undefined && Number.isFinite(scaled) && (scaled !== 0 || property.value === 0)
      ? scaled : undefined;
    declared[set.name + "." + property.name + " #" + property.expressId + " / #" + set.expressId] = {
      value: property.value, unit: info?.label ?? property.unit ?? "",
      siValue: !mapping || mapping[1].includes(info?.dimension ?? "") ? siValue : undefined,
      reference: { sourceId, expressId: property.expressId, className: property.propertyClass ?? property.ifcType },
      attachedTo: reference(root),
      unitSource: property.unitSource,
    };
    if (!mapping || !simple) continue;
    const [key, dimensions] = mapping;
    if (siValue === undefined || !dimensions.includes(info?.dimension ?? "")) {
      missingUnits.add(key);
      continue;
    }
    const values = candidates.get(key) ?? [];
    values.push({ value: siValue, mechanical: isMechanicalSet(set.name), source: { method: "ifc", source: set.name + " #" + set.expressId,
      original: { value: property.value, unit: info!.label }, basis: "unspecified" } });
    candidates.set(key, values);
  }
  const values: Partial<Record<MaterialPropertyKey, number>> = {};
  const propertySources: Partial<Record<MaterialPropertyKey, MaterialPropertySource>> = {};
  const conflicts: MaterialPropertyKey[] = [];
  for (const [key, entries] of candidates) {
    const first = entries[0];
    if (entries.some(({ value }) => Math.abs(value - first.value) > 1e-12 * Math.max(Math.abs(value), Math.abs(first.value)))) conflicts.push(key);
    else if (!missingUnits.has(key)) {
      values[key] = first.value;
      propertySources[key] = first.source;
    }
  }
  const category = classify(typeof root.attributes.Category === "string" ? root.attributes.Category : "");
  const suggestedCategory = classify(root.name);
  const classifiers = sets.map(({ set }) => set.name);
  const typed = classifiers.some((name) => /^Pset_MaterialWood$/i.test(name)) ? "timber"
    : classifiers.some((name) => /^(Pset_MaterialConcrete|IfcMechanicalConcreteMaterialProperties)$/i.test(name)) ? "concrete"
    : classifiers.some((name) => /^(Pset_MaterialSteel|IfcMechanicalSteelMaterialProperties)$/i.test(name)) ? "steel" : undefined;
  const directional = isDirectionalCategory(category) ? category : isDirectionalCategory(typed) ? typed
    : isDirectionalCategory(suggestedCategory) ? suggestedCategory : undefined;
  const normalized = composition ? "composite" : directional ?? category ?? typed ?? "generic";
  const declaredModel = models.size === 1 ? [...models][0] : undefined;
  const recognizedModel = constitutiveModels.find((model) => model === declaredModel?.toLowerCase());
  const material: StructuralMaterial = {
    id: importedId(scope, root.className, index.persistentGuid(root), root.expressId), label: root.name,
    provenance: { origin: "ifc-declared", references: [reference(root)] }, imported: true, category: normalized,
    constitutiveModel: composition ? "composite" : directional
      ? directional === "timber" ? "linear-orthotropic" : "unspecified" : recognizedModel ?? "unspecified",
    suggestedCategory,
    ifcConstitutiveModel: declaredModel,
    structuralClass: classNames.size === 1 ? [...classNames][0] : undefined,
    elastic: { ePa: values.ePa, gPa: values.gPa, bulkPa: values.bulkPa, poisson: values.poisson },
    strength: { compressionPa: values.compressionPa, tensionPa: values.tensionPa, yieldPa: values.yieldPa, ultimatePa: values.ultimatePa },
    densityKgM3: values.densityKgM3, unitWeightNPerM3: values.unitWeightNPerM3,
    thermalExpansionPerK: values.thermalExpansionPerK, propertySources, declared, composition, ifcAttributes: root.attributes,
    importConflicts: conflicts.length ? conflicts : undefined,
  };
  const supportedCategory = ["steel", "reinforcement", "concrete", "aluminum"].includes(normalized);
  const mechanicalKeys = [...candidates].filter(([key, entries]) =>
    isElasticKey(key) && values[key] !== undefined && entries.some(({ mechanical }) => mechanical));
  const isotropicCandidate = { ...material, constitutiveModel: "linear-isotropic", idealizationSource: "ifc-category-and-mechanical-pset" as const };
  return {
    material: models.size === 0 && supportedCategory && mechanicalKeys.length >= 2
      && evaluateMaterial(isotropicCandidate).readiness.linearIsotropicElastic ? isotropicCandidate : material,
    missingUnits: [...missingUnits], conflicts, ambiguousClass: classNames.size > 1 || models.size > 1,
  };
}
