# AKS V0.3.3 — Implementation Plan (Phase B Blueprint)

- **Target:** `aks@0.3.3` — Material Engine
- **Executor:** Codex (Phase B), reviewed independently by Gemini (Phase C)
- **Constraint:** Keep `aks/src/lib/aks/structural/materials/` 100% pure TypeScript (zero React, Zustand, Three.js, or `web-ifc` imports).

---

## 1. Architecture Overview

```text
IFC Source (IFC2x3 / IFC4 / IFC4.3)       Standard Catalog (Pure TS)       User Authoring / Personal Library
        │                                             │                                    │
        ▼                                             ▼                                    ▼
ifc/extract.ts + ifc/properties.ts        materials/catalog.ts                  MaterialLibrary UI
        │                                             │                                    │
        ▼                                             └──────────────┬─────────────────────┘
  ifc-adapter.ts                                                     ▼
        │                                           commands.ts + transactions.ts
        └───────────────────────────────────────────► (StructuralChangeSet + Undo/Redo)
                                                                     │
                                                                     ▼
                                                      StructuralProject.models[].materials
                                                                     │
                                            ┌────────────────────────┼────────────────────────┐
                                            ▼                        ▼                        ▼
                                   materials/engine.ts          query.ts               serialization.ts
                                 (WeakMap evaluation,      (getMaterialMembers,     (schemaVersion: 1,
                                  E/G/ν/K, γ, EA/EI/GJ,     readiness diagnostics)   isMaterialDocument)
                                  stress-strain curve)
                                            │
                       ┌────────────────────┼────────────────────┐
                       ▼                    ▼                    ▼
              MaterialLibrary UI    Inspector / Explorer   Viewport Coloring
             (Table, Compare, SVG)   (Provenance & Flags)  (Optional by Material)
```

---

## 2. Planned Module Layout

### Pure Domain (`aks/src/lib/aks/structural/materials/`)
1. `types.ts` — Canonical enums (`MaterialCategory`, `ConstitutiveModel`, `MaterialPropertyKey`, `MaterialPropertyMethod`, `MaterialReadinessFlag`, `MaterialDiagnosticCode`) and evaluation types.
2. `engine.ts` — `evaluateMaterial(material)` (cached via `WeakMap<StructuralMaterial, MaterialEvaluation>`), elastic-constant solver & consistency validator (`resolveIsotropicElasticity`), `computeUnitWeight`, `evaluateMemberStiffness(sectionEval, materialEval)`, and `sampleStressStrainCurve(evaluation)` for strictly linear-elastic isotropic plotting.
3. `catalog.ts` — Curated, provenance-tagged reference material catalog (Concrete C25/C30/C40, Steel A36/A572 Gr.50/S355, Rebar CA-50, Aluminum 6061-T6, Timber isotropic approx., Masonry homogenized approx., Generic template) with immutable factory helper `createMaterialFromCatalog(catalogId, id)`.
4. `ifc-material.ts` — Pure interpretation helpers mapping IFC4/4.3 `Pset_Material*` AND IFC2x3 `IfcMechanicalMaterialProperties` / `IfcGeneralMaterialProperties` / `IfcMechanicalConcreteMaterialProperties` / `IfcMechanicalSteelMaterialProperties` / `IfcExtendedMaterialProperties` into `StructuralMaterial` with per-property `DeclaredValue` provenance and ambiguity detection.

### Core Structural Extensions (`aks/src/lib/aks/structural/`)
- `model.ts`: Backward-compatible optional fields on `StructuralMaterial`, `EntitySnapshot.materialAssignment`, `StructuralSurface.materialId`, and new `DiagnosticCode` values (`invalid-material-properties`, `inconsistent-material-constants`, `unsupported-material-model`).
- `transactions.ts`: Add `materialsAdded`, `materialsRemoved`, `materialsUpdated` to `StructuralChangeSet`, `isEmptyChangeSet`, `invertChangeSet`, `applyModelChangeSet`, and `computeModelChangeSet`.
- `commands.ts`: Add `create-material`, `update-material`, `duplicate-material`, `delete-material`, `assign-material`; support optional `materialId` on `create-member`, `create-polyline`, `generate-structure`; protect IFC restoration references on `delete-material`; record `materialAssignment` in `modifications` when mutating IFC-derived members.
- `query.ts`: Add `getMaterial(id)`, `getMaterialMembers(id)`, material evaluation diagnostics, and readiness checks.
- `serialization.ts`: Extend `materialSchema` backward-compatibly (`schemaVersion: 1`), validate `materialId` references, and export `isMaterialDocument(value)`.
- `examples.ts`: Optionally attach valid reference materials to educational examples (`?example=portal&sections=1&materials=1` or clean helper) without breaking existing V0.2/V0.3.0/V0.3.1/V0.3.2 tests.

### IFC Extraction Extensions (`aks/src/lib/geogen/importers/ifc/`)
- `extract.ts`: Retain IFC2x3 subtypes (`IFCMECHANICALMATERIALPROPERTIES`, `IFCGENERALMATERIALPROPERTIES`, `IFCMECHANICALCONCRETEMATERIALPROPERTIES`, `IFCMECHANICALSTEELMATERIALPROPERTIES`, `IFCEXTENDEDMATERIALPROPERTIES`) alongside `IFCMATERIALPROPERTIES`, linking each to its `Material` expressId.
- `properties.ts`: Extend `readSet` to convert IFC2x3 scalar material property entities (and `ExtendedProperties`) into normalized `IfcSet` records with proper unit resolution (`MODULUSOFELASTICITYUNIT`, `PRESSUREUNIT`, `MASSDENSITYUNIT`, `THERMALEXPANSIONCOEFFICIENTUNIT`, `NUMBERUNIT`).
- `ifc-adapter.ts`: Delegate material extraction to `materials/ifc-material.ts`.

### UI & Viewport (`aks/src/features/viewer/`)
- `material-copy.ts`: Full PT-BR, EN, and FR localization dictionary for Material Library, property names, methods, categories, constitutive models, diagnostics, and chart labels.
- `components/material-chart.tsx`: Clean SVG stress-strain chart strictly reflecting linear isotropic behavior (with explicit schematic indicator when `yieldPa` or `compressionPa` is declared; never claiming nonlinear solver capability).
- `components/material-library.tsx`: Modal dialog mirroring `SectionLibrary` (`project`, `standard`, `ifc`, `personal` shelves; search/category filter; editor with live $E, G, \nu, K, \gamma$ derivation; side-by-side comparison; provenance inspector; individual/batch assignment; personal `localStorage` persistence; standalone `.aks.json` export).
- `state/structural-workspace.ts`: Active authoring `materialId`, optional `materialColors` view toggle (mutually exclusive with `sectionColors`, or unified `colorBy: "default" | "section" | "material"`), and modal open state.
- `scene/physical-sections-layer.ts` & `scene/structural-layer.ts` & `scene/structural-scene.ts`: Support optional deterministic coloring by `materialId` (accessible in light/dark themes, visually distinct from semantic error red).
- `components/structural-project.tsx`: Entry buttons to open Material Library from Explorer and Member Inspector, plus member stiffness summary ($EA, EI_y, EI_z, GJ, m'$) when both section and material are assigned.

---

## 3. Recommended Phase B Implementation Order

1. **Step 1 — Domain Contracts & Math Kernel:** `materials/types.ts`, `materials/engine.ts`, `materials/catalog.ts`, `model.ts`, `serialization.ts`.
2. **Step 2 — Transactions, Commands & Queries:** `transactions.ts`, `commands.ts`, `query.ts`.
3. **Step 3 — IFC2x3/IFC4/IFC4.3 Material Extraction:** `extract.ts`, `properties.ts`, `materials/ifc-material.ts`, `ifc-adapter.ts`.
4. **Step 4 — Unit & Mathematical Tests:** `aks/tests/material-engine.test.mjs` (covering all acceptance tests in `V033_ACCEPTANCE_TESTS.md`).
5. **Step 5 — UI, Chart & Viewport Coloring:** `material-copy.ts`, `material-chart.tsx`, `material-library.tsx`, `structural-workspace.ts`, `structural-project.tsx`, `structural-scene.ts`, `structural-layer.ts`, `physical-sections-layer.ts`, `globals.css`.
6. **Step 6 — Browser Verification, Benchmarks & Reports:** `scripts/verify-materials.mjs`, `scripts/benchmark-materials.mjs`, `docs/MATERIAL_ENGINE.md`, `docs/v033/TECHNICAL_REPORT.md`, `docs/v033/V033_GEMINI_REVIEW_HANDOFF.md`.

---

## 4. Explicit Non-Goals for V0.3.3

- No structural solver execution (`V0.5.0`).
- No orthotropic/anisotropic/nonlinear/creep/shrinkage solver calculations (only contract extensibility and explicit `unsupported` status).
- No automated normative design checks or partial safety factor ($\gamma_c, \gamma_s, \gamma_a$) code verification.
- No MEP coordination or structural openings implementation (`V0.7.1`–`V0.7.4` are roadmap-only in this release).
