# AKS V0.4.3 — Load Transfer Engine Architecture

- **Milestone:** `V0.4.3 — Load Transfer Engine`
- **Status:** Implemented with explicit engineering boundaries (`meshReady: false`, `numericalStabilityVerified: false`, `analysisReady: false`, `solverReady: false`)
- **Core Module Root:** `aks/src/lib/aks/structural/load-transfer/`
- **UI / Visualization Integration:** `aks/src/features/viewer/scene/load-transfer-layer.ts`, `aks/src/features/viewer/components/load-transfer-panel.tsx`, `aks/src/features/viewer/state/load-transfer-display.ts`

---

## 1. Mission & Architectural Invariants

The Load Transfer Engine transforms surface-hosted loads (uniform, regional, linearly varying, linear, concentrated, and surface self-weight) on planar analytical surfaces (`V0.4.2`) into:

1. **Mechanically equivalent member loads (`EquivalentMemberLoad`)** compatible with the `V0.3.4` canonical member load schema, and
2. **Mesh-independent FEM load descriptors (`FemLoadDescriptor`)** ready for consumption by `V0.4.4 — Discretization & Mesh Engine`.

### Hard Architectural Invariants

- **Single Canonical Source of Truth:** `StructuralProject` (`schemaVersion: 1`, SI units, Z-up global frame) remains the sole canonical model. Derived loads are **never** written into authored `model.loads`.
- **UI & Renderer Independence:** All 12 modules under `aks/src/lib/aks/structural/load-transfer/` are pure TypeScript with zero imports from React, Next.js, Zustand, or Three.js.
- **Explicit Solver Exclusivity:** For every source surface load, at most **one** representation (`equivalentMemberLoads` OR `femDescriptor`) may have `activeForSolver: true`. Simultaneous activation triggers an explicit error diagnostic (`ltr-fem-member-exclusivity-conflict`, rule `LTR-007`).
- **Mechanical Honesty:** Tributary distributions are explicitly tagged as geometric/static approximations (`assumptions`, `limitations`), never presented as exact elastic plate solutions. Unsupported geometries emit explicit diagnostics rather than silently inventing load paths.
- **No Fake Rescaling:** Conservation checks verify force and moment equilibrium independently (`verifyLoadConservation`) and never silently normalize or rescale transferred loads to hide errors.

---

## 2. Module Decomposition (`load-transfer/`)

| Module | Responsibility |
|---|---|
| `tolerances.ts` | Centralized scale-aware SI `LoadTransferTolerancePolicy` (geometric, area, force, moment, overlap tolerances). |
| `contracts.ts` | Strongly typed discriminated contracts (`SurfaceLoadTransferResult`, `TributaryRegion`, `EquivalentMemberLoad`, `FemLoadDescriptor`, `ConservationCheck`, `LoadProvenanceRecord`, `LoadDependencyGraph`, `LoadTransferReport`). |
| `polygon2d.ts` | Deterministic ear-clipping triangulation with Eberly hole-bridging, Sutherland-Hodgman clipping, triangle-set intersection & subtraction, 3-point edge-midpoint Gauss quadrature (exact for degree-2 integrands) with Neumaier summation, 2D segment clipping against polygon-with-holes, and exact vertex-sliced linear moment-preserving projection (`w0 = 4F/du - 6Mu/du²`, `w1 = 6Mu/du² - 2F/du`). |
| `surface-loads.ts` | `LTR-02`–`LTR-06`: uniform, regional, linearly varying, line, point, and homogeneous/multilayer surface self-weight evaluation with explicit `actual-surface` vs `projected-horizontal` area basis on inclined surfaces. |
| `supports.ts` | `SupportingMemberResolver`: extracts eligible supporting members from confirmed `surface.connections` and computes local support geometry and connection eccentricities. |
| `tributary.ts` | `LTR-07`: deterministic one-way strip partitioning, rectangular 4-edge perimeter detection, and two-way 45° yield-line tributary partitioning + tributary overlap detection. |
| `member-projection.ts` | `LTR-10`: projects tributary load contributions onto receiver member centerlines in global SI coordinates, handling reversed member directions and connection eccentricity couples ($r_{\text{ecc}} \times f$). |
| `fem-projection.ts` | `LTR-11`: generates mesh-independent `FemLoadDescriptor` records and exposes `femMeshLoadProjectorContract` (`fe = ∫ Nᵀp dΩ`, pending `V0.4.4`). |
| `conservation.ts` | `LTR-13`: independent vector force, moment, loaded-area, and tributary-overlap equilibrium audit. |
| `strategies.ts` | `LTR-04`, `LTR-05`, `LTR-08`, `LTR-09`: strategy orchestration (`one-way`, `two-way-tributary`, `direct`, `fem-surface`, transparent `recommended`). |
| `provenance.ts` | `LTR-12`: deterministic `stableHash` IDs, granular per-`(surface, load)` dependency fingerprints, provenance records, and `LoadDependencyGraph`. |
| `engine.ts` | `LoadTransferEngine` with incremental LRU-bounded item caching, cooperative `AbortSignal` cancellation, progress callbacks, double-counting guards, per-member summaries, and readiness summary. |

---

## 3. Supported Transfer Strategies & Validity Domains

| Strategy | Domain of Validity | Method & Assumptions | Unsupported Cases Behavior |
|---|---|---|---|
| `one-way` | Planar surface with $\ge 2$ parallel supporting members orthogonal to declared/resolved `spanDirectionLocal`. | Exact 1D static lever-arm equilibrium per strip; supports multi-bay internal supports and through openings; preserves vector force and 3D moment exactly. | Cantilever overhangs outside support span, $<2$ parallel supports, or non-parallel supports emit explicit diagnostics (`ltr-unsupported-cantilever`, `ltr-unsupported-one-way-geometry`) and flag unassigned regions. |
| `two-way-tributary` | Rectangular planar surface with 4 confirmed perimeter supporting members along all 4 edges. | Classic 45° bisector triangular/trapezoidal yield-line tributary partition (geometric approximation; ignores stiffness ratios, orthotropy, continuity, and torsion). | Non-rectangular polygons, missing perimeter edge, or irregular opening geometry emit `ltr-unsupported-two-way-geometry` and keep load unassigned (recommending `one-way` or `fem-surface`). |
| `direct` | Surface point or line load lying directly on a confirmed supporting member within geometric tolerance. | Direct projection onto the coincident supporting member (including eccentricity couple if offset). | Loads not coincident with a confirmed support emit `ltr-point-transfer-unresolved` / `ltr-line-transfer-unresolved`. |
| `fem-surface` | Any valid planar surface load (arbitrary polygon, openings, inclined, point/line/regional/variable/self-weight). | Preserves load exclusively as mesh-independent `FemLoadDescriptor` (`activeForSolver: true`) with zero equivalent member loads. | Invalid surface geometry or non-finite load parameters emit `LTR-001` / `LTR-002` errors. |
| `recommended` | Transparent selector: chooses `two-way-tributary` when rectangular 4-edge perimeter and aspect ratio $\le 2$, `one-way` when $\ge 2$ parallel supports exist, `direct` for on-support point/line loads, else `fem-surface`. | Always records both `requestedStrategy: "recommended"` and the concrete `resolvedStrategy`. | Never silently falls back without declaring `resolvedStrategy` and assumptions. |

---

## 4. Schema Extensions & Backwards Compatibility (`schemaVersion: 1`)

All extensions in `aks/src/lib/aks/structural/model.ts` and `serialization.ts` are strictly **additive**:

- `SurfaceSection`: optional `family: "multilayer"` with `layers: SurfaceLayer[]` (thickness + material + optional density override).
- `StructuralLoad`: optional `active?: boolean` and `transfer?: SurfaceLoadTransferConfig` (`strategy`, `spanDirectionLocal`, `supportMemberIds`, `activeRepresentation`, `eligible`).
- `StructuralLoadAction`:
  - `surface`: extended with `areaBasis?: "actual-surface" | "projected-horizontal"`, `regionLocal?: readonly Point2[]`, and `variation?: SurfaceLoadVariation`.
  - `surface-line`: `startLocal`, `endLocal`, `forceNPerM`, optional `endForceNPerM`, `momentNmPerM`, `endMomentNmPerM`.
  - `surface-point`: `pointLocal`, `forceN`, optional `momentNm`.
  - `self-weight`: extended `scope.mode` with `"all-surfaces" | "surfaces" | "all-structural"`, plus single-surface target `{ kind: "surface", id }`.

Existing `V0.2.0`–`V0.4.2` `*.aks.json` files deserialize with zero breaking changes.

---

## 5. Validation & Readiness Integration (`LTR-001`–`LTR-008`)

Eight modular rules are registered in `aks/src/lib/aks/structural/validation/rules/load-transfer.ts` (bringing the Validation Engine from 67 to **75 rules**):

- `LTR-001`: Surface load validity (surface, case, frame, magnitude, region, openings, inclined `areaBasis`, variation, line/point domain, unsupported IFC surface loads).
- `LTR-002`: Surface self-weight prerequisites (section, thickness, material, density, gravity, multilayer layers).
- `LTR-003`: Supporting member & transfer strategy compatibility.
- `LTR-004`: Vector force and 3D moment conservation verification.
- `LTR-005`: Loaded area conservation and tributary overlap absence.
- `LTR-006`: Unresolved point/line loads and partial transfers.
- `LTR-007`: Double-counting prevention (duplicate surface self-weight, duplicate source identity, simultaneous FEM + member activation).
- `LTR-008`: FEM load descriptor completeness and validity for `V0.4.4`.

Readiness Gate (`validation/readiness.ts`) now tracks `surfaceLoadsValid`, `loadTransferEvaluated`, `loadTransferConservationVerified`, `loadTransferResolved`, `loadProjectionDescriptorsValid`, and `loadTransferReady`, while keeping `meshReady: false`, `numericalStabilityVerified: false`, `analysisReady: false`, and **`solverReady: false`**.
