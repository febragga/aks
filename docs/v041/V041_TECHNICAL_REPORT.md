# AKS V0.4.1 — Connectivity & Stability Engine Technical Report

- **Version:** `V0.4.1 — Connectivity & Stability Engine` (`aks@0.4.1`)
- **Branch:** `feat/connectivity-stability-engine` (branched from V0.4.0 `4ef1abc`; `main` untouched at `e84a4eb`)
- **Readiness Gate:** `topologyValid`, `connectivityChecked`, `constraintsChecked`, `supportConnectivityChecked`, `mechanismScreeningCompleted` operational · **`numericalStabilityVerified: false`** · **`solverReady: false`**

---

## 1. Executive Summary

AKS V0.4.1 delivers all **13 deliverables (`CON-01`–`CON-13`)** of the **Connectivity & Stability Engine**, evolving the canonical `StructuralProject` into an explicit topological and kinematic inspection environment without duplicating the canonical core or Validation Engine. Key capabilities include an $O(V+E)$ derived connectivity graph with visual-edit cache preservation, deterministic connected components, non-transitive controlled node merging, clear-span/centerline load-conserving analytical member splitting with `1:1 → 1:N` IFC association propagation, true 3D intersection classification (rejecting apparent XY plan crossings), component support connectivity, 3D local-to-global release compatibility, first-class `StructuralRigidLink` entities with exact small-displacement kinematics, `endOffsetsM` in global/local frames, 4-level preliminary mechanism screening (including 6-DOF rigid-body support wrench rank), **Potential Load Path — Topological Inspection**, 10 new validation rules (`CON-001`–`CON-010`, expanding the catalog to **59 modular rules**), a trilingual (`PT-BR`, `EN`, `FR`) Connectivity Workspace, and scale benchmarks up to `54,144` entities.

---

## 2. Baseline Reproduced

Baseline `4ef1abc` (`aks@0.4.0`) was independently reproduced in [`V041_BASELINE_AUDIT.md`](V041_BASELINE_AUDIT.md):
- `npm run typecheck`: PASS (`0` errors) · `npm run lint`: PASS (`0` errors)
- `npm test`: PASS (`193` tests across `28` test files)
- `npm run test:ifc-reference`: PASS (`5/5` buildingSMART vs IfcOpenShell `0.8.5`) · `npm run test:loads-ifc-reference`: PASS (`5/5`)
- `FIX-M05`: Verified closed (`tests/instance-updates.test.mjs`).

---

## 3. Benchmarks & Comparison with V0.4.0

Environment: Node `v22.14.0`, `win32-x64` ([`connectivity-benchmark.json`](evidence/connectivity-benchmark.json)):

### 3.1 Scale Benchmarks (`CON-13`)

| Scale | Total Entities | V0.4.0 Validation Cold (ms) | V0.4.1 Connectivity Cold (ms) | V0.4.1 Warm Cache (ms) | Visual-Edit Cache Hit | Breakdown: Graph / Comp / Ix / Screen (ms) | Heap Delta (MB) |
|---:|---:|---:|---:|---:|:---:|---|---:|
| ~100 | 90 | 20.65 | 15.81 | 0.518 | `true` (0.394 ms) | 0.53 / 0.11 / 1.37 / 0.13 | 3.15 |
| ~1,000 | 1,274 | 47.46 | 29.77 | 3.245 | `true` (3.300 ms) | 6.19 / 1.41 / 10.97 / 0.57 | 5.21 |
| ~10,000 | 10,584 | 467.61 | 251.26 | 27.709 | `true` (25.841 ms) | 42.99 / 14.46 / 114.86 / 7.20 | 23.74 |
| ~50,000 | 54,144 | 3,330.77 | 1,750.06 | 149.908 | `true` (144.578 ms) | 249.53 / 75.62 / 1,067.55 / 32.92 | 81.90 |

### 3.2 Stress Scenarios

| Scenario | Entities | Result | Cold (ms) | Heap Delta (MB) |
|---|---:|---|---:|---:|
| `200-independent-components` | 700 | `200` components | 9.55 | 10.83 |
| `dense-400-intersections` | 120 | `400` 3D crossings | 3.89 | 3.24 |
| `120-rigid-links` | 768 | `120` rigid links evaluated | 16.84 | 0.24 |
| `successive-10-splits` | 42N / 74M | 10 splits + re-analyses | 34.28 | — |

*(Note: synthetic benchmark timings characterize tested topologies on Node v22.14.0 win32-x64 and are not universal asymptotic guarantees.)*

---

## 4. Schema, Persistence & IFC Compatibility

- **Schema:** `schemaVersion: 1` preserved with explicitly validated optional additive fields (`rigidLinks`, `endOffsetsFrame`, `parentMemberId`). All `V0.2.0`–`V0.4.0` files load losslessly; older V0.4.0 builds cleanly reject files using new V0.4.1 fields with `"project-schema"`.
- **Load Conservation Fix Discovered & Verified:** Testing member splitting on members carrying bilateral `endOffsetsM` revealed a clear-span vs centerline load-remapping moment discrepancy. `loads/split.ts` was upgraded to map distributed & concentrated loads against each child segment's effective `resolveActionSpan()`, achieving exact force (`< 1e-6 N`) and moment (`< 1e-5 N·m`) conservation around a common global origin.
- **IFC & Dual View:** All `5/5` buildingSMART reference fixtures and `5/5` load IFC fixtures pass without regression. `split-member` now evolves IFC `PhysicalAssociation` cleanly from `1:1 → 1:N` while preserving Undo restoration to `1:1`.

---

## 5. Verification Results

All automated checks were executed and reproduced cleanly on branch `feat/connectivity-stability-engine` (Node `v22.14.0`, Next.js `16.4.6` Turbopack):

| Verification Command | Result | Verified Outcome / Evidence |
|---|---|---|
| `npm run typecheck` | PASS | `0` TypeScript errors (`tsc --noEmit`) |
| `npm run lint` | PASS | `0` ESLint errors, `0` warnings |
| `npm test` | PASS | **`203/203`** tests across **`29`** test files (`0` failed, `0` skipped; `193` from V0.4.0 + `10` new suites `22.1`–`22.10` in `tests/connectivity-engine.test.mjs`) |
| `npm run test:ifc-reference` | PASS | `5/5` buildingSMART reference IFC models vs IfcOpenShell `0.8.5` (`0` mismatches) |
| `npm run test:loads-ifc-reference` | PASS | `5/5` IFC load reference models (`0` regressions) |
| `npm run benchmark:connectivity` | PASS | Scale `90`–`54,144` entities + 4 stress scenarios ([`connectivity-benchmark.json`](evidence/connectivity-benchmark.json)) |
| `npm run build` | PASS | Next.js production build (`8` static pages) |
| `GEOGEN_STATIC_EXPORT=1 npm run build` | PASS | Static export build (`8` static pages) |
| `npm run test:connectivity:browser` | PASS | Playwright + Axe WCAG 2.2 AA: `0` console/page errors, `0` Axe violations, `0px` horizontal overflow across Desktop (PT-BR Light: components, split/merge/rigid-link/end-offset/load-path/screening/Undo-Redo), Tablet (FR Dark), Mobile (EN Light) ([`connectivity-browser.json`](evidence/connectivity-browser.json)) |
| `npm run test:roadmap:browser` | PASS | `39` milestones, `6` phases, `V0.4.1` `implemented`, `V0.4.2` `planned`, `0` Axe violations |
| `npm run test:validation:browser` | PASS | Validation Workspace with `59` rules + expanded readiness gate, `0` errors, `0` Axe violations |
| `npm run test:aks` | PASS | Core AKS workspace E2E, `0` errors, `0` Axe violations, `0px` mobile overflow |
| `npm run test:dual-view:browser` | PASS | Physical, Analytical, Overlay & Split Dual View synchronization, `0` errors, `0` Axe violations |

---

## 6. Verdict

**Classification: `Approved with limitations`**

All 13 deliverables (`CON-01`–`CON-13`), 10 new validation rules (`CON-001`–`CON-010`, expanding the catalog to 59 modular rules), 203 unit/metamorphic tests, 5 Playwright + Axe browser suites, IFC reference suites, and production/static builds passed cleanly with zero regressions. Limitations are explicitly architectural and scope-governed (`numericalStabilityVerified: false`, `solverReady: false`, 2D surfaces deferred to `V0.4.2`, emulated tablet/mobile hardware).

---

## 7. Limitations & Risks

1. **`numericalStabilityVerified: false` & `solverReady: false`:** V0.4.1 screening never substitutes for global stiffness matrix assembly, factorization, or eigenvalue/buckling analysis (`V0.5.0+`).
2. **2D Surfaces Deferred to V0.4.2:** `StructuralSurface` modeling, slab meshing (`V0.4.4`), and tributary/FEM load transfer (`V0.4.3`) are intentionally excluded.
3. **Physical Hardware:** Tablet/mobile responsiveness and WCAG 2.2 AA Axe checks run in Chromium emulation; physical tablet and dedicated GPU validation remain pending.
4. **Axe Automation Scope:** Passing automated Axe checks does not constitute complete manual WCAG 2.2 compliance certification.
