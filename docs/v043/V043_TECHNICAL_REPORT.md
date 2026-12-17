# AKS V0.4.3 — Technical Report (Load Transfer Engine)

- **Version:** `V0.4.3 — Load Transfer Engine`
- **Branch:** `feat/load-transfer-engine` (branched from `main` at `61829e1ee66e9d9d0aa104f285aba8496e38d91a`, `V0.4.2`)
- **Classification:** **`Approved with limitations`**
- **Solver / Mesh Readiness:** `loadTransferReady: true | false | "not-applicable"`, **`meshReady: false`**, **`numericalStabilityVerified: false`**, **`analysisReady: false`**, **`solverReady: false`**

---

## 1. Executive Summary

`AKS V0.4.3` introduces the permanent, solver-independent **Load Transfer Engine** (`LTR-01`–`LTR-15`), enabling planar analytical surfaces (`V0.4.2`) to carry uniform, regional, linearly varying, linear, concentrated, and self-weight structural loads and transfer them into mechanically equivalent member loads (`V0.3.4` format) and mesh-independent FEM load descriptors (`V0.4.4` contract) with independent vector force and 3D moment conservation verification.

---

## 2. Baseline & Environment

- **Baseline Commit:** `61829e1ee66e9d9d0aa104f285aba8496e38d91a` (`aks@0.4.2`, `217/217` unit tests PASS).
- **Runtime:** Node.js `v22.14.0`, Next.js `16.4.6`, React `19.3.0`, Three.js `0.187.0`, TypeScript `5.x`, Playwright `1.65.1`, `@axe-core/playwright 4.14.1`.
- **Zero New External Dependencies Added.**

---

## 3. Deliverable Matrix (`LTR-01`–`LTR-15`)

| ID | Deliverable | Implementation | Classification |
|---|---|---|---|
| **LTR-01** | Canonical Surface Load Schema | `model.ts`, `serialization.ts`, `loads/query.ts`, `loads/commands.ts` (`schemaVersion: 1` additive, SI) | Implemented |
| **LTR-02** | Uniform Surface Loads | `load-transfer/surface-loads.ts` (openings subtracted, explicit `actual-surface` vs `projected-horizontal`) | Implemented |
| **LTR-03** | Regional & Variable Surface Loads | `load-transfer/surface-loads.ts`, `polygon2d.ts` (convex/concave clip, linear variation, unsupported nonlinear blocked) | Implemented |
| **LTR-04** | Linear & Concentrated Loads on Surfaces | `load-transfer/surface-loads.ts`, `strategies.ts` (direct, one-way, opening clipping, unresolved diagnostics) | Implemented |
| **LTR-05** | Surface Self-Weight | `surface-loads.ts`, `surfaces/engine.ts` (homogeneous + multilayer sections, gravity vector, duplicate guard) | Implemented |
| **LTR-06** | Supporting Member Resolution | `load-transfer/supports.ts` (confirmed `surface.connections`, local frame geometry, eccentricity capture) | Implemented |
| **LTR-07** | Tributary Area Partitioning | `load-transfer/tributary.ts` (one-way strip partition + rectangular 4-edge 45° yield-line partition + overlap check) | Implemented (with explicit geometric scope) |
| **LTR-08** | One-Way Load Transfer | `load-transfer/strategies.ts` (exact static lever-arm equilibrium, multi-bay supports, cantilever diagnostics) | Implemented |
| **LTR-09** | Two-Way Approximate Tributary Transfer | `load-transfer/strategies.ts` (45° triangular/trapezoidal; explicitly flagged as geometric approximation) | Implemented (with explicit approximation notice) |
| **LTR-10** | Equivalent Member Load Projection | `load-transfer/member-projection.ts` (canonical V0.3.4 format, moment-preserving linear slicing, reversed members, eccentricity couples) | Implemented |
| **LTR-11** | Mesh-Independent FEM Load Descriptors | `load-transfer/fem-projection.ts` (`FemLoadDescriptor` + `femMeshLoadProjectorContract` pending V0.4.4) | Implemented |
| **LTR-12** | Provenance & Dependency Tracking | `load-transfer/provenance.ts` (`stableHash` IDs, granular fingerprints, `LoadDependencyGraph`) | Implemented |
| **LTR-13** | Conservation Verification Engine | `load-transfer/conservation.ts` (independent vector force, 3D moment, area, overlap audit; zero silent rescaling) | Implemented |
| **LTR-14** | Validation Engine & Readiness Gate | `validation/rules/load-transfer.ts` (`LTR-001`–`LTR-008`, 75 total rules, `loadTransferReady`, `solverReady: false`) | Implemented |
| **LTR-15** | Load Transfer UI & 3D Visualization | `load-transfer-panel.tsx`, `load-transfer-layer.ts`, `load-transfer-display.ts`, `load-transfer-copy.ts` (PT-BR/EN/FR, 8 independent 3D layers, Surface & read-only Member Inspectors) | Implemented |

---

## 4. Architectural & Persistence Integrity

- `StructuralProject` (`schemaVersion: 1`) remains the single canonical model; derived `EquivalentMemberLoad` and `FemLoadDescriptor` items are strictly computed artifacts and never mutate `model.loads`.
- All transactional surface load creation/editing/deletion flows pass through `Command Bus` with atomic rollback and Undo/Redo.
- Backwards compatibility with `V0.2.0`–`V0.4.2` `*.aks.json` projects is preserved and verified by full regression tests.

---

## 5. Mathematical & Numerical Verification

See [V043_NUMERICAL_VALIDATION.md](V043_NUMERICAL_VALIDATION.md):
- **21/21 independent Python 50-digit `Decimal` oracle checks PASS** across Cases A–F and 30° inclined roof (`max relError = 3.638e-16`, `max force residual = 1.455e-11 N`, `max moment residual = 5.821e-11 N·m`).
- **13/13 analytical & adversarial unit tests PASS** (`aks/tests/load-transfer.test.mjs`).

---

## 6. Performance Benchmarks

See [V043_BENCHMARKS.md](V043_BENCHMARKS.md) and [load-transfer-benchmark.json](evidence/load-transfer-benchmark.json):
- `10` surfaces (`20` loads): `12.924 ms` cold median, `1.772 ms` single-surface incremental edit (`19/20` cache hits).
- `100` surfaces (`200` loads): `98.879 ms` cold median, `12.092 ms` incremental edit (`199/200` cache hits).
- `1,000` surfaces (`2,000` loads, `16,000` derived member loads): `946.716 ms` cold median, `127.094 ms` incremental edit (`1,999/2,000` cache hits), `43.61 ms` clean cooperative cancellation (`AbortController`).

---

## 7. Automated Verification & Quality Gates

| Gate / Command | Result | Details |
|---|---|---|
| `npm run lint` | **PASS** | `0` errors, `0` warnings |
| `npm run typecheck` | **PASS** | `0` TypeScript errors (`tsc --noEmit`) |
| `npm test` | **PASS** | **`230/230`** tests across `31` files (`0` failed, `0` skipped; `3.23 s`) |
| `npm run test:ifc-reference` | **PASS** | `5/5` buildingSMART samples vs IfcOpenShell `0.8.5` |
| `npm run test:loads-ifc-reference` | **PASS** | `5/5` IFC2x3/IFC4/IFC4.3 load fixtures |
| Independent Python 50-digit Oracle | **PASS** | **`21/21`** checks (Cases A–F + 30° inclined roof; max rel. err `3.638e-16`) |
| `npm run benchmark:load-transfer` | **PASS** | `10` / `100` / `1,000` surfaces (`12.9` / `98.9` / `946.7 ms`, `100%` conservation, `43.61 ms` clean cancel) |
| `npm run build` (Next.js) | **PASS** | `8/8` static pages, Turbopack |
| `GEOGEN_STATIC_EXPORT=1 npm run build` | **PASS** | `8/8` static export pages |
| `npm run test:load-transfer:browser` (Next.js + Static) | **PASS** | PT-BR desktop light + FR tablet dark + EN mobile dark, `0` errors, `0` Axe WCAG 2.2 AA violations, `0px` overflow |
| `npm run test:roadmap:browser` (Next.js + Static) | **PASS** | 39 milestones synced (`V0.4.3` implemented, `V0.4.4+` planned), `0` Axe violations |
| `npm run test:surfaces:browser` | **PASS** | Zero regressions on V0.4.2 |
| `npm run test:connectivity:browser` | **PASS** | Zero regressions on V0.4.1 |
| `npm run test:validation:browser` | **PASS** | Zero regressions on V0.4.0 (`75` rules) |
| `npm run test:dual-view:browser` | **PASS** | Zero regressions on V0.3.5 |
| `npm run test:aks` | **PASS** | `0` console/page errors, `0` Axe violations, `0px` overflow |

---

## 8. Explicit Limitations & Future Scope

1. **No FEM Mesh or Structural Solver:** `meshReady: false`, `numericalStabilityVerified: false`, `analysisReady: false`, `solverReady: false`. No stiffness matrices, reactions, displacements, or internal force diagrams are computed.
2. **Two-Way Tributary Domain:** Restricted to 4-edge-supported rectangular panels using 45° yield-line geometry; irregular slabs, openings under two-way transfer, and floating point/line loads route transparently to `FemLoadDescriptor` (`V0.4.4+`).
3. **IFC Surface Load Interoperability:** IFC surface actions without verified SI unit conversion remain explicitly rejected (`ltr-unsupported-ifc-surface-load`) rather than guessed.
4. **Device Testing:** Touch/responsive layouts validated in Playwright Chromium emulation (desktop 1440×900, tablet 1024×768, mobile 390×844); physical tablet verification remains pending.

---

## 9. Handoff to V0.4.4

See [V043_FINAL_HANDOFF_TO_V044.md](V043_FINAL_HANDOFF_TO_V044.md) for the exact `FemLoadDescriptor`, constrained opening/connection, multilayer section, deterministic ID, and solver exclusivity contract.
