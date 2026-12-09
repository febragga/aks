# AKS V0.3.3 — IFC Material Compatibility Matrix

This matrix defines exact extraction, unit normalization, provenance, and ambiguity behavior across **IFC2x3**, **IFC4**, and **IFC4.3 (experimental)** in `aks/src/lib/geogen/importers/ifc/{extract,properties}.ts`, `aks/src/lib/aks/structural/materials/ifc-material.ts`, and `aks/src/lib/aks/structural/ifc-adapter.ts`.

---

## 1. Material Entities & Associations

| IFC Entity / Relation | IFC2x3 | IFC4 | IFC4.3 | V0.3.3 Behavior |
|---|---|---|---|---|
| `IfcMaterial` | Yes | Yes | Yes | Mapped to `StructuralMaterial` (`id = importedId(modelScope, "IfcMaterial", null, expressId)`, `label = Name`, `ifcCategory = Category`, `provenance.origin = "ifc-declared"`). |
| `IfcRelAssociatesMaterial` | Yes | Yes | Yes | Already traversed via `index.materialDetails(expressId)` (`ifc/index.ts:67-85`). |
| `IfcMaterialProfileSet` / `Usage` / `IfcMaterialProfile` | No | Yes | Yes | Single resolved `IfcMaterial` binds cleanly; multiple distinct materials emit `ambiguous-property` (no silent picking of index 0). |
| `IfcMaterialLayerSet` / `Usage` / `IfcMaterialLayer` | Yes | Yes | Yes | Single-layer material resolves cleanly; multi-layer composite emits `ambiguous-property` and retains raw evidence in `retained`. |
| `IfcMaterialConstituentSet` / `IfcMaterialConstituent` | No | Yes | Yes | Single constituent resolves cleanly; multi-constituent (e.g., reinforced concrete with separate steel + concrete constituents) preserves raw references and emits `ambiguous-property` rather than guessing dominant stiffness. |
| `IfcMaterialList` | Yes | Deprecated | Deprecated | Single item resolves; multiple items emit `ambiguous-property`. |

---

## 2. Mechanical, Physical & Strength Property Sets

### 2.1 IFC4 & IFC4.3 (`IfcMaterialProperties` → `Properties: SET OF IfcProperty`)

| Property Set (`Name`) | Property Name | IFC Measure Type | Expected SI Dimension | AKS Target Field |
|---|---|---|---|---|
| `Pset_MaterialMechanical` | `YoungModulus` | `IfcModulusOfElasticityMeasure` | `MODULUSOFELASTICITYUNIT` or `PRESSUREUNIT` | `elastic.ePa` |
| `Pset_MaterialMechanical` | `ShearModulus` | `IfcModulusOfElasticityMeasure` | `MODULUSOFELASTICITYUNIT` or `PRESSUREUNIT` | `elastic.gPa` |
| `Pset_MaterialMechanical` | `PoissonRatio` | `IfcPositiveRatioMeasure` / `IfcRatioMeasure` | `NUMBERUNIT` | `elastic.poisson` |
| `Pset_MaterialMechanical` | `ThermalExpansionCoefficient` | `IfcThermalExpansionCoefficientMeasure` | `THERMALEXPANSIONCOEFFICIENTUNIT` | `thermalExpansionPerK` |
| `Pset_MaterialCommon` | `MassDensity` | `IfcMassDensityMeasure` | `MASSDENSITYUNIT` | `densityKgM3` |
| `Pset_MaterialConcrete` | `CompressiveStrength` | `IfcPressureMeasure` | `PRESSUREUNIT` | `strength.compressionPa` |
| `Pset_MaterialConcrete` | `StrengthClass` *(custom/common)* | `IfcLabel` | String | `structuralClass` |
| `Pset_MaterialSteel` | `YieldStress` | `IfcPressureMeasure` | `PRESSUREUNIT` | `strength.yieldPa` |
| `Pset_MaterialSteel` | `UltimateStress` | `IfcPressureMeasure` | `PRESSUREUNIT` | `strength.ultimatePa` |
| `Pset_MaterialWood` | `Species` / `StrengthClass` | `IfcLabel` | String | `structuralClass` (with orthotropic limitation note) |
| Custom `IfcMaterialProperties` | `TensileStrength` | `IfcPressureMeasure` | `PRESSUREUNIT` | `strength.tensionPa` (only when unit dimension is confirmed `PRESSUREUNIT`) |

### 2.2 IFC2x3 Typed Material Property Entities (**Required Fix in `extract.ts` & `properties.ts`**)

Currently `extract.ts:186` reads `ids("IFCMATERIALPROPERTIES")` and `properties.ts:118` discards any record lacking a `Properties` array. Phase B **must** support these official IFC2x3 entities:

| IFC2x3 Entity | Direct STEP Attributes | Dimension / SI Mapping | AKS Target Field |
|---|---|---|---|
| `IfcGeneralMaterialProperties` | `MassDensity` (`IfcMassDensityMeasure`) | `MASSDENSITYUNIT` | `densityKgM3` |
| `IfcMechanicalMaterialProperties` | `YoungModulus`, `ShearModulus`, `PoissonRatio`, `ThermalExpansionCoefficient` | `MODULUSOFELASTICITYUNIT` / `PRESSUREUNIT`, `NUMBERUNIT`, `THERMALEXPANSIONCOEFFICIENTUNIT` | `elastic.ePa`, `elastic.gPa`, `elastic.poisson`, `thermalExpansionPerK` |
| `IfcMechanicalConcreteMaterialProperties` | Inherits `IfcMechanicalMaterialProperties` + `CompressiveStrength` | `PRESSUREUNIT` | `strength.compressionPa` |
| `IfcMechanicalSteelMaterialProperties` | Inherits `IfcMechanicalMaterialProperties` + `YieldStress`, `UltimateStress` | `PRESSUREUNIT` | `strength.yieldPa`, `strength.ultimatePa` |
| `IfcExtendedMaterialProperties` | `Name`, `ExtendedProperties` (`SET OF IfcProperty`) | Same per-property unit conversion as IFC4 `Properties` | Preserved in `declared` + mapped if canonical names & dimensions match |

### 2.3 Required Implementation Changes in `ifc/extract.ts` & `ifc/properties.ts`
1. In `extract.ts`: collect express IDs across `["IFCMATERIALPROPERTIES", "IFCGENERALMATERIALPROPERTIES", "IFCMECHANICALMATERIALPROPERTIES", "IFCMECHANICALCONCRETEMATERIALPROPERTIES", "IFCMECHANICALSTEELMATERIALPROPERTIES", "IFCEXTENDEDMATERIALPROPERTIES"]` (deduplicated via `Set<number>` in case `web-ifc` returns subtypes under the supertype).
2. In `properties.ts`:
   - Add `"THERMALEXPANSIONCOEFFICIENT": "THERMALEXPANSIONCOEFFICIENTUNIT"` explicitly in `measureDimensions` (for clarity alongside the regex fallback).
   - Extend `readSet` to handle:
     - `ExtendedProperties` on `IfcExtendedMaterialProperties`, and
     - Direct scalar mechanical/general attributes on IFC2x3 typed `Ifc*MaterialProperties` records, resolving their project units from `units[dimension]` and marking `unitSource: "project"` (or `unitInfo: undefined` if the project omits that unit, so `ifc-adapter.ts` never guesses unit scales!).

---

## 3. Unit Conversion, Ambiguity & Non-Fabrication Rules

1. **Strict Unit Verification:** A numeric IFC property is promoted from `declared` to canonical SI (`elastic`, `strength`, `densityKgM3`, `thermalExpansionPerK`) **only** when `unitInfo` has a verified positive `siFactor` without temperature offset (`!siOffset`) and matches the expected physical dimension (`PRESSUREUNIT`/`MODULUSOFELASTICITYUNIT`, `MASSDENSITYUNIT`, `THERMALEXPANSIONCOEFFICIENTUNIT`, or `NUMBERUNIT` for `PoissonRatio`).
2. **Never Guess Missing Units:** If an IFC file defines `YoungModulus = 210000` without an explicit `IfcPropertySingleValue.Unit` and without `MODULUSOFELASTICITYUNIT` / `PRESSUREUNIT` in `IfcUnitAssignment`, preserve the raw value in `material.declared` with `siValue: undefined`, leave `elastic.ePa` undefined, and emit `missing-material-properties` — never guess MPa vs Pa!
3. **Conflicting Duplicates:** If multiple property sets attached to the same `IfcMaterial` declare different values for the same canonical property (e.g., `YoungModulus = 200 GPa` and `210 GPa`), keep **all** raw entries in `material.declared`, leave the conflicting canonical field `undefined`, and emit `ambiguous-property`.
4. **Category Normalization:** Infer `category` conservatively from `IfcMaterial.Category` / Pset type (`Pset_MaterialConcrete` / `IfcMechanicalConcreteMaterialProperties` → `"concrete"`, `Pset_MaterialSteel` / `IfcMechanicalSteelMaterialProperties` → `"structural-steel"`, `Pset_MaterialWood` → `"timber"`), otherwise keep `"generic"` and preserve the verbatim IFC string in `ifcCategory`. Never fabricate mechanical properties from a material's name (e.g., `"C30"` in `IfcMaterial.Name` alone must NEVER auto-populate $E$ or $f_{ck}$!).
5. **Physical-Only IFC Materials:** Analytical conversion continues binding materials strictly via analytical member associations; optionally, the Material Library's **"IFC"** shelf may inspect materials declared in the loaded physical IFC model (`index.byId` `IfcMaterial` records) as read-only source items that the user can **explicitly** import/copy into the active `StructuralProject` with full provenance!
