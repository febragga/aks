# AKS V0.3.3 — Codex Implementation Handoff (Phase B)

> **Self-contained execution brief for Codex.** You do not need the Phase A conversation history to execute Phase B. All verified repository facts, Phase A changes, exact contracts, mathematical rules, IFC mappings, UI specs, and acceptance tests are consolidated below and in the sibling documents under `docs/v033/`.

---

## 1. Repository State & Phase A Changes

- **Working Directory:** `C:/Site-AKS` (Next.js app in `C:/Site-AKS/aks`)
- **Base Commit:** `d7b4826` on `main` (includes V0.1.0–V0.3.2 + all V0.3.2 Phase C fixes `REV-01`–`REV-07`)
- **Package Version:** `aks@0.3.2` (bump to `0.3.3` in Phase B once Material Engine implementation is complete)
- **What Phase A Modified / Added (DO NOT undo or overwrite):**
  - Updated [ROADMAP.md](file:///C:/Site-AKS/ROADMAP.md) with the official 5-macrophase, 19-milestone roadmap (including `V0.7.1`–`V0.7.4` MEP coordination and `V0.8.0` IFC/BCF openings exchange).
  - Created single structured roadmap source [aks/src/lib/aks/roadmap.ts](file:///C:/Site-AKS/aks/src/lib/aks/roadmap.ts) and consistency test [aks/tests/roadmap.test.mjs](file:///C:/Site-AKS/aks/tests/roadmap.test.mjs) (verifies 1:1 parity with `ROADMAP.md`, DAG integrity, doc link existence, and PT-BR/EN/FR completeness).
  - Implemented accessible multilingual Roadmap modal [aks/src/features/home/roadmap-dialog.tsx](file:///C:/Site-AKS/aks/src/features/home/roadmap-dialog.tsx), wired it to `#roadmap` and direct URL `/#roadmap` in [aks/src/features/home/home-launchpad.tsx](file:///C:/Site-AKS/aks/src/features/home/home-launchpad.tsx), and added styles in [aks/app/globals.css](file:///C:/Site-AKS/aks/app/globals.css).
  - Added browser verification for the homepage + Roadmap modal in `aks/scripts/verify-aks.mjs` (or dedicated script) with evidence in `docs/v033/evidence/`.
  - Authored all 9 Phase A specification documents under `docs/v033/`:
    1. `V033_AUDIT.md`
    2. `V033_RESEARCH.md`
    3. `V033_IMPLEMENTATION_PLAN.md`
    4. `V033_MATERIAL_DATA_CONTRACT.md`
    5. `V033_MATHEMATICAL_SPECIFICATION.md`
    6. `V033_IFC_COMPATIBILITY_MATRIX.md`
    7. `V033_UI_SPECIFICATION.md`
    8. `V033_ACCEPTANCE_TESTS.md`
    9. `V033_CODEX_HANDOFF.md` *(this document)*

---

## 2. Existing Contracts & Real Signatures to Reuse

Inspect these exact files before editing:
- `aks/src/lib/aks/structural/model.ts`:
  - `StructuralMaterial` (L188–196), `DeclaredValue` (L181–186), `StructuralMember.materialId` (L64), `EntitySnapshot` (L279–288), `DiagnosticCode` (L254–262), `StructuralSurface` (L69–74).
- `aks/src/lib/aks/structural/transactions.ts`:
  - `StructuralChangeSet` (L21–43), `isEmptyChangeSet`, `invertChangeSet`, `applyModelChangeSet`, `computeModelChangeSet`. Currently tracks `sections*` but NOT `materials*`.
- `aks/src/lib/aks/structural/commands.ts`:
  - Section command block (L496–566) is the exact template for `create-material`, `update-material`, `duplicate-material`, `delete-material`, `assign-material`.
- `aks/src/lib/aks/structural/query.ts`:
  - `structuralQuery(model, toleranceM)` (L12–170). Currently has `getMemberMaterial(id)` and checks only `!material.elastic?.ePa` on L121.
- `aks/src/lib/aks/structural/serialization.ts`:
  - `sectionSchema` + `isSectionDocument` (L125–136); `materials` schema (L148–151). Keep `schemaVersion: 1` strictly backward-compatible!
- `aks/src/lib/aks/structural/sections/engine.ts`:
  - `WeakMap` evaluation cache pattern (`evaluations`, L107–117) and `PropertyValue` per-property method pattern (`propertyTable`, L40–50).
- `aks/src/lib/geogen/importers/ifc/extract.ts` (L186–210) & `properties.ts` (L99–156):
  - **Known bug to fix in Phase B:** `properties.ts:118` (`"Material" in line && "Properties" in line`) currently returns `null` for ALL IFC2x3 typed material property entities (`IfcMechanicalMaterialProperties`, `IfcGeneralMaterialProperties`, `IfcMechanicalConcreteMaterialProperties`, `IfcMechanicalSteelMaterialProperties`, `IfcExtendedMaterialProperties`).
- `aks/src/lib/aks/structural/ifc-adapter.ts` (L183–207):
  - Currently maps only 4 properties (`YoungModulus`, `ShearModulus`, `PoissonRatio`, `MassDensity`). Delegate to `materials/ifc-material.ts`.
- `aks/src/features/viewer/components/section-library.tsx` & `physical-sections-layer.ts`:
  - Direct UI & viewport coloring template for `material-library.tsx` and `materialColors`.

---

## 3. Mandatory Architectural Decisions (Locked in Phase A)

1. **Zero new runtime dependencies:** Pure TypeScript math kernel in `aks/src/lib/aks/structural/materials/` and pure SVG linear stress-strain chart in `aks/src/features/viewer/components/material-chart.tsx`.
2. **Strict SI internally:** `Pa`, `1` (Poisson), `kg/m³`, `N/m³`, `1/K`. Unit switching (`MPa`/`GPa`/`kPa`/`Pa`, `kg/m³`/`kN/m³`) is presentation-only.
3. **Thermodynamic stability guards:** Strictly enforce $E > 0$, $G > 0$, $K > 0$, $-1 < \nu < 0.5$ (and $3G > E$ when only $E, G$ are given); warn on $-1 < \nu < 0$ or $0.49 \le \nu < 0.5$.
4. **Over-constrained $(E, G, \nu)$ tolerance:** Never silently overwrite declared $G$. Allow $\delta_G \le 0.5\%$ (info note if $> 10^{-6}$, supporting NBR 8800 `200 GPa / 0.30 / 77 GPa` and EN 1993 `210 GPa / 0.30 / 81 GPa`), warn for $0.5\% < \delta_G \le 5\%$, error for $\delta_G > 5\%$.
5. **Unit weight & density:** Use ISO 80000-3 standard $g_0 = 9.80665\text{ m/s}^2$. When both $\rho$ and $\gamma$ are declared, allow up to `2.5%` (info note, supporting standard `2500 kg/m³ ↔ 25 kN/m³` rounding), warn `2.5%–5%`, error `> 5%`.
6. **Non-fabrication & honest scope:**
   - Never fabricate $E, \nu, \rho$ from an `IfcMaterial.Name` string alone.
   - Never fabricate $GJ$ when section $J$ is `null` (e.g., DXF sections) or when $G$ is unavailable.
   - Never plot nonlinear/plastic stress-strain curves for `linear-isotropic` materials; plot strictly $\sigma = E\varepsilon$ with clearly labeled reference strength markers only.
   - Future constitutive models (`linear-orthotropic`, `linear-anisotropic`, `nonlinear`, `composite`, `time-dependent`) are representable in the data contract but strictly return `solverSupportedModel: false` and `linearIsotropicElastic: false`.
   - Do **not** copy proprietary normative tables verbatim; ship the curated reference catalog specified in `V033_RESEARCH.md` §3 with explicit edition, origin, and non-certification notice.

---

## 4. Recommended Implementation Order (Phase B)

1. **Create `aks/src/lib/aks/structural/materials/{types,engine,catalog,ifc-material}.ts`.**
2. **Extend `model.ts`, `serialization.ts`, `transactions.ts`, `commands.ts`, `query.ts`.**
3. **Fix IFC2x3 + expand IFC4/4.3 material extraction in `ifc/extract.ts`, `ifc/properties.ts`, `ifc-adapter.ts`.**
4. **Write comprehensive unit tests `aks/tests/material-engine.test.mjs`** covering all `M01`–`M27` cases in `V033_ACCEPTANCE_TESTS.md`.
5. **Build UI & Viewport:** `material-copy.ts`, `material-chart.tsx`, `material-library.tsx`, `structural-workspace.ts`, `structural-project.tsx`, `structural-scene.ts`, `structural-layer.ts`, `physical-sections-layer.ts`, `globals.css`.
6. **Verify & Document:**
   - Add `scripts/verify-materials.mjs` (Playwright + Axe WCAG 2.2 AA in PT-BR light, FR dark tablet, EN dark phone, Next.js + static export) and `scripts/benchmark-materials.mjs`.
   - Update `package.json`, `product.ts`, `ARCHITECTURE.md`, `DATA_SCHEMA.md`, `ADR.md`, `HANDOFF.md`, `docs/STRUCTURAL_PROJECT_FORMAT.md`, `docs/MATERIAL_ENGINE.md`, `docs/v033/TECHNICAL_REPORT.md`, and `docs/v033/V033_GEMINI_REVIEW_HANDOFF.md`.

---

## 5. Risks & Watchouts

- **Legacy JSON backward compatibility:** Existing V0.2–V0.3.2 `.aks.json` files may store arbitrary `material.category` strings from IFC; `serialization.ts` must continue accepting them without rejecting older files.
- **IFC2x3 `web-ifc` type codes:** Deduplicate express IDs across `IFCMATERIALPROPERTIES` and its IFC2x3 subtypes (`IFCMECHANICALMATERIALPROPERTIES`, etc.) because `web-ifc` `GetLineIDsWithType(modelId, type, true)` may include subtypes depending on schema.
- **Color contrast in viewport & UI:** Material visualization colors must stay legible in both light (`#d5d4cd`) and dark (`#101214`) viewports and never collide with AKS Mineral Red selection highlight (`#9E3B3E` / `#E5B2B3`) or semantic error red (`#c81e1e`).
- **Existing tests:** Preserve `aks/tests/roadmap.test.mjs` — if you update `ROADMAP.md` status for `V0.3.3` on Phase B completion, update `aks/src/lib/aks/roadmap.ts` in lockstep so the sync test stays green!

---

## 6. Verification Commands (Phase B Exit Gate)

Run in `C:/Site-AKS/aks`:
```powershell
npm run lint
npm run typecheck
npm test
npm run test:ifc-reference
npm run build
$env:GEOGEN_STATIC_EXPORT="1"; npm run build; Remove-Item Env:GEOGEN_STATIC_EXPORT
npm run test:aks
npm run test:sections:browser
npm run test:custom-sections:browser
npm run test:materials:browser # add in Phase B (test both Next.js and AKS_TEST_STATIC=1)
npm run benchmark:materials    # add in Phase B
```

Once green, hand off to Gemini for **Phase C Independent Technical Review & Mathematical Verification** via `docs/v033/V033_GEMINI_REVIEW_HANDOFF.md`.
