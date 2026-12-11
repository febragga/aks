# AKS V0.4.1 — Phase A Baseline Audit (`Connectivity & Stability Engine`)

- **Audit Date:** 2026-12-11
- **Active Branch:** `feat/connectivity-stability-engine` (branched from verified V0.4.0 tip `4ef1abc`; `main` remains untouched at `e84a4eb` awaiting human merge)
- **Target Version:** `V0.4.1 — Connectivity & Stability Engine` (second milestone of `V0.4 — Structural Validation & Analysis Readiness`)
- **App Package Version at Baseline:** `aks@0.4.0` (`StructuralProject.schemaVersion: 1`, SI, global Z-up, right-handed local frames)

---

## 1. Git & Branch State

- `main`: `e84a4eb` (`V0.3.5 — Dual View System`)
- `feat/structural-validation-engine`: `4ef1abc` (`V0.4.0 — Structural Validation Engine`, working tree clean, 12 commits ahead of `main`)
- `feat/connectivity-stability-engine`: branched cleanly from `4ef1abc` to preserve all V0.4.0 deliverables without merging automatically into `main` or rewriting shared history.

---

## 2. Reproduced Baseline Checks (2026-12-11)

All checks were freshly executed on `4ef1abc` (`Node v22.14.0`, `win32-x64`):

| Check | Command | Result | Exact Counts |
|---|---|---|---|
| TypeScript strict | `npm run typecheck` | **PASS** | `0` errors |
| ESLint | `npm run lint` | **PASS** | `0` errors |
| Unit & regression suite | `npm test` | **PASS** | **`193` tests** across **`28` test files** (`0` suites wrapper, `193` pass, `0` fail, `0` skipped) |
| buildingSMART IFC reference | `npm run test:ifc-reference` | **PASS** | **`5/5`** models vs IfcOpenShell `0.8.5` (`0` mismatches) |
| IFC Loads reference | `npm run test:loads-ifc-reference` | **PASS** | **`5/5`** tests (`1` file) |
| `FIX-M05` regression | `tests/instance-updates.test.mjs` | **PASS** | `1/1` (`0` geometry rebuilds, `0` matrix writes, `geometries === 0` after `dispose()`) |

### Reproduced V0.4.0 Validation Benchmarks (`npm run benchmark:validation`)

| Scale Target | Nodes | Members | Supports | Total Entities | Cold Run (ms) | Warm Cache (ms) | Heap Delta (MB) | `modelValid` | `solverReady` |
|---:|---:|---:|---:|---:|---:|---:|---:|:---:|:---:|
| ~100 | 27 | 54 | 9 | 90 | 20.65 | 0.460 | 1.58 | `true` | `false` |
| ~1,000 | 343 | 882 | 49 | 1,274 | 47.46 | 3.346 | 8.09 | `true` | `false` |
| ~10,000 | 2,744 | 7,644 | 196 | 10,584 | 467.61 | 29.323 | 71.18 | `true` | `false` |
| ~50,000 | 13,824 | 39,744 | 576 | 54,144 | 3,330.77 | 158.151 | 166.79 | `true` | `false` |

---

## 3. Canonical Core & Validation Audit Findings

1. **`StructuralModel` (`aks/src/lib/aks/structural/model.ts`):**
   - Canonical collections: `nodes`, `members`, `surfaces`, `sections`, `materials`, `connections`, `supports`, `releases`, `loadCases`, `loads`, `combinations`, `physicalAssociations`, `retained`, `importDiagnostics`, optional `groups` and `modifications`.
   - `StructuralMember` already carries optional `endOffsetsM?: Readonly<{ start?: Vector; end?: Vector }>` and `unresolvedEndOffsets?: true`, **but** lacks an explicit reference-frame discriminator (`endOffsetsFrame?: "global" | "local"`) and dedicated `edit-member-offsets` command in `commands.ts`.
   - No canonical `rigidLinks` collection exists yet (`MemberType` only has `"rigid-link"` as a legacy member tag). V0.4.1 must introduce first-class `StructuralRigidLink` entities on `StructuralModel.rigidLinks?: readonly StructuralRigidLink[]` with strict backward-compatible loading of `schemaVersion: 1` files (`rigidLinks` optional on disk, defaulting cleanly to `[]`) AND explicit schema documentation (`schemaVersion: 1` additive backward-compatible extension vs `schemaVersion: 2` — see Section 4 below).
2. **`StructuralCommand` (`commands.ts`) & `loads/split.ts`:**
   - `merge-nodes` exists for basic node merging, **but**:
     - lacks non-transitive diameter-bounded candidate clustering;
     - blocks merging whenever two merged nodes both hold nodal loads (even when mechanically compatible in same load case/frame) without explicit aggregation policy;
     - does not remap `rigidLinks` or expose a pre-execution `MergePreview` with conflict & impact breakdown.
   - `split-member` exists and calls `splitMemberActions` (`loads/split.ts`), **but**:
     - only accepts `midpoint | parameter | distance | point | equal-segments` (no `existing-node` or `multi-parameter` / confirmed-intersection split mode);
     - does not preserve `endOffsetsM` on outer ends (`start` on first child, `end` on last child) — in fact `memberHasNonTransferableData` treats `endOffsetsM` as blocking;
     - does not propagate `PhysicalAssociation` from original member to children (`1:1 → 1:N` physical–analytical link preservation);
     - does not support optional point-load-at-split-node conversion to nodal load when mechanically equivalent;
     - rejects splitting IFC-originated loads without explicit provenance-preserving remapping option.
3. **Existing V0.4.0 Rules (`GEO-002`, `GEO-006`, `GEO-007`, `BND-006`) & Readiness (`readiness.ts`):**
   - `GEO-002` (spatial-hashed coincident nodes), `GEO-006` (collinear overlap), `GEO-007` (3D interior crossing & node-on-member), and `BND-006` (global support count heuristic) are healthy and deterministic.
   - V0.4.1 will **preserve** their Rule IDs and add modular connectivity/kinematics/constraints rules (`CON-001`–`CON-012`) backed by the new derived `StructuralConnectivityGraph` without duplicating existing diagnostics.
   - `ValidationReadiness` (`readiness.ts`) currently has `requiredCapabilitiesAvailable: false`, `analysisReady: false`, `solverReady: false` and pushes `"connectivity-and-stability-pending-v041"`. V0.4.1 will expand this contract cleanly in place (`topologyValid`, `connectivityChecked`, `constraintsChecked`, `supportConnectivityChecked`, `mechanismScreeningCompleted`, `unresolvedMechanismWarnings`, `surfaceModelReady`, `meshReady`, `numericalStabilityVerified: false`, `solverReady: false`).
4. **Fingerprinting & Caching (`fingerprint.ts`, `engine.ts`):**
   - `computeModelFingerprint` hashes sorted canonical collections via FNV-1a 64-bit. V0.4.1 will extend it to include `rigidLinks` and `endOffsetsFrame` AND expose typed invalidation fingerprints (`topologicalFingerprint`, `kinematicFingerprint`, `mechanicalFingerprint`) so purely visual edits (color/selection) never rebuild the connectivity graph.
5. **Dual View & Validation Workspace:**
   - Verified operational in V0.4.0 (`verify-validation.mjs`, `verify-dual-view.mjs`, `verify-aks.mjs`). V0.4.1 will integrate the **Connectivity Workspace** cleanly alongside/inside the existing toolbar and Validation Workspace with non-destructive overlays.

---

## 4. Schema & Persistence Strategy Decision

To maintain strict compatibility with all `V0.2.0`–`V0.4.0` projects while evolving the contract explicitly (not silently):
- Support `schemaVersion: 1` (legacy/current) and additive optional fields `rigidLinks?: readonly StructuralRigidLink[]` on `StructuralModel` and `endOffsetsFrame?: "global" | "local"` on `StructuralMember` (validated strictly in `serialization.ts` with `referencesAreValid()` checking every rigid link's `masterNodeId` and `slaveNodeId`).
- Bump persisted schema capability metadata transparently (`schemaVersion: 1` preserved when no V0.4.1-only fields exist or `schemaVersion: 2` when `rigidLinks` or explicit `endOffsetsFrame` are present, with deterministic loader supporting both `schemaVersion: 1` and `schemaVersion: 2`!).
  - **Backward compatibility:** 100% of `V0.2.0`–`V0.4.0` (`schemaVersion: 1`) files load losslessly with `rigidLinks: []`.
  - **Forward boundary (documented honestly):** Older `V0.4.0` builds reject `schemaVersion: 2` files cleanly with `"project-version"` rather than silently ignoring `rigidLinks` or misinterpreting local `endOffsetsFrame`.

---

## 5. Prerequisites Status

- Zero blocking regressions found on V0.4.0 baseline.
- Ready to proceed to `CON-01`–`CON-13` implementation.
