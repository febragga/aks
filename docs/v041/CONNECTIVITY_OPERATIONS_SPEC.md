# AKS V0.4.1 — Connectivity Operations Specification (`CON-03`, `CON-04`, `CON-05`)

All topology-mutating connectivity operations operate exclusively through the canonical **Command Bus** (`aks/src/lib/aks/structural/commands.ts`), require explicit user preview & confirmation, guard against stale model revisions (`modelFingerprint`), execute atomically, invalidate caches, trigger Validation Engine revalidation, and support full **Undo/Redo** via reversible `StructuralChangeSet` records (`transactions.ts`).

---

## 1. Controlled Node Merging (`CON-03`)

### 1.1 Non-Transitive Candidate Clustering (`detectMergeCandidates`)
- Uses 3D spatial hashing keyed by `coincidentNodeM` (default `1e-4 m`, configurable).
- **Complete-linkage (diameter-bounded) clique policy:** Nodes `{n_1, ..., n_k}` form a candidate group **only if** every pairwise distance satisfies $d(n_i, n_j) \le \text{tol}$.
- **Transitive chaining prevention:** If $d(A, B) \le \text{tol}$ and $d(B, C) \le \text{tol}$ while $d(A, C) > \text{tol}$, $C$ is explicitly excluded from `{A, B}` and recorded via `transitiveSplitCount`.
- Never executes automatically during import, validation, or rendering.

### 1.2 Preconditions & Conflict Policy (`previewNodeMerge`, `merge-nodes`)
Before mutation, `previewNodeMerge` checks:
1. **Degenerate members:** blocked (`error: "merge-creates-degenerate-member"`) if both endpoints of any member lie inside the merge set.
2. **Duplicate members:** warned in preview (`duplicate-member`); optional controlled removal only when member has no dependent loads/releases/IFC evidence.
3. **Supports:** conflicting supports across merged nodes are **always blocked** (`conflicting-boundary-condition`). Identical 6-DOF + frame supports may only be deduplicated when explicitly opted in (`deduplicateIdenticalSupports: true`).
4. **Nodal loads:** loads are **never discarded**. By default, loads on multiple merged nodes block until the user confirms `retargetCompatibleNodalLoads` or `aggregateCompatibleNodalLoads` (which sums `forceN`/`momentNm` strictly for non-IFC point loads sharing identical `caseId` and `frame`).
5. **Rigid links:** remapped to survivor node; blocked if a rigid link's master and slave nodes both belong to the merge set (preserving intentional discontinuities/eccentricities).
6. **IFC protection:** preserves surviving node provenance and records `EntityModification` snapshots; blocks deletion of nodes pinned by `importDiagnostics`.

---

## 2. Analytical Member Splitting (`CON-04`)

### 2.1 Supported Modes (`previewMemberSplit`, `split-member`)
- `midpoint` ($t = 0.5$)
- `parameter` (single $t \in (0, 1)$)
- `parameters` (multi-point sorted $t_1 < \dots < t_m \in (0, 1)$)
- `distance` (absolute SI distance along member)
- `point` (3D projection onto segment)
- `existing-node` (reuses an existing node without creating a duplicate)
- `equal-segments` ($2 \dots 200$ segments)

### 2.2 Mechanical, Semantic & Load Conservation Contract (`loads/split.ts`)
1. **Properties & Continuity:** Every child segment inherits `type`, `sectionId`, `sectionRotationRad`, `sectionReflected`, `materialId`, `referenceZ`, `rollRad`, and `parentMemberId`. **Zero artificial internal hinges** are created.
2. **External Releases & End Offsets:**
   - Start releases and `endOffsetsM.start` stay exclusively on the **first** child segment.
   - End releases and `endOffsetsM.end` stay exclusively on the **last** child segment.
   - `endOffsetsFrame` (`"global" | "local"`) is preserved.
3. **Exact Clear-Span / Centerline Load Conservation:**
   - `splitMemberActions` resolves the parent member's effective span (`resolveActionSpan`) and each child segment's effective span.
   - **Distributed uniform & trapezoidal line loads:** clipped to each child's effective span `[begin, finish]`, linearly interpolating `forceNPerM`/`endForceNPerM` and `momentNmPerM`/`endMomentNmPerM` so global resultant force $\sum \vec{F}$ and global resultant moment $\sum \vec{M}_O$ around a common origin are conserved to floating-point precision (`< 1e-6 N` / `< 1e-5 N·m`), even with bilateral end offsets!
   - **Concentrated member loads:** remapped to the owning child segment's effective span, or optionally converted to an equivalent nodal load (`convertCoincidentPointLoadsToNodal: true`) when coinciding within tolerance with a newly created split node in a non-local frame.
   - **Thermal loads:** propagated cleanly to all child segments.
   - **Self-weight:** member-scoped self-weight replaces the parent ID with the child IDs (zero double-counting).
4. **Physical–Analytical IFC Provenance (`1:1 → 1:N`):** All `PhysicalAssociation` records referencing the split member are expanded cleanly to reference every child segment without modifying or deleting the physical IFC element. `transactions.ts` tracks `physicalAssociationsAdded` / `physicalAssociationsRemoved` so Undo restores the exact original `1:1` link.

---

## 3. 3D Intersection Classification & Atomic Connect (`CON-05`)

- Operates strictly in 3D space using adaptive spatial hashing (`detectStructuralIntersections`).
- Classifies pairs as `connected`, `coincident-disconnected`, `potential-connection`, `intentional-separation` (including `apparent-xy-crossing` at different Z elevations!), `geometric-overlap` (`collinear-overlap` / `full-overlap`), `ambiguous` (`near-disconnected`), or `no-intersection`.
- **`connect-intersection`** executes as a single atomic transaction (`runStructuralTransaction`): creates or reuses the 3D junction node and splits intersecting member(s) via `existing-node` mode, remapping all loads, offsets, releases, and IFC associations reversibly in one Undo step. Apparent XY crossings at distinct elevations have `canConnectAtomically: false` and can never be auto-connected.
