# AKS V0.4.0 — Structural Validation Engine Architecture

- **Milestone:** `V0.4.0 — Structural Validation Engine`
- **Status:** Implemented (`solverReady: false`)
- **Location:** `aks/src/lib/aks/structural/validation/`
- **Canonical Domain:** `StructuralProject` (`schemaVersion: 1`, SI, global Z-up, right-handed local frames)

---

## 1. Architectural Principles

1. **Zero UI / Scene Coupling:** Every module under `aks/src/lib/aks/structural/validation/` is pure TypeScript. There are zero imports of `three`, `@react-three/fiber`, `react`, or DOM APIs. All checks operate deterministically on immutable snapshots of `StructuralProject`.
2. **Canonical Single Source of Truth:** The Validation Engine never duplicates or forks `StructuralProject`. Section evaluations delegate to `evaluateSection()` (`sections/engine.ts`), material physics delegates to `materials/engine.ts`, frame geometry delegates to `computeMemberFrame()` (`geometry.ts`), and native transactions delegate to `executeStructuralCommands()` (`commands.ts`).
3. **Deterministic Order-Invariant Identity:**
   - Model revision fingerprints (`computeModelFingerprint`) sort every entity collection canonically by ID and hash normalized SI values via FNV-1a 64-bit, guaranteeing identical fingerprints under entity array permutation and save/reopen cycles.
   - Diagnostic IDs (`computeIssueId(ruleId, entityIds, propertyKeys, discriminator)`) never incorporate timestamps, random UUIDs, or array indices.
4. **Explicit Five-State Rule Semantics:** Every rule emits one of `"passed"`, `"failed"`, `"not-applicable"`, `"not-executed"`, or `"inconclusive"`. Unexecuted or skipped rules are **never** counted as passed.
5. **Non-Destructive Diagnostics & Controlled Fixes:** Visualizing diagnostics in the viewport uses transient highlight state without permanently altering physical or analytical visual materials. Any corrective mutation must pass through `applyValidationFix()` with explicit user authorization, revision match verification, and Command Bus undo/redo support.
6. **Strict Readiness Separation:** `modelValid` (zero mandatory blocking errors and zero inconclusive/unexecuted mandatory rules) is strictly decoupled from `solverReady` (typed as literal `false` in V0.4.0).

---

## 2. Module Layout & Dependency Graph

```text
aks/src/lib/aks/structural/validation/
├── tolerances.ts              Centralized SI tolerances & physical bounds
├── types.ts                   Domain contracts (Rule, Issue, Report, Fix, Readiness, 0D/1D/2D taxonomy)
├── fingerprint.ts             Deterministic canonical FNV-1a model & issue IDs
├── context.ts                 Spatial hashing, O(1) lookup maps, cached section/frame evaluators
├── registry.ts                Modular ValidationRuleRegistry + dependency-ordered topological sort
├── rules/
│   ├── integrity.ts           REF-001 .. REF-008 (referential integrity & ID uniqueness)
│   ├── geometry.ts            GEO-001 .. GEO-010 (spatial-indexed geometry & local frames)
│   ├── section.ts             SEC-001 .. SEC-006 (parametric, DXF, inertia tensor)
│   ├── material.ts            MAT-001 .. MAT-006 (constitutive, isotropic G-E-ν, provenance)
│   ├── boundary.ts            BND-001 .. BND-006 (supports, 6-DOF integrity, releases, screening)
│   ├── loads.ts               LOD-001 .. LOD-008 (mechanical/thermal loads, self-weight, combinations)
│   └── ifc-consistency.ts     IFC-001 .. IFC-005 (GlobalId preservation, physical-analytical links)
├── fixes.ts                   Preview & revision-guarded Command Bus transactional fix executor
├── readiness.ts               Formal multi-axis AnalysisReadinessGate (solverReady: false)
├── engine.ts                  ValidationEngine (revision LRU cache, incremental/scoped execution, filtering)
└── index.ts                   Public barrel exports
```

---

## 3. Validation Flow

1. **Snapshot & Fingerprint:** `ValidationEngine.validate(project, options)` selects the target `StructuralModel` and computes its deterministic `modelFingerprint`.
2. **Revision Cache Lookup:** Full-scope validations with the same `(modelId, modelFingerprint, profile, tolerances)` return the cached `ValidationReport` in sub-millisecond time (`cacheHit: true`).
3. **Context Construction (`buildValidationContext`):**
   - Indexes all collections (`nodesById`, `membersById`, `sectionsById`, `materialsById`, `supportsById`, `releasesById`, `loadCasesById`, `loadsById`, `combinationsById`).
   - Builds uniform 3D spatial hash grids for nodes (`nodeSpatialGrid`) and member AABBs (`memberAabbGrid`) to avoid quadratic pairwise scans on large models (`10k–50k` entities).
   - Provides memoized evaluators for `evaluateSection` and `computeMemberFrame`.
4. **Topological Rule Execution:**
   - Rules are topologically sorted by `dependencies` (e.g., `REF-*` before `GEO-*`, `SEC-*`, `MAT-*`, `BND-*`, `LOD-*`).
   - Rules outside the requested `scope` (categories / rule IDs / entity IDs) are explicitly recorded as `status: "not-executed"`.
   - Rules whose `isApplicable(ctx)` returns `false` are recorded as `status: "not-applicable"`.
   - Failed dependency prerequisites yield `status: "inconclusive"` when evaluation cannot complete reliably.
5. **Canonical Sorting & Incremental Merge:** Issues are deterministically sorted by `(severityRank, category, ruleId, entityIds.join(","), id)`. When `previousReport` and `scope.entityIds` are supplied, unaffected issues from the prior report are merged cleanly.
6. **Readiness Gate Evaluation (`evaluateReadiness`):** Evaluates 8 distinct axes (`referentialIntegrity`, `geometryValidity`, `sectionConsistency`, `materialConsistency`, `boundaryValidity`, `loadValidity`, `validationUpToDate`, `requiredFeaturesAvailable`) and computes `modelValid` while keeping `solverReady: false` and `connectivityReady / surfaceReady / meshReady / solverCompiled` explicitly `false`.

---

## 4. Centralized SI Tolerance Policy (`tolerances.ts`)

All internal computations operate exclusively in SI (`m`, `rad`, `N`, `Pa`, `kg/m³`, `K`). Display unit switches (`m` ↔ `mm`, `kN` ↔ `N`, `°C` ↔ `K`) never alter validation outcomes.

| Parameter | Default Value | Rationale & Limits |
|---|---:|---|
| `coincidentNodeAbsM` | `1e-3 m` (1 mm) | Flags unintentionally close nodes without auto-merging (deliberate discontinuities/links may exist). |
| `zeroLengthMemberM` | `1e-6 m` (1 µm) | Separates degenerate zero-length bars from small valid connectors. |
| `shortMemberAbsM` | `0.05 m` (50 mm) | Advisory threshold for short framing segments; also checked relatively via `shortMemberRelToBoundingBox = 1e-4`. |
| `intersectionDistM` | `2e-3 m` (2 mm) | Broad-phase & segment-to-segment proximity tolerance for `GEO-007` unconnected intersection detection. |
| `overlapCollinearDistM` | `2e-3 m` (2 mm) | Collinearity distance tolerance for `GEO-006` overlapping members. |
| `angleToleranceRad` | `1e-3 rad` (~0.057°) | Orthogonality, handedness, and direction consistency checks (`GEO-008`, `GEO-006`). |
| `numericEpsilon` | `1e-12` | Guard against floating-point noise in norms, determinants, and unit vectors. |
| `isotropicShearRelTol` | `0.02` (2%) | Allows standard catalog/code rounding of $G$ vs $E / [2(1+\nu)]$ while catching physical inconsistencies. |
| `physicalAnalyticalOffsetWarnM` | `0.25 m` | Advisory threshold for undeclared physical–analytical centroid discrepancy (`GEO-009`). |
| `maxCoordinateAbsM` | `1e7 m` | Numeric domain guard for `GEO-001` (prevents extreme georeferenced precision collapse). |
| `minCoordinateScaleSpanM` / `maxCoordinateScaleSpanM` | `1e-2 m` / `1e4 m` | Heuristic unit-scale mismatch hints (`GEO-010`, e.g., mm imported as m) — advisory only, never auto-scaled. |

---

## 5. Extensibility Model for 2D Entities (V0.4.2 Preparation)

To prevent any structural lock-in to 0D/1D frame models, the validation contracts already define:
- `StructuralEntityKind`: includes `"surface"` and `"opening"` alongside `"node"`, `"member"`, `"section"`, `"material"`, `"support"`, `"release"`, `"load-case"`, `"load"`, `"load-combination"`, `"association"`, `"model"`.
- `EntityDimension`: `"0d" | "1d" | "2d" | "global"` declared on every `ValidationRule`.
- `FutureLoadTargetKind`: `"node" | "member" | "surface" | "region" | "mesh-element"`.
- `ValidationRuleRegistry.register(rule)`: accepts modular 2D surface/slab/opening rules (verified by regression test `18.7`) without changing the engine loop, UI filters, readiness gate, or persistence format.

---

## 6. Transactional Integration (`fixes.ts`)

Every `ValidationFixDescriptor` classifies fixes into three explicit safety tiers:
- `"safe-deterministic"`: reversible, mechanically unambiguous operations (e.g., removing an exact identical duplicate member `GEO-005`, removing an orphan support referencing a deleted node `BND-001`/`REF-004`, normalizing an invalid support direction vector, or removing a duplicate identical support `BND-004`).
- `"requires-engineering-decision"`: flagged explicitly without automated mutation (e.g., coincident nodes `GEO-002`, overlapping members `GEO-006`, unconnected intersections `GEO-007`, self-weight duplication `LOD-008`).
- `"none"`: diagnostic-only (e.g., missing engineering input or physical–analytical discrepancy).

Before executing any command through `executeStructuralCommands()`, `applyValidationFix()` validates that `computeModelFingerprint(project, model) === fix.modelFingerprint`. If the model changed since the diagnostic was produced, execution fails cleanly with `{ ok: false, error: "stale-revision" }`. All accepted fixes generate a standard `TransactionRecord` pushed onto `StructuralHistoryState`, supporting full Undo/Redo and triggering automatic revalidation.
