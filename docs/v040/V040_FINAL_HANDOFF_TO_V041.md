# AKS V0.4.0 — Final Technical Handoff to V0.4.1 (Connectivity & Stability Engine)

- **From Milestone:** `V0.4.0 — Structural Validation Engine`
- **To Milestone:** `V0.4.1 — Connectivity & Stability Engine`
- **Canonical Core:** `aks/src/lib/aks/structural/` (`schemaVersion: 1`, SI, global Z-up, right-handed frames)
- **Solver Gate Status:** `solverReady: false` (must remain `false` through `V0.4.5`)

---

## 1. Consolidated Core State

The canonical `StructuralProject` model now has a pure, deterministic, UI-independent validation layer in `aks/src/lib/aks/structural/validation/`:
- **49 modular rules** registered in `createDefaultValidationRegistry()` with topological dependency resolution.
- **Deterministic identity:** `computeModelFingerprint(project, model)` and `computeIssueId(...)` are order-invariant and timestamp-free.
- **Spatial indexing:** `buildValidationContext()` provides O(1) lookup maps plus 3D spatial hash grids for nodes (`nodeSpatialGrid`) and member AABBs (`memberAabbGrid`).
- **Controlled fixes:** `applyValidationFix()` executes revision-checked commands through `executeStructuralCommands()`, producing standard reversible `TransactionRecord` entries for Undo/Redo.
- **Readiness gate:** `evaluateReadiness()` tracks 8 explicit axes (`referentialIntegrity`, `geometryValidity`, `sectionConsistency`, `materialConsistency`, `boundaryValidity`, `loadValidity`, `validationUpToDate`, `requiredFeaturesAvailable`) plus explicit milestone gates (`connectivityReady: false`, `surfaceReady: false`, `meshReady: false`, `solverCompiled: false`, `solverReady: false`).

---

## 2. Public Interfaces Available for V0.4.1

Import from `aks/src/lib/aks/structural/validation/index.ts`:
- `ValidationEngine`, `validateStructuralProject`, `createDefaultValidationRegistry`
- `ValidationRuleRegistry`, `ValidationRule`, `ValidationRuleResult`, `ValidationRuleStatus`
- `ValidationContext`, `buildValidationContext`, `SpatialHashGrid`
- `ValidationIssue`, `ValidationReport`, `ValidationFilter`, `filterValidationIssues`
- `ValidationFixDescriptor`, `applyValidationFix`, `buildFixPreview`
- `ValidationTolerances`, `DEFAULT_VALIDATION_TOLERANCES`
- `AnalysisReadinessGate`, `evaluateReadiness`
- `computeModelFingerprint`, `computeIssueId`

---

## 3. Connectivity & Screening Diagnostics Already Existing in V0.4.0

V0.4.1 should build directly upon — rather than duplicate — these existing V0.4.0 rules:
- `GEO-002` — Coincident / near-coincident nodes (`coincidentNodeAbsM = 1e-3 m`, spatial-hashed, advisory `warning`, `fix.safety = "requires-engineering-decision"`).
- `GEO-005` — Duplicate members (same or reversed topology, distinguishes identical vs property-variant).
- `GEO-006` — Collinear overlapping members (`overlapCollinearDistM = 2e-3 m`, broad-phase AABB).
- `GEO-007` — Unconnected interior member-to-member intersections (`intersectionDistM = 2e-3 m`, broad-phase AABB + exact 3D segment distance).
- `BND-005` — Member end release compatibility & both-ends-free rotational/axial warning.
- `BND-006` — Global support count / rigid-body restraint preliminary check (`< 6` restrained DOFs in 3D).
- Existing topological query helper: `structuralQuery(model).getConnectedComponents()` in `aks/src/lib/aks/structural/query.ts`.

---

## 4. Explicitly Unimplemented Features Reserved for V0.4.1+

- Formal structural connectivity graph with node–member–support–release–rigid-link incidence matrices.
- Controlled transactional **Merge Coincident Nodes** and **Split Intersecting Members** corrective fixes (preserving loads, supports, releases, and physical associations).
- Rigid links (`RigidLink` / master–slave constraints) and member end offsets (`endOffsets`).
- Support connectivity per connected component (detecting unsupported disconnected sub-structures).
- Release compatibility at multi-member joints (e.g., all members meeting at a node pinned in rotation → nodal rotational mechanism).
- Preliminary kinematic mechanism screening (Maxwell/Grübler heuristics & nodal DOF mobility checks — still without claiming global numerical stiffness nonsingularity).
- Load path inspector & connectivity viewport overlay.

---

## 5. Geometric Tolerances & Transactional Contracts to Preserve

- Keep all new connectivity tolerances inside `DEFAULT_VALIDATION_TOLERANCES` (`tolerances.ts`), in SI (`m`, `rad`).
- Any V0.4.1 corrective command (merge nodes, split members, insert rigid link) MUST:
  1. Register a typed command in `aks/src/lib/aks/structural/commands.ts` producing a reversible `StructuralChangeSet`.
  2. Emit a `ValidationFixDescriptor` with accurate `modelFingerprint`, `previewSummary`, and `safety` classification.
  3. Never run silently without user preview & confirmation.
  4. Never drop loads, supports, releases, or IFC provenance silently during node merge or member split (re-map or report explicit conflict).

---

## 6. Prerequisites & Implementation Recommendations for V0.4.1

1. **Add a dedicated `connectivity` rule category** (`CON-001`..`CON-008`) to `ValidationRuleRegistry` depending on `REF-002`, `GEO-001`, `GEO-003`, `BND-001`, `BND-005`.
2. **Flip `connectivityReady`** in `readiness.ts` only when V0.4.1 connectivity and mechanism-screening rules execute and pass (keeping `solverReady: false`).
3. **Reuse `memberAabbGrid` and `nodeSpatialGrid`** from `validation/context.ts` so broad-phase intersection and proximity queries stay sub-quadratic on `10k–50k` entity models.
4. **Preserve all 193+ regression tests:** In particular `tests/validation-engine.test.mjs` (`18.1`–`18.9`), `tests/structural-ifc.test.mjs`, `tests/loads-supports.test.mjs`, `tests/instance-updates.test.mjs` (`FIX-M05`), `tests/roadmap.test.mjs`, `test:ifc-reference` (`5/5`), and `test:loads-ifc-reference` (`5/5`).

---

## 7. Architectural preparation for V0.4.2 — Analytical Surface Core

A core mandate of V0.4.0 was ensuring AKS never locks into a 0D/1D-only frame architecture. The Validation Engine and domain boundaries are intentionally prepared for native 2D analytical surfaces (slabs, plates, membranes, shear walls, mat foundations, and curved shells) in **V0.4.2**:

### 7.1 Entity & Dimensional Taxonomy Ready Today
- `StructuralEntityKind` (`validation/types.ts`) already includes `"surface"` and `"opening"` as first-class entity kinds alongside `"node"`, `"member"`, `"section"`, `"material"`, `"support"`, `"release"`, `"load-case"`, `"load"`, `"load-combination"`, and `"association"`.
- Every `ValidationRule` explicitly declares `applicableDimensions: readonly EntityDimension[]` (`"0d" | "1d" | "2d" | "global"`).
- `FutureLoadTargetKind` (`validation/types.ts`) already models `"node" | "member" | "surface" | "region" | "mesh-element"`, preparing `V0.4.3` surface loads without rewriting load diagnostic contracts.
- `StructuralModel.surfaces` already exists on the canonical `StructuralModel` interface (`model.ts`).

### 7.2 No Frame-Only Assumptions in Validation Core
- The engine does **not** assume every structural entity has exactly 2 nodes, a cross-section profile, 6 DOFs per node, or endpoint-only connections.
- `ValidationRuleRegistry` supports pluggable 2D rules (`applicableEntities: ["surface", "opening"]`, `applicableDimensions: ["2d"]`) — directly verified by regression test `18.7` (`SRF-TEST-2D`).
- `computeModelFingerprint()` hashes `model.surfaces` deterministically alongside nodes and members, so surface additions or thickness/contour edits automatically invalidate cached validation reports and trigger stale-revision guards in `ValidationWorkspacePanel`.

### 7.3 Recommended V0.4.2 Surface Entity & Rule Blueprint
When implementing **V0.4.2 — Analytical Surface Core**:
1. **Schema (`model.ts` + `serialization.ts`):** Expand `StructuralSurface` with polygonal outer contour (ordered 3D coplanar/curved vertices or edge curves), interior `openings[]`, `thicknessM` (scalar or regional), `referencePlane` (`midplane` | `top` | `bottom` + `offsetM`), right-handed local coordinate system `(xLocal, yLocal, zNormal)`, `materialId` (isotropic first, orthotropic-ready), and `behavior` (`plate` | `membrane` | `shell` | `slab-one-way` | `slab-two-way` | `wall`). Preserve backward-compatible loading of `schemaVersion: 1` models (`surfaces: []`).
2. **Surface Connections:** Represent point connections (columns/supports piercing a slab), line connections (beams/walls along slab edges or interior lines), and surface-to-surface seams explicitly rather than forcing artificial member splitting prematurely.
3. **2D Validation Rules (`validation/rules/surface.ts`):** Register `SRF-001`..`SRF-008` in `ValidationRuleRegistry`:
   - `SRF-001`: Outer boundary closed, simple (non-self-intersecting), minimum 3 non-collinear vertices, positive area.
   - `SRF-002`: Planarity check within SI tolerance for planar plates/slabs (advisory vs curved shells).
   - `SRF-003`: Positive finite thickness & valid reference plane/offset.
   - `SRF-004`: Interior openings strictly inside outer boundary, closed, non-overlapping, leaving positive net area.
   - `SRF-005`: Right-handed orthonormal surface local coordinate system aligned with surface normal.
   - `SRF-006`: Material assignment & constitutive compatibility (isotropic vs future orthotropic/ribbed slabs).
   - `SRF-007`: Support / edge / point connection compatibility with framing nodes & members.
   - `SRF-008`: Physical–analytical IFC slab consistency (`IfcSlab`, `IfcWall`, `IfcStructuralSurfaceMember`).
4. **Supported Slab Typologies Path:** Because contours, openings, thicknesses, reference planes, and connections are decoupled from meshing (`V0.4.4`) and load transfer (`V0.4.3`), the same V0.4.2 core cleanly accommodates one-way slabs, two-way slabs, continuous/cantilever slabs, beam-supported slabs, flat/drop-panel slabs (`V0.7.6`), ribbed/orthotropic slabs (`V0.7.5`), mat foundations (`V0.7.7`), shear walls (`V0.7.0`), and curved shells (`V0.7.8`).
