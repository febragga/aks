# AKS V0.3.4 — Independent Technical Review (Loads & Supports)

- **Version under review:** `V0.3.4 — Loads & Supports` (`aks@0.3.4`)
- **Branch:** `feat/loads-supports` (branched from `main` at `f88320c`; V0.3.3 checkpoint `2184181`)
- **Independent reviewer:** Gemini (Phase C independent audit)
- **Overall verdict:** **`Approved with limitations`** (`solverReady: false`)

---

## 1. Audit Scope & Methodology

This review independently audited Codex's Phase B implementation against:
1. All Phase A specifications (`docs/v034/V034_*.md`) and V0.3.4 technical deliverables (`TECHNICAL_REPORT.md`, `V034_MATHEMATICAL_VERIFICATION.md`, `V034_GEMINI_REVIEW_HANDOFF.md`).
2. Direct source inspection across `aks/src/lib/aks/structural/supports/`, `aks/src/lib/aks/structural/loads/`, `aks/src/lib/aks/structural/{model,commands,transactions,serialization,ifc-adapter}.ts`, `aks/src/features/viewer/scene/load-layer.ts`, `aks/src/features/viewer/components/load-workspace.tsx`, `aks/src/features/viewer/viewport.tsx`, and `aks/app/globals.css`.
3. Independent mathematical and metamorphic oracles implemented in Python `3.15.2` (50-digit `decimal.Decimal` arithmetic + 5-point Gauss-Legendre numerical quadrature — zero code shared with TypeScript).
4. Six independent IFC2x3/IFC4/IFC4X3_ADD2 test cases plus full execution of all 22 automated lint, typecheck, unit, IFC reference, static/normal build, Playwright/Axe, and benchmark suites.
5. Visual inspection of refreshed desktop/tablet/mobile evidence screenshots in `docs/v034/evidence/`.

---

## 2. Domain-by-Domain Evaluation

### 2.1 Architecture & Data Model
- **Canonical state:** `StructuralProject` remains the sole source of truth (`schemaVersion: 1`, `solverReady: false`). No Three.js objects hold primary structural state.
- **Separation of concerns:** Supports (`supports/conditions.ts`), member end releases, loads (`loads/*.ts`), evaluation (`loads/query.ts`, `loads/resultants.ts`), and rendering (`load-layer.ts`) are cleanly decoupled. No solver equations, stiffness assembly, or equivalent nodal load conversion were prematurely introduced.
- **Units & coordinate conventions:** Internal SI (`N`, `N·m`, `N/m`, `N/rad`, `N·m/rad`, `m`, `K`, `kg/m³`, `m/s²`), global right-handed Z-up, orthonormal right-handed member/support/custom bases verified.
- **Persistence:** Backward-compatible `schemaVersion: 1` serialization with strict closed-enum deserialization validation and byte-identical round-trip.

### 2.2 Support Engine (6 DOFs)
- All six degrees of freedom (`tx, ty, tz, rx, ry, rz`) support `free`, `fixed`, `spring` (strictly positive finite stiffness in `N/m` or `N·m/rad`), and `unknown` (for partial IFC imports).
- Presets (`fixed`, `pinned`, `roller-x`, `roller-y`, `roller-z`, `elastic`, `oriented`, `custom`) map unambiguously to stored DOF states. Roller presets explicitly declare the restrained axis.
- Oriented supports store validated right-handed orthonormal frames.
- Negative, zero, `NaN`, and infinite spring stiffnesses are rejected before mutation.
- Node supports never conflate with member end releases, and presence of supports never claims global structural stability (reserved for V0.4.0).

### 2.3 Member Release Engine
- Independent `start` and `end` conditions (`fx, fy, fz, mx, my, mz`) support `rigid`, `released`, `partial-spring`, and `unknown` in the member local frame.
- Section rotation (`sectionAngleRad`) is strictly separated from the member local frame used for releases and local loads.
- Member transformations (`Move`, `Rotate`, `Mirror`, `Copy`, `Array`, `Split`) preserve or cleanly transform releases without silently modifying nodal supports.
- *Limitation (`REV-L09`):* A dedicated `reverse-member` command is not yet exposed as a first-class authoring command (documented).

### 2.4 Mechanical Loads, Spatial Transforms & Projected Loads
- Covers nodal force/moment, member point force/moment, uniform/triangular/trapezoidal/partial distributed force & moment, thermal actions, and declarative self-weight.
- Exact analytical integration for linear distributions matches independent 5-point Gauss-Legendre numerical quadrature to `≤ 2.16e-16` relative error, including 3D oblique partial trapezoids and zero-force/non-zero-moment pure couples.
- Polar vs. axial vector physics on reflection (`Mirror` about arbitrary oblique plane $\hat{n}$): forces transform via $F' = Q F$ (`rel_err = 2.28e-16`) while moments transform via $M' = \det(Q) Q M = -Q M$ (`rel_err = 2.99e-16`).
- Projected loads strictly separate component frame from geometric length metric ($J_p = \|t \times d\|$, $q_{\text{real}} = q_{\text{proj}} J_p$).
- **Phase C fix applied (`FIX-L04`):** Replaced exact `projection === 0` check with `projection <= 1e-8` snap + `load-zero-projection` diagnostic so oblique parallel members with float noise do not yield phantom $\sim 10^{-16}$ projections.

### 2.5 Self-Weight, End Offsets & Thermal Actions
- Declarative `self-weight` actions persist parameters (acceleration vector, scope, span basis, factor) rather than materialized copies, recomputing deterministically via $q = \rho A g f$.
- End offsets (`endOffsetsM`) distinguish `centerline` vs `clear` span; collinear offsets compute exact clear lengths while eccentric (non-collinear) or overlapping offsets block derived evaluation with explicit diagnostics.
- Thermal actions evaluate uniform axial strain $\varepsilon = \alpha \Delta T$, elongation $\Delta L = \varepsilon L$, and bending curvatures $\kappa = \alpha \Delta T_{\text{face}} / h_{\text{eff}}$ using transformed (rotated/reflected) section bounds.
- **Phase C fixes applied (`FIX-L04`):**
  1. Permitted valid zero-density (`ρ = 0`) materials in self-weight (blocking only negative mass or zero gravity vector $\|\mathbf{g}\| = 0$).
  2. Blocked isotropic thermal strain/curvature calculation on anisotropic/orthotropic/composite materials (`timber`, `masonry`, `composite`, `linear-orthotropic`, `anisotropic`) with diagnostic `load-thermal-material`.
- *Limitation (`REV-L06`):* `cable` member role is currently excluded from `mechanicalMember` in `loads/query.ts:71`.

### 2.6 Load Cases, Combinations & Transactional Integrity
- Linear combinations use Neumaier compensated summation (`[1e15, +1, -1e15] === 1.0`) and correctly isolate thermal actions from mechanical force/moment resultants.
- Split operations distribute intervals, interpolate linear intensities, assign point loads at the cut unambiguously to a single half-member, and restore byte-identical state on Undo/Redo.
- Full atomic rollback via Command Bus + Transaction history verified.

### 2.7 Visual Identity, Symbology & UX (Phase C Refinements)
During visual audit, three Medium-severity UX/branding issues were detected and corrected locally in Phase C:
- **`FIX-L01` (`aks/app/globals.css`):** Replaced leftover AKG blue tokens (`#124c84`, `#dbeafe`, `#a7bace`, `#edf5fe`, `#1e3551`) in Load dialog tabs, fieldsets, and hover indicators with **AKS Vermelho Mineral** (`#9E3B3E` light / `#E5B2B3` dark).
- **`FIX-L02` (`aks/src/lib/aks/structural/loads/examples.ts`):** Corrected `referenceZ: [0, 1, 1]` (which tilted all 12 example horizontal beams $45^\circ$ sideways) to upright `[0, 0, 1]` for non-vertical members and `[1, 0, 0]` for vertical columns.
- **`FIX-L03` (`aks/src/features/viewer/scene/load-layer.ts`):** Upgraded 2D single-plane arrowheads and flat support icons to 3D dual-orthogonal arrowheads and 4-edge 3D pyramid/cross-plate supports legible from all orbit angles.
- Remaining minor visual item (`REV-L07`): dense sprite pills can overlap slightly at beam midpoints when multiple loads share one span (scheduled for label staggering/LOD in V0.3.5).

---

## 3. Summary Verdict

- **V0.3.3 Post-Fix Verdict:** **`Approved with limitations`**
- **V0.3.4 Phase C Verdict:** **`Approved with limitations`**
- **Solver readiness:** **`solverReady: false`** (V0.3.4 is an authoring, inspection, and static-resultant verification layer; it performs no structural analysis, reaction calculation, internal forces, stability check, or code design).
- **Commercial BIM & physical tablet caveat:** IFC load/support verification relies on synthetic STEP fixtures plus the 5-file buildingSMART geometry/material reference corpus; mobile/tablet checks ran in Playwright emulation, not physical tablet hardware.
