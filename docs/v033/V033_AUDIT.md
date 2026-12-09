# AKS V0.3.3 — Technical Audit (Phase A)

- **Product:** AKS — Architecture, Knowledge & Structures (`aks@0.3.2`)
- **Audit Baseline:** Branch `main`, commit `d7b4826` (`docs(aks): document V0.3.1/V0.3.2 sections, Phase C audit, verification, and evidence`)
- **Repository:** `https://github.com/febragga/aks`
- **Target Release:** `V0.3.3 — Material Engine` (Phase A specification; computational implementation belongs to Codex in Phase B)

---

## 1. Baseline & V0.3.2 Phase C Verification

Direct inspection of `C:/Site-AKS` confirmed:
- **Git State:** `main` at `d7b4826` (clean before Phase A edits), containing V0.1.0, V0.2.0, V0.3.0, V0.3.1, V0.3.2, and all V0.3.2 Phase C fixes (`REV-01`–`REV-07`).
- **Automated Test Baseline:** `npm test` executed in `aks/` reproduced **`130/130` passing tests** (`1.88 s`), including the 4 regression blocks for `REV-01`–`REV-07` in `aks/tests/dxf-sections.test.mjs`:
  - `REV-01`: On-contour `sizeM`/tolerance derivation and shallow-bulge chord straightening (`dxf-geometry.ts:96, 114-131`).
  - `REV-02`: XZ/Front elevation handedness preservation (`canonicalNormal` in `dxf-geometry.ts:38-45`).
  - `REV-03`: `SectionGeometry.referenceOriginM` persisted and applied to `yc, zc, iyOrigin, izOrigin, iyzOrigin` and `SectionPreview` (`model.ts:80`, `engine.ts:198-206`, `section-preview.tsx:46`).
  - `REV-04`: R12 2D `POLYLINE` per-vertex `VERTEX` Z (`30`) preservation (`dxf-parser.ts:183-187`, `dxf-geometry.ts:87`).
  - `REV-05`–`REV-07`: Adaptive small-circle tessellation (`dxf-geometry.ts:165-166`), case-insensitive `$DWGCODEPAGE`, negative DXF group codes `-5..-1`, optional `LWPOLYLINE` code `90`, duplicate closing vertex with bulge, and `ARC 0°→360°`.
- **Independent IFC Corpus:** `aks/test-results/v012/corpus/` (5 buildingSMART models + IfcOpenShell 0.8.5 oracles) confirmed present locally and passing `5/5` (`0` mismatches).

---

## 2. Inventory of Existing Material Contracts & Codebase Gaps

| Component | File & Lines | Current Implemented Capability | Gaps Blocking V0.3.3 |
|---|---|---|---|
| **Domain Model** | [model.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/model.ts#L181-L196) | `StructuralMaterial` has `id, label, provenance, category?, constitutiveModel?, elastic?: { ePa?, gPa?, poisson? }, strength?: { compressionPa?, tensionPa?, yieldPa? }, densityKgM3?, thermalExpansionPerK?, declared?: Record<string, DeclaredValue>`. `StructuralMember` already has independent `materialId?: string`. | Missing `revision`, `sourceOrigin`/`catalog`, `structuralClass`, `ultimatePa` in `strength`, `bulkPa` (or evaluated derived `K`/`G`/`unitWeightNPerM3`), per-property provenance/method, notes/temperature reference, and extensibility slot for future orthotropic/nonlinear models. `EntitySnapshot` (`model.ts:279-288`) has `sectionAssignment` but **no `materialAssignment`**. `StructuralSurface` (`model.ts:69-74`) has no `materialId`. |
| **Serialization & Validation** | [serialization.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/serialization.ts#L148-L151) | Validates `materials` array in `schemaVersion: 1` (`category`, `constitutiveModel`, `elastic`, `strength`, `densityKgM3`, `thermalExpansionPerK`, `declared`). Reference integrity checks `member.materialId`. | Needs backward-compatible optional fields (`revision`, `structuralClass`, `catalog`, `strength.ultimatePa`, `propertyProvenance`, `colorHex`, `advancedModel`), plus `isMaterialDocument()` helper analogous to `isSectionDocument()` (`serialization.ts:134`) for personal library & standalone export. |
| **Transactions & Undo/Redo** | [transactions.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/transactions.ts#L21-L97) | `StructuralChangeSet` tracks `nodes`, `members`, `sections`, `groups`, `modifications`, `supports`, `loads`, `releases`, `connections`, `physicalAssociations`. | **Missing `materialsAdded`, `materialsRemoved`, `materialsUpdated`** in `StructuralChangeSet`, `isEmptyChangeSet`, `invertChangeSet`, `applyModelChangeSet`, and `computeModelChangeSet`! |
| **Command Bus** | [commands.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/commands.ts#L495-L566) | Implements full section lifecycle (`create-section`, `update-section`, `duplicate-section`, `delete-section`, `assign-section`, `rotate-section`) with optimistic revision lock (`stale-section`) and IFC restoration protection. | **Zero material commands exist.** Needs `create-material`, `update-material`, `duplicate-material`, `delete-material`, `assign-material` (supporting individual & multi-member assignment, delete protection when referenced by members or `modifications[].original.materialAssignment`, and optional `materialId` on `create-member` / `create-polyline` / `generate-structure`). |
| **Query & Diagnostics** | [query.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/query.ts#L16-L157) | Exposes `getMemberMaterial(id)` and emits `missing-material` / `missing-material-properties` (checking only `!material.elastic?.ePa`). | Missing `getMaterial(id)`, `getMaterialMembers(id)`, material-level evaluation diagnostics (`invalid-material-properties`, `inconsistent-elastic-constants`, `unsupported-constitutive-model`), and section–material coupling checks. |
| **IFC Extractor & Properties** | [extract.ts](file:///C:/Site-AKS/aks/src/lib/geogen/importers/ifc/extract.ts#L186-L210), [properties.ts](file:///C:/Site-AKS/aks/src/lib/geogen/importers/ifc/properties.ts#L99-L156) | Extracts `IfcMaterial`, `IfcMaterialLayerSet`, `IfcMaterialProfileSet`, `IfcMaterialConstituentSet`, and IFC4/IFC4.3 `IfcMaterialProperties` (`Properties` list). | **Critical IFC2x3 gap:** `properties.ts:118` (`const materialProperties = "Material" in line && "Properties" in line`) returns `null` for ALL IFC2x3 typed material entities (`IfcMechanicalMaterialProperties`, `IfcGeneralMaterialProperties`, `IfcMechanicalConcreteMaterialProperties`, `IfcMechanicalSteelMaterialProperties`, `IfcExtendedMaterialProperties`), which store direct scalar attributes or `ExtendedProperties` instead of `Properties`! |
| **IFC Analytical Adapter** | [ifc-adapter.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/ifc-adapter.ts#L183-L207) | Maps only 4 properties (`YoungModulus`, `ShearModulus`, `PoissonRatio`, `MassDensity`) from analytical member materials, emitting `ambiguous-property` if duplicates disagree. | Does not map `ThermalExpansionCoefficient`, `CompressiveStrength`, `TensileStrength`, `YieldStress`, `UltimateStress`, `StrengthClass`/grade, or IFC2x3 subtypes. Also ignores materials defined exclusively on physical elements (optional catalog import path should be carefully scoped). |
| **UI & Viewport** | [section-library.tsx](file:///C:/Site-AKS/aks/src/features/viewer/components/section-library.tsx), [physical-sections-layer.ts](file:///C:/Site-AKS/aks/src/features/viewer/scene/physical-sections-layer.ts), [structural-layer.ts](file:///C:/Site-AKS/aks/src/features/viewer/scene/structural-layer.ts) | `SectionLibrary` provides proven `.aks-section-dialog` modal, 3-shelf pattern (`project`/`catalog`/`personal`), search/filter, comparison table, `localStorage` personal shelf, and standalone `.aks.json` export. `physical-sections-layer.ts` supports `options.sectionColors`. | No `MaterialLibrary` dialog, no material property/provenance inspector, no stress-strain SVG chart, no `colorMode: "material"` in analytical/physical layers, no active authoring material selector in `structural-workspace.ts`. |
| **Homepage & `#roadmap`** | [home-launchpad.tsx](file:///C:/Site-AKS/aks/src/features/home/home-launchpad.tsx#L144-L288) | `<a href="#roadmap">` jumped to `<section id="roadmap">` displaying outdated `V0.2.0` capabilities rather than a real roadmap. | **Resolved in Phase A:** replaced with structured `aks/src/lib/aks/roadmap.ts` (1:1 synced with `ROADMAP.md` via `aks/tests/roadmap.test.mjs`) and accessible multilingual `RoadmapDialog` triggered by `#roadmap` and direct URL access. |

---

## 3. Architectural Reuse from V0.3.1 / V0.3.2

To avoid redundant code and preserve UX coherence, Phase B should directly reuse:
1. **Pure Domain Pattern (`sections/` → `materials/`):** `aks/src/lib/aks/structural/materials/` with zero React/Three.js/DOM imports, `WeakMap<StructuralMaterial, MaterialEvaluation>` caching by immutable entity reference (identical to `evaluateSection` in `sections/engine.ts:107-117`).
2. **Command & Revision Pattern (`commands.ts:496-566`):** Same `expectedRevision` optimistic concurrency guard, `duplicate-material` ID generation, `delete-material` replacement/dependency policy, and IFC modification snapshot preservation.
3. **Library Modal & Styling (`section-library.tsx`, `globals.css:1662-1740`):** Reuse `.gg-dialog`, `.aks-section-dialog` layout geometry, shelf selector (`standard` / `ifc` / `project` / `personal`), search/category filters, side-by-side property comparison table, and `localStorage` personal library limits (`<= 100` entries, explicit validation via `isMaterialDocument`).
4. **Numeric Input Parser (`numeric-input.ts`):** Deterministic, `eval`-free numeric input parsing for PT-BR/EN/FR decimal handling.

---

## 4. Downstream Dependencies & Future Alignment

| Future Milestone | Dependency on V0.3.3 Material Engine | Contract Requirement |
|---|---|---|
| **V0.3.4 — Loads & Supports** | Self-weight generation (`w' = ρ·g·A`) and thermal loads (`ε_T = α_T·ΔT`) | Must check `densityKgM3` (finite, `> 0`) and `thermalExpansionPerK` (finite) explicitly; never silently substitute `0` or default concrete/steel values when absent. |
| **V0.3.5 — Dual View System** | Material-based coloring across analytical + physical layers | Deterministic color mapping per `materialId` (accessible in light/dark themes, distinct from semantic error red). |
| **V0.4.0 — Structural Validation Engine** | Pre-solver material readiness & consistency checks | `evaluateMaterial(material)` must expose structured readiness flags (`linearIsotropicReady`, `selfWeightReady`, `thermalReady`) and severity-classified diagnostics (`missing-E`, `inconsistent-E-G-nu`, `invalid-poisson`, `unsupported-model`). |
| **V0.5.0 — Structural Solver** | Stiffness assembly (`EA`, `EI_y`, `EI_z`, `GJ`, mass matrix `ρA`) | Combined helper `evaluateMemberStiffness(sectionEval, materialEval)` must keep `GJ = null` whenever `J` or `G` is unavailable, preserve `I_yz`, and expose exact SI units (`N`, `N·m²`, `kg/m`). |
| **V0.7.0 — Surface & FEM Analysis** | Shell/plate constitutive matrices (`D_m`, `D_b`, `D_s`) | `constitutiveModel` enum and optional `advancedModel` slot allow future orthotropic (`E1, E2, G12, nu12`) without breaking `schemaVersion: 1`. |
| **V0.7.1–V0.7.4 — Multidisciplinary MEP Coordination & Openings** | Reduced-section & reinforcement/opening verification (`V0.7.3`) | Distinguishes concrete (`f_ck`), structural steel (`f_y, f_u`), and reinforcing steel (`CA-50` / `f_yk`) categories cleanly so opening checks can reference material strength classes with explicit provenance. |
