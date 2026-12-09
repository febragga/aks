# AKS V0.3.4 — Fix List & Disposition

This document tracks all fixes applied locally during Phase C (`FIX-L01`..`FIX-L04`) and the remaining non-blocking items deferred to **V0.3.5** or **V0.8.0**.

---

## 1. Completed Local Fixes (Phase C — Verified)

| Fix ID | Finding | File(s) Modified | Change Summary | Verification |
|---|---|---|---|---|
| `FIX-L01` | `REV-L01` | `aks/app/globals.css` | Replaced leftover AKG blue palette in `.aks-load-tabs [aria-pressed="true"]`, `.aks-load-dialog fieldset`, and `.aks-load-hover` with AKS Vermelho Mineral (`#9E3B3E` light / `#E5B2B3` dark). | Refreshed screenshots in `docs/v034/evidence/`; `test:loads:browser` + `test:supports:browser` (normal & static, 0 Axe violations). |
| `FIX-L02` | `REV-L02` | `aks/src/lib/aks/structural/loads/examples.ts` | Replaced hardcoded `referenceZ: [0, 1, 1]` with upright `[0, 0, 1]` for non-vertical members and `[1, 0, 0]` for vertical columns. | Visual check on `loads-desktop-physical-pt.png`; regression test in `aks/tests/loads-engine.test.mjs`. |
| `FIX-L03` | `REV-L03` | `aks/src/features/viewer/scene/load-layer.ts` | Added orthogonal secondary arrowhead fin pair (`fin2`) and 3D cross-plate / 4-edge pyramid support symbology. | `npm run build` (normal + static), `test:loads:browser`, `test:supports:browser`, visual check. |
| `FIX-L04` | `REV-L04` | `aks/src/lib/aks/structural/loads/query.ts`, `aks/tests/loads-engine.test.mjs` | (a) Snap `projection <= 1e-8` to `0` + emit `load-zero-projection`; (b) allow `densityKgM3 === 0` (`massKg < 0` check) and reject zero gravity vector; (c) block isotropic thermal evaluation on orthotropic/anisotropic/composite materials with `load-thermal-material`. | New Phase C regression test in `loads-engine.test.mjs`; `npm test` passes `168/168`. |

---

## 2. Open / Deferred Items (Non-Blocking for `Approved with limitations`)

| Item ID | Severity | Target Version | Actionable Specification | Mandatory Acceptance Test |
|---|---|---|---|---|
| `FIX-M05` | Medium | **V0.3.5** | Implement dirty-flagged incremental `instanceColor` / `InstancedMesh` updates for `physicalLayer` and decoupled load-layer buffer invalidation (`docs/v035/V035_RENDERING_PERFORMANCE_PLAN.md`). | Editing shared material color or toggling case on 10k-member model does not reallocate geometry buffers (`p50 < 33 ms`). |
| `REV-L05` | Medium | **V0.8.0** | Introduce explicit, documented handling (or user-confirmed import option) for omitted optional `$` load components and IFC4 `IfcStructuralLoadCase.Coefficient = $` validated against real Revit/Robot/RFEM exports. | Real BIM IFC2x3/IFC4 fixtures import expected actions without silent fabrication or unnecessary blocking. |
| `REV-L06` | Low | **V0.4.0 / V0.5.0** | Define explicit mechanical policy for `"cable"` member self-weight and thermal expansion once tension-only element semantics are specified. | Unit test confirming documented cable self-weight/thermal behavior. |
| `REV-L07` | Low | **V0.3.5** | Add midpoint label staggering / visibility LOD in `load-layer.ts` to prevent overlapping sprite pills when multiple loads act on one span. | Visual Playwright check on multi-load span showing separated labels. |
| `REV-L08` | Low | **V0.3.5+** | Replace third-party PDF mirror (`ikigai.eco.br`) in `materials/catalog.ts:10` with official `abntcatalogo.com.br` reference. | Catalog URL audit passes. |
| `REV-L09` | Low | **V0.3.5+** | Add atomic `reverse-member` command that swaps `start`/`end` nodes, flips `start`/`end` releases, transforms local load directions, and mirrors parametric positions $s \mapsto 1 - s$ with Undo/Redo. | Metamorphic invariance test: reversing a member leaves global force and moment resultants invariant to $\le 10^{-14}$. |
