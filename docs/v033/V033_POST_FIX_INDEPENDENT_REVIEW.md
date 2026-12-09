# AKS V0.3.3 — Post-Fix Independent Review (Material Engine)

- **Audited checkpoint:** `2184181` (`fix(aks): validate material and section review corrections`) and head working state on `feat/loads-supports`
- **Previous independent verdict:** `Requires corrections` (`docs/v033/V033_REVIEW.md`, `V033_FIX_LIST.md`)
- **Independent reviewer:** Gemini (Phase C independent audit)
- **Current independent verdict:** **`Approved with limitations`** (`solverReady: false`)

---

## 1. Executive Summary

All nine findings recorded in `docs/v033/V033_FIX_LIST.md` (`FIX-M01` through `FIX-M09`) were individually re-audited against the actual source code, executed regression tests, and independent Python `3.15.2` (50-digit `decimal.Decimal` and exact Green's theorem polygon integration) mathematical oracles.

- **Both High-priority blockers (`FIX-M01`, `FIX-M02`) are resolved and independently verified.**
- **All Medium/Low targeted fixes (`FIX-M03`, `FIX-M04`, `FIX-M06`, `FIX-M07`, `FIX-M08`, `FIX-M09`) are implemented and verified.**
- **`FIX-M05` (incremental WebGL buffer updates for physical member prism meshes)** remains formally deferred to **V0.3.5 — Dual View System** and is incorporated into `docs/v035/V035_RENDERING_PERFORMANCE_PLAN.md`. Meanwhile, the V0.3.4 load layer already isolates load-case switching into an independent `useMemo` (`aks/src/features/viewer/viewport.tsx`) without rebuilding `physicalLayer`.
- No Critical or High findings remain open for V0.3.3.

---

## 2. Individual Verification Matrix (`FIX-M01`..`FIX-M09`)

| ID | Scope | Original Defect | Implemented Fix & File | Independent Verification Result | Remaining Risks | Verdict |
|---|---|---|---|---|---|---|
| **FIX-M01** | Composed IFC intrinsic rotation, reflection, and occurrence rotation | Intrinsic profile rotation + mirror + occurrence angle used naive angle addition instead of orthogonal composition $R(\beta) S R(\alpha)$. | `aks/src/lib/aks/structural/materials/member.ts:8-16` uses exact identity $R(\beta) S R(\alpha) = R(\beta - \alpha) S$ when mirrored (`effectiveAngle = mirrored ? occurrence - intrinsic : occurrence + intrinsic`) and reflects `Iyz` appropriately. | Independent Python Green's theorem polygon integration of $R(\pi/4) S R(\pi/6) P$ on an asymmetric L-section yields `eiy_rel_err = 1.52e-16`, `eiz_rel_err = 6.66e-16`, `eiyz_rel_err = 1.64e-15`; `placement90 === occurrence90` (`true`). | None for 2D orthogonal transforms in $yz$; 3D skewed custom placement outside $yz$ remains blocked. | **Verified** |
| **FIX-M02** | IFC2x3 / IFC4 / IFC4.3 material classification & constitutive policy | Accented localized names failed category matching; IFC2x3 materials lacking `Category` silently inferred isotropy or dropped properties. | `aks/src/lib/aks/structural/materials/ifc-material.ts:17-124` + `materials/engine.ts:116-119`: accent-normalized PT/EN/FR matching; strict precedence for `composite`/`timber`/`masonry` (including `root.name`); IFC2x3 without `Category` preserves elastic constants, sets `constitutiveModel: "unspecified"`, emits `warning:unconfirmed-constitutive-model`, and keeps `selfWeight`/`thermal` readiness independent. | Audited code paths + `npm test` (`materials-ifc.test.mjs`) + `npm run test:ifc-reference` (5/5 buildingSMART samples vs IfcOpenShell 0.8.5). Scalar elastic constants alone are never treated as proof of isotropy without confirmation. | Interoperability for exotic IFC4.3 material profiles still relies on synthetic fixtures (`IFC4.3` remains experimental). | **Verified** |
| **FIX-M03** | Custom material visual appearance | Material `appearance.colorHex` was ignored by physical mesh coloring. | `aks/src/features/viewer/scene/physical-sections-layer.ts:30-37` validates and applies `material.appearance.colorHex` before falling back to category palette. | Unit/node probe verified custom `#123456` returns `#123456` directly. | Invalid hex strings safely fall back to category defaults. | **Verified** |
| **FIX-M04** | Numerical noise in $EI_{yz}$ | Quarter-turn rotations of doubly symmetric sections left $\sim 10^{-16}$ residual `Iyz`/`EIyz`, producing spurious coupled bending. | `aks/src/lib/aks/structural/sections/engine.ts:85-93, 185` uses exact quarter-turn trigonometric values and symmetry zeroing on `i`, `rhs`, `shs`. | Independent check confirmed `Object.is(stI0.eiyzNm2, 0) === true` and `Object.is(stI90.eiyzNm2, 0) === true`, while an I-section rotated by $0.5^\circ$ retains physically relevant `EIyz = -150168.8444 N·m²`. | Symmetric custom DXF sections still depend on polygonal integration tolerances rather than closed-form family flags. | **Verified** |
| **FIX-M05** | Full WebGL buffer rebuild on visual/material updates | Editing a material appearance or switching visual emphasis triggered full physical mesh buffer reconstruction. | Formally deferred to **V0.3.5** (`docs/v035/V035_RENDERING_PERFORMANCE_PLAN.md`). V0.3.4 load switching is decoupled via separate `useMemo` (`viewport.tsx:873-875`). | Verified load-case switches do not trigger `physicalLayer` rebuild; 10k-member browser load switch measured at `147.25 ms` p50 (`TECHNICAL_REPORT.md`). | Editing shared material color on 10k+ physical members still incurs buffer rebuild until V0.3.5 instanced color dirty updates ship. | **Deferred to V0.3.5** |
| **FIX-M06** | All 6 elastic pairs & near-incompressible stability | Certain elastic constant pairs lacked full derivation or suffered catastrophic cancellation near $\nu \to 0.5$. | `aks/src/lib/aks/structural/materials/engine.ts:26-53, 163` solves all 6 pairs `(E,ν), (E,G), (G,ν), (K,G), (E,K), (K,ν)`, uses Sterbenz-exact `(3G - E)` for near-incompressible `(E,G)`, and enforces consistency tolerances. | 50-digit Python `Decimal` oracle: all 6 standard pairs pass with max relative error `≤ 2.92e-16`; near-incompressible `(E,G)` at $\nu = 0.5 - 10^{-9}$ yields `K_rel_err = 1.19e-7`; 2% redundant discrepancy returns `status: "inconsistent"`. | Float64 precision inherently limits `(E,G)` inversion as $3G - E \to 0$; guarded by explicit domain thresholds. | **Verified** |
| **FIX-M07** | Verified Brazilian/international catalog expansion & UX | Initial catalog had only 3 entries; imperial/density/thermal units needed broader input support. | `aks/src/lib/aks/structural/materials/catalog.ts` (v2, 12 entries: ABNT NBR 6118:2023 C25/C30/C40, NBR 8800:2024 A572 Gr.50, NBR 7480:2024 CA-50/CA-60, ASTM A36, ASM 6061-T6, Conífera C20 NBR 7190-1:2022 `linear-orthotropic`, Alvenaria NBR 16868-1:2020 `unspecified`) + `materials/units.ts` (`psi`, `ksi`, `t/m³`, `1/°C`). | Verified catalog records, non-isotropic gating (timber/masonry are inspectable but never marked isotropic analysis-ready), and UI Material Library regression (`test:materials:browser` normal + static). | Low-priority metadata note (`REV-L08`): `catalog.ts:10` references a third-party PDF mirror (`ikigai.eco.br`) for NBR 6118 instead of `abntcatalogo.com.br`; `ASTM A36` intentionally omits `densityKgM3` and `CA-50/CA-60` omit a second elastic constant. | **Verified** |
| **FIX-M08** | Physical vs analytical material mismatch diagnostic | Physical IFC elements carrying material definitions without analytical counterparts emitted no explicit diagnostic. | `aks/src/lib/aks/structural/ifc-adapter.ts` emits an informational diagnostic when a mapped physical element has a material and the analytical member does not. | Verified in `ifc-adapter.ts` and `materials-ifc.test.mjs`. | None blocking; cross-model discrepancy visualization will expand in V0.3.5. | **Verified** |
| **FIX-M09** | Closed enum validation on deserialization | Unknown enum strings in persisted JSON could slip through deserialization. | `aks/src/lib/aks/structural/serialization.ts:157-158` enforces closed `choices(...)` checks across material/section/load enums. | Node probe confirmed unknown category `"banana"` is rejected (`badEnumRejected: true`). | None. | **Verified** |

---

## 3. Regression Evidence

Executed during Phase C on `feat/loads-supports`:
- `npm run lint`: **PASS** (exit 0)
- `npm run typecheck`: **PASS** (exit 0)
- `npm test`: **PASS** (`168/168` tests, including all material engine, IFC material, serialization, and section stiffness tests)
- `npm run test:ifc-reference`: **PASS** (`5/5` buildingSMART samples matched against IfcOpenShell `0.8.5` oracles)
- `npm run test:materials:browser` (Next.js and `GEOGEN_STATIC_EXPORT=1` static build): **PASS** (0 console/page/HTTP errors, 0 Axe violations in audited states)

---

## 4. Independent Verdict for V0.3.3

- **Verdict:** **`Approved with limitations`**
- **Documented limitations:**
  1. `FIX-M05` (incremental GPU buffer updates for physical prism coloring) is formally deferred to **V0.3.5**.
  2. Only linear isotropic elasticity is enabled for analytical readiness; orthotropic, masonry, and composite definitions remain inspectable/authorable but explicitly blocked from linear-isotropic solver readiness.
  3. IFC4.3 material support remains experimental; commercial BIM exporter homologation is not claimed from synthetic fixtures.
  4. `REV-L08` (replace third-party NBR 6118 URL reference with official ABNT catalog reference) is logged as a low-severity documentation cleanup.
