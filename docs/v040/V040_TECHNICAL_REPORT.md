# AKS V0.4.0 — Structural Validation Engine Technical Report

- **Version:** `V0.4.0 — Structural Validation Engine`
- **Branch:** `feat/structural-validation-engine`
- **Baseline Commit (`main`):** `e84a4eb` (`aks@0.3.5`)
- **Readiness Verdict:** `modelValid` operational for implemented checks · **`solverReady: false`**

---

## 1. Executive Summary

AKS V0.4.0 inaugurates milestone **V0.4 — Structural Validation & Analysis Readiness** by delivering a centralized, deterministic, UI-independent **Structural Validation Engine** operating directly over the canonical `StructuralProject` (`schemaVersion: 1`, SI, Z-up). The engine evaluates **49 modular rules** across 7 engineering categories (`integrity`, `geometry`, `section`, `material`, `boundary`, `loads`, `ifc`), provides a spatial-hash accelerated execution core scaling to `54,144` entities, exposes safe previewed transactional fixes through the existing Command Bus with full Undo/Redo, integrates a trilingual (`PT-BR`, `EN`, `FR`) Validation Workspace synchronized with Explorer, Inspector, and Dual View, and establishes the first formal multi-axis **Analysis Readiness Gate** while explicitly maintaining `solverReady: false`.

---

## 2. Baseline Summary

Full baseline reproduction on `e84a4eb` (`aks@0.3.5`) is documented in [`V040_BASELINE_AUDIT.md`](V040_BASELINE_AUDIT.md):
- `npm run typecheck`: PASS (`0` errors)
- `npm run lint`: PASS (`0` errors)
- `npm test`: PASS (`184/184` across 27 test files)
- `npm run test:ifc-reference`: PASS (`5/5` buildingSMART samples vs IfcOpenShell `0.8.5`)
- `npm run test:loads-ifc-reference`: PASS (`5/5`)
- `FIX-M05`: Verified closed in `aks/tests/instance-updates.test.mjs` (`0` geometry rebuilds, `0` matrix writes on color change, `geometries === 0` after `dispose()`).

---

## 3. Changes Implemented

### 3.1 Pure TypeScript Validation Core (`aks/src/lib/aks/structural/validation/`)
- `tolerances.ts`: Centralized SI tolerance policy and physical validity bounds.
- `types.ts`: Canonical interfaces for rules, issues, reports, profiles, five-state rule outcomes (`passed`, `failed`, `not-applicable`, `not-executed`, `inconclusive`), transactional fixes, readiness gates, and 0D/1D/2D entity taxonomy.
- `fingerprint.ts`: Order-invariant FNV-1a 64-bit model revision fingerprints and deterministic timestamp-free issue IDs.
- `context.ts`: O(1) lookup maps, uniform 3D spatial hashing for nodes and member AABBs, and memoized section/frame evaluators.
- `registry.ts`: Modular `ValidationRuleRegistry` with dependency-ordered topological sort.
- `rules/{integrity,geometry,section,material,boundary,loads,ifc-consistency}.ts`: 49 modular rules.
- `fixes.ts`: Revision-guarded transactional fix execution through `executeStructuralCommands()`.
- `readiness.ts`: Formal 8-axis `AnalysisReadinessGate` with strict `solverReady: false`.
- `engine.ts`: `ValidationEngine` with revision cache, scoped/incremental validation, and multi-criteria filtering.

### 3.2 Validation Workspace UI (`aks/src/features/viewer/`)
- `validation-copy.ts`: Complete `PT-BR`, `EN`, and `FR` translations for all controls, states, readiness badges, and 49 rules.
- `components/validation-panel.tsx`: `ValidationPopoverButton` & `ValidationWorkspacePanel` featuring profile selector, 6-metric counts grid, readiness banner (`modelValid` vs `solverReady: false`), outdated revision detection, 7 filters, Issue Inspector, non-destructive highlight toggle, and safe fix preview + confirmation dialog.
- `viewer.tsx` & `globals.css`: Integrated toolbar trigger in `.aks-dual-toolbar`, live fingerprint staleness tracking, Explorer/Inspector/DualView physical–analytical selection sync via `structuralSelectionBridge`, non-destructive highlight styling, and transactional fix execution with Undo/Redo.

### 3.3 Official Roadmap Update
- Updated `ROADMAP.md`, `aks/src/lib/aks/roadmap.ts`, `aks/tests/roadmap.test.mjs`, `aks/scripts/verify-roadmap.mjs`, `aks/package.json` (`0.4.0`), and `aks/src/lib/akg/product.ts` (`0.4.0`) to reflect the complete `V0.4.0`–`V0.4.5` sub-roadmap, downstream `V0.5.0`–`V1.0.0`, and long-term Structural Design Engine across 6 phases and 39 milestones.

---

## 4. Benchmarks (`aks/scripts/benchmark-validation.mjs`)

Environment: Node `v22.14.0`, `win32-x64`, single-threaded deterministic evaluation of all 49 rules on synthetic 3D grid frames (evidence: `docs/v040/evidence/validation-benchmark.json`):

| Scale Target | Nodes | Members | Supports | Total Entities | Cold Run (ms) | Warm Cache (ms) | Heap Delta (MB) | `modelValid` | `solverReady` |
|---:|---:|---:|---:|---:|---:|---:|---:|:---:|:---:|
| ~100 | 27 | 54 | 9 | 90 | 19.94 | 0.404 | 1.61 | `true` | `false` |
| ~1,000 | 343 | 882 | 49 | 1,274 | 54.56 | 3.031 | 8.04 | `true` | `false` |
| ~10,000 | 2,744 | 7,644 | 196 | 10,584 | 502.07 | 26.776 | 69.07 | `true` | `false` |
| ~50,000 | 13,824 | 39,744 | 576 | 54,144 | 3,813.83 | 162.195 | 163.85 | `true` | `false` |

Sub-quadratic broad-phase spatial hashing keeps `10k` entities near `0.5 s` cold and `~27 ms` warm cache, and `54k` entities under `4 s` cold without browser crashes or external libraries.

---

## 5. Compatibility & Persistence

- **IFC Compatibility:** All `5/5` buildingSMART reference fixtures and `5/5` load IFC fixtures pass without regression. Manual analytical elements without IFC provenance are never penalized (`IFC-001`, `IFC-005`), and many-to-many physical-to-analytical links are preserved.
- **Native Persistence (`*.aks.json`):** `schemaVersion: 1` is untouched. Validation reports are computed deterministically from snapshots and are never embedded inside persisted models, ensuring 100% forward and backward compatibility with `V0.2.0`–`V0.3.5` projects.
- **Dual View System:** Physical, Analytical, Overlay, and Split views remain fully operational, with diagnostic selection synchronizing smoothly across Explorer, Inspector, and physical–analytical pairs without contaminating original materials.

---

## 6. Verification Results

All automated, IFC reference, build, and Playwright + Axe WCAG 2.2 AA suites executed cleanly on `aks@0.4.0`:

| Check | Command | Result | Evidence |
|---|---|---|---|
| TypeScript strict check | `npm run typecheck` | **PASS** (`0` errors) | Exit code 0 |
| ESLint | `npm run lint` | **PASS** (`0` errors) | Exit code 0 |
| Unit & regression suite | `npm test` | **PASS** (`193/193`, `0` failed, `0` skipped) | 184 pre-existing + 9 new V0.4.0 suites (`18.1`–`18.9`) |
| buildingSMART IFC reference | `npm run test:ifc-reference` | **PASS** (`5/5`, `0` mismatches) | Verified vs IfcOpenShell `0.8.5` |
| IFC loads reference | `npm run test:loads-ifc-reference` | **PASS** (`5/5`) | IFC2x3 / IFC4 / IFC4X3_ADD2 |
| Scale benchmarks | `npm run benchmark:validation` | **PASS** (`90`–`54,144` entities) | `docs/v040/evidence/validation-benchmark.json` |
| Production build | `npm run build` | **PASS** | Next.js 16.4.6 Turbopack (8 static pages) |
| Static export build | `GEOGEN_STATIC_EXPORT=1 npm run build` | **PASS** | Static export verified |
| Validation UI E2E + Axe | `npm run test:validation:browser` | **PASS** (`0` errors, `0` Axe violations) | Desktop PT-BR Light/Dark, fix preview/apply/Undo, Tablet FR, Mobile EN |
| Roadmap UI E2E + Axe | `npm run test:roadmap:browser` | **PASS** (`0` errors, `0` Axe violations) | 39 milestones, 6 phases, MEP filter, PT-BR/EN/FR |
| AKS Workspace E2E + Axe | `npm run test:aks` | **PASS** (`0` errors, `0` Axe violations) | `0px` mobile overflow |
| Dual View E2E + Axe | `npm run test:dual-view:browser` | **PASS** (`0` errors, `0` Axe violations) | Physical/Analytical/Overlay/Split intact |

---

## 7. Known Limitations & Risks

1. **`solverReady` remains `false`:** No stiffness assembly, linear solving, displacement/force calculation, or definitive numerical stability proof exists in V0.4.0.
2. **Connectivity & Mechanisms:** `GEO-002`, `GEO-006`, `GEO-007`, and `BND-006` provide diagnostic screening only; full topological connectivity graphs, node merging, member splitting, rigid links, end offsets, and mechanism screening belong to `V0.4.1`.
3. **2D Surfaces / Slabs:** Only architectural readiness contracts and modular rule registration exist; native slab/plate/shell entities and IFC surface extraction belong to `V0.4.2`.
4. **Physical Hardware:** Tablet and mobile layouts are verified via Chromium Playwright emulation + Axe WCAG 2.2 AA; physical tablet and dedicated GPU verification remain pending.
5. **Worker Offloading:** Current engine runs synchronously (completing `10k` entities in ~0.5 s); Worker offloading for `50k+` interactive edits is planned alongside `V0.4.5` analysis worker infrastructure.
