# AKS V0.3.4 — Findings Register

Independent Phase C audit findings classified by severity (`Critical`, `High`, `Medium`, `Low`, `Information`). Zero `Critical` or `High` defects were found in V0.3.4; four `Medium` defects were fixed and verified locally during Phase C (`FIX-L01`..`FIX-L04`), and remaining non-blocking items are documented with explicit routing.

---

## Summary Table

| ID | Severity | Area | File & Line | Status | Resolution / Target |
|---|---|---|---|---|---|
| `REV-L01` | Medium | Brand / UI | `aks/app/globals.css` (load tabs/fieldset/hover) | **Closed (Phase C)** | `FIX-L01` — AKS Vermelho Mineral tokens applied & visually verified |
| `REV-L02` | Medium | Examples / Geometry | `aks/src/lib/aks/structural/loads/examples.ts:21` | **Closed (Phase C)** | `FIX-L02` — Upright `referenceZ` `[0,0,1]` / `[1,0,0]` applied & verified |
| `REV-L03` | Medium | 3D Symbology | `aks/src/features/viewer/scene/load-layer.ts` | **Closed (Phase C)** | `FIX-L03` — Dual-plane 3D arrowheads & 3D support geometry verified |
| `REV-L04` | Medium | Math / Guardrails | `aks/src/lib/aks/structural/loads/query.ts:152,165,175,185` | **Closed (Phase C)** | `FIX-L04` — Projection snap `1e-8`, zero-density/zero-gravity, anisotropic thermal guard |
| `REV-L05` | Medium | IFC Semantics | `aks/src/lib/aks/structural/ifc-adapter.ts:462`, `loads/ifc-load.ts:36` | **Open (Documented)** | Deferred to V0.8.0 (or post-V0.3.4 IFC refinement) with real BIM files |
| `FIX-M05` | Medium | WebGL Performance | `aks/src/features/viewer/scene/physical-sections-layer.ts` | **Deferred (Planned)** | Formally absorbed into **V0.3.5** (`V035_RENDERING_PERFORMANCE_PLAN.md`) |
| `REV-L06` | Low | Member Roles | `aks/src/lib/aks/structural/loads/query.ts:71` | **Open (Documented)** | Include/evaluate `"cable"` policy in V0.4.0 / V0.5.0 |
| `REV-L07` | Low | 3D Labels UX | `aks/src/features/viewer/scene/load-layer.ts:160-179` | **Open (Documented)** | Staggered label placement / LOD in **V0.3.5** |
| `REV-L08` | Low | Catalog Metadata | `aks/src/lib/aks/structural/materials/catalog.ts:10` | **Open (Documented)** | Replace third-party NBR 6118 URL with `abntcatalogo.com.br` |
| `REV-L09` | Low | Authoring UX | `aks/src/lib/aks/structural/commands.ts` | **Open (Documented)** | Add dedicated `reverse-member` command in future authoring pass |

---

## Detailed Findings

### `REV-L01` — Leftover AKG Blue Tokens in Load Workspace Controls (`Medium` — Closed)
- **Location:** `aks/app/globals.css` (`.aks-load-tabs [aria-pressed="true"]`, `.aks-load-dialog fieldset`, `.aks-load-hover`)
- **Observed:** Active tabs, fieldset borders, and hover badges used AKG blue (`#124c84`, `#dbeafe`, `#a7bace`, `#edf5fe`, `#1e3551`), violating AKS Vermelho Mineral brand identity.
- **Expected:** AKS Vermelho Mineral (`#9E3B3E` light / `#E5B2B3` dark) and neutral architectural surfaces.
- **Root Cause:** Styles were derived from earlier AKG/section patterns without updating accent tokens.
- **Impact:** Brand inconsistency visible in desktop/tablet/mobile screenshots.
- **Fix Applied (`FIX-L01`):** Updated CSS variables and selectors to AKS Vermelho Mineral tokens in light and dark modes; re-verified in refreshed `docs/v034/evidence/*.png` screenshots and Axe contrast checks (0 violations).

### `REV-L02` — Example Beams Tilted 45° Sideways (`Medium` — Closed)
- **Location:** `aks/src/lib/aks/structural/loads/examples.ts:21`
- **Observed:** Helper function set `referenceZ: [0, 1, 1]` for all members in the 12 built-in load examples, tilting every horizontal beam's local $y/z$ frame and physical I-section $45^\circ$ sideways.
- **Expected:** Upright `[0, 0, 1]` for non-vertical members and `[1, 0, 0]` for vertical columns.
- **Root Cause:** Convenience vector meant to avoid vertical collinearity was applied indiscriminately to horizontal members.
- **Impact:** Misleading visual orientation of beams and local load axes in built-in examples.
- **Fix Applied (`FIX-L02`):** Selected `[1, 0, 0]` when $|t_z| > 0.99$ and `[0, 0, 1]` otherwise; verified upright beam in `loads-desktop-physical-pt.png` and added regression assertion in `aks/tests/loads-engine.test.mjs`.

### `REV-L03` — Single-Plane 2D Arrowheads & Flat Support Icons (`Medium` — Closed)
- **Location:** `aks/src/features/viewer/scene/load-layer.ts`
- **Observed:** Load arrowheads used a single fin pair and supports drew a flat 2D triangle, becoming edge-on and visually illegible from oblique camera views.
- **Expected:** 3D multi-plane symbology legible from arbitrary 3D orbit angles.
- **Fix Applied (`FIX-L03`):** Added orthogonal secondary arrowhead fins (`fin2`) and 4-edge 3D pyramid/cross-plate support geometry; re-verified across desktop/tablet/mobile browser suites.

### `REV-L04` — Guardrails for Near-Parallel Projection, Zero-Density/Zero-Gravity & Anisotropic Thermal (`Medium` — Closed)
- **Location:** `aks/src/lib/aks/structural/loads/query.ts:152, 165, 175, 185`
- **Observed:**
  1. Exact `projection === 0` check missed float64 rounding residuals ($\sim 10^{-16}$) on oblique parallel bars.
  2. `massKg <= 0` rejected valid idealized weightless members (`densityKgM3 === 0`) while allowing `accelerationMS2 = [0, 0, 0]` without blocking.
  3. Uniform/gradient thermal strain formulas ($\varepsilon = \alpha \Delta T$) evaluated on `timber` (`linear-orthotropic`) without blocking isotropic assumption.
- **Expected:** Snap `projection <= 1e-8` to `0` with `load-zero-projection`; allow `ρ = 0` (`massKg < 0` invalid) while blocking $\|\mathbf{g}\| = 0$; block isotropic thermal evaluation on anisotropic/orthotropic/composite materials with `load-thermal-material`.
- **Fix Applied (`FIX-L04`):** Implemented all three guardrails in `loads/query.ts` and covered all cases in `aks/tests/loads-engine.test.mjs` (`168/168` passing).

### `REV-L05` — Strict Rejection of Omitted `$` Components in IFC Load Tuples & IFC4 LoadCase Coefficient (`Medium` — Open / Policy)
- **Location:** `aks/src/lib/aks/structural/loads/ifc-load.ts:36`, `aks/src/lib/aks/structural/ifc-adapter.ts:462`
- **Observed:** `IfcStructuralLoadSingleForce` with `(ForceX=$, ForceY=$, ForceZ=-10000)` emits `warning:partial-conditions` instead of assuming `0` for omitted components; IFC4 `IfcStructuralLoadCase` with `Coefficient=$` emits `warning:ambiguous-assignment` and flags the case as unavailable.
- **Context:** This strictness was intentionally chosen and unit-tested by Codex (`loads-ifc.test.mjs:73-89, 143-149`) to avoid silently fabricating zeros. However, major commercial BIM exporters (Revit, Robot, RFEM) frequently omit optional `$` attributes in IFC STEP files.
- **Impact:** Valid real-world IFC4 analytical exports may import with blocked loads or unavailable load cases until an explicit standards-aligned/user-confirmed policy is added.
- **Recommendation:** Keep strict conservative default for V0.3.4 (honest diagnostic, zero silent assumptions); add an opt-in buildingSMART optional-attribute normalization rule validated against real commercial BIM exports in **V0.8.0**.

### `REV-L06` — `cable` Member Role Excluded from Mechanical Load Evaluation (`Low` — Open)
- **Location:** `aks/src/lib/aks/structural/loads/query.ts:71`
- **Observed:** `mechanicalMember` excludes `"cable"`, blocking self-weight and thermal evaluation on cable members (`code: "load-unsupported"`).
- **Recommendation:** Revisit when tension-only / nonlinear cable semantics are formalized in **V0.4.0 / V0.5.0**.

### `REV-L07` — Midpoint Sprite Pill Overlap on Multi-Load Spans (`Low` — Open)
- **Location:** `aks/src/features/viewer/scene/load-layer.ts:160-179`
- **Observed:** Multiple loads acting on the same member place canvas sprite pills at nearly identical midpoints (`loads-desktop-physical-pt.png`).
- **Recommendation:** Add screen-space staggering, collision offset, or toggleable LOD in **V0.3.5**.

### `REV-L08` — Third-Party PDF Mirror Link for NBR 6118 (`Low` — Open)
- **Location:** `aks/src/lib/aks/structural/materials/catalog.ts:10`
- **Observed:** Source metadata cites `ikigai.eco.br` rather than official `abntcatalogo.com.br`. Also `ASTM A36` omits `densityKgM3` and `CA-50/CA-60` omit Poisson/shear modulus (intentional, documented).
- **Recommendation:** Update citation URL to official ABNT catalog in next catalog maintenance pass.

### `REV-L09` — No Dedicated `reverse-member` Authoring Command (`Low` — Open)
- **Location:** `aks/src/lib/aks/structural/commands.ts`
- **Observed:** Reversing a member's start/end orientation currently requires editing nodes or rebuilding the member rather than an atomic `reverse-member` command that swaps `start`/`end` releases and mirrors parametric load coordinates $s \mapsto 1-s$.
- **Recommendation:** Schedule in a future authoring polish pass alongside V0.3.5 or V0.4.0.
