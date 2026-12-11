# AKS V0.4.1 — Final Technical Handoff to V0.4.2 (Analytical Surface Core)

- **From Milestone:** `V0.4.1 — Connectivity & Stability Engine` (`aks@0.4.1`)
- **To Milestone:** `V0.4.2 — Analytical Surface Core`
- **Canonical Core:** `aks/src/lib/aks/structural/` (`schemaVersion: 1`, SI, global Z-up, right-handed local frames)
- **Gate Invariants:** `numericalStabilityVerified: false` · `solverReady: false` · `surfaceModelReady: "not-applicable" | false`

---

## 1. Consolidated Core State

1. **Connectivity & Stability Engine (`aks/src/lib/aks/structural/connectivity/`):**
   - `buildConnectivityGraph()` (`CON-01`): $O(V + E)$ derived graph with adjacency lists, incidence maps, rigid-link adjacency, support/release lookup maps, and `0d-0d` / `0d-1d` / `1d-1d` / `0d-2d` / `1d-2d` / `2d-2d` relation taxonomy.
   - `computeConnectedComponents()` (`CON-02`): deterministic order-invariant BFS components with bounding boxes, IFC references, support/load presence, and cross-component coincidence detection.
   - `detectMergeCandidates()`, `previewNodeMerge()`, `executeNodeMerge()` (`CON-03`): non-transitive complete-linkage spatial-hash clustering with conflict guards and Command Bus execution.
   - `previewMemberSplit()`, `executeMemberSplit()`, `splitMemberActions()` (`CON-04`): multi-point / existing-node / parametric splitting conserving exact clear-span/centerline forces & moments, outer-end releases & offsets, internal continuity, and `1:1 → 1:N` IFC physical associations.
   - `detectStructuralIntersections()`, `connectConfirmedIntersection()` (`CON-05`): true 3D intersection classification rejecting apparent XY plan crossings.
   - `analyzeSupportConnectivity()` (`CON-06`) & `analyzeReleaseCompatibility()` (`CON-07`, 3D local-to-global axis transform).
   - `evaluateRigidLinkKinematics()`, `evaluateRigidLinks()` (`CON-08`) & `evaluateEndOffsets()` (`CON-09`).
   - `runMechanismScreening()` (`CON-10`, 4 levels including 6-DOF rigid-body support wrench rank).
   - `inspectPotentialLoadPath()` (`CON-11`, topological BFS reachability with non-force-flow disclaimer).
2. **Validation Engine (`aks/src/lib/aks/structural/validation/`):**
   - **59 modular rules** (`49` V0.4.0 + `10` V0.4.1 `CON-001`–`CON-010`).
   - Granular fingerprints (`computeTopologicalFingerprint`, `computeKinematicFingerprint`, `computeMechanicalFingerprint`) avoiding graph rebuilds on visual edits.
   - Expanded `ValidationReadiness` (`topologyValid`, `connectivityChecked`, `constraintsChecked`, `supportConnectivityChecked`, `mechanismScreeningCompleted`, `unresolvedMechanismWarnings`, `surfaceModelReady`, `meshReady: false`, `numericalStabilityVerified: false`, `solverReady: false`).
3. **Persistence & Transactions:**
   - `schemaVersion: 1` with validated optional `rigidLinks`, `endOffsetsFrame`, `parentMemberId`.
   - `transactions.ts` supports full Undo/Redo for `rigidLinks` and `physicalAssociationsAdded`/`Removed`.
4. **Regression Tests to Keep Intact:**
   - All `203` unit tests across `29` files (`tests/connectivity-engine.test.mjs`, `tests/validation-engine.test.mjs`, `tests/loads-engine.test.mjs`, `tests/structural-ifc.test.mjs`, `tests/instance-updates.test.mjs`, `tests/roadmap.test.mjs`, etc.), `5/5` `test:ifc-reference`, `5/5` `test:loads-ifc-reference`, and all Playwright + Axe suites.

---

## 2. Open Issues & Known Limitations Entering V0.4.2

- `model.surfaces` currently holds only minimal placeholder `StructuralSurface` records (`type`, optional `contoursM`, `placement`, `attributes`) and triggers `surfaceModelReady: false` + `MECH-UNSUPPORTED-2D-SURFACES` whenever non-empty.
- `StructuralSupport.target.kind === "surface"` and `StructuralLoad.target.kind === "surface"` already exist in `model.ts` / `serialization.ts` as reserved schemas, but evaluation & connectivity traversal for 2D surfaces are not yet implemented.
- Physical tablet & dedicated GPU benchmarking remain open verification tasks.

---

## 3. Slab and Surface Connectivity Architecture (Mandatory Blueprint for V0.4.2)

V0.4.2 (**Analytical Surface Core**) introduces native 2D analytical entities (slabs, plates, membranes, shear walls, and openings) into the canonical `StructuralProject`. To integrate cleanly with `StructuralConnectivityGraph`, `ValidationEngine`, and downstream `V0.4.3`–`V0.4.5` engines without refactoring V0.4.1:

### 3.1 Canonical 2D Entity Contract
Extend `StructuralSurface` in `model.ts` (with explicit schema version decision & migration from `schemaVersion: 1`):
- **Outer boundary:** ordered closed 3D polygon/curve loop (`outerBoundaryM`), plus interior `openings: readonly StructuralOpening[]` (each closed, strictly interior, non-overlapping, with persistent ID & IFC `IfcOpeningElement` provenance).
- **Thickness & section:** `surfaceSectionId` or explicit `thicknessM` (scalar now; region-variable thickness slot reserved for `V0.7.6` flat slabs/drop panels).
- **Reference plane & midplane offset:** `referencePlane: "midplane" | "top" | "bottom"` + `offsetM: number` along surface normal $\hat{n}$. **Never force slab midplanes to coincide with beam centerlines**; preserve true physical eccentricity between slab midplane and supporting beam analytical axes!
- **Local coordinate system:** right-handed orthonormal frame `(u, v, n)` where `n` is the surface normal and `(u, v)` define span/reinforcement/orthotropy directions.
- **Material & formulation:** `materialId` (isotropic first, orthotropic/ribbed stiffness tensors reserved for `V0.7.5`), `behavior: "plate" | "membrane" | "shell" | "slab-one-way" | "slab-two-way" | "wall"`.

### 3.2 Connecting Slabs to Beams, Columns, Walls, Surfaces, and Supports
Populate the reserved `ConnectivityRelationDimension` channels in `buildConnectivityGraph()`:
1. **Point Connections (`"0d-2d"`):**
   - **Column → Flat Slab / Punching Region:** connect column top/bottom node to an interior point OR finite support region (column capital / drop panel footprint) on the surface — **never assume columns only attach at slab perimeter vertices!**
   - **Point Support → Surface:** nodal/point support acting at a boundary or interior point of a slab.
   - **Eccentricity handling:** link column node to slab midplane via explicit `StructuralRigidLink` or surface offset constraint rather than distorting column verticality.
2. **Line Connections (`"1d-2d"`):**
   - **Beam → Slab Edge / Interior Line:** record explicit line-connection relation `(memberId, surfaceId, edgeIndex | polylineSegment, offsetVectorM, releaseConditions)` without destructively splitting beams prematurely.
   - **Wall → Slab Line Interface:** edge or interior seam along wall top/bottom line.
   - **Continuous Edge Support:** line support along a slab boundary edge (`tx, ty, tz, rx, ry, rz` per unit length in edge-local or global coordinates).
   - **Ribbed Slabs (`V0.7.5` path):** model top plate + eccentric linear ribs with explicit `1d-2d` compatibility links and explicit property accounting to prevent double-counting flange stiffness/self-weight.
3. **Surface Connections (`"2d-2d"`):**
   - **Adjacent Slabs (continuous spans / thickness steps):** shared boundary edge seam with explicit continuity or hinge release (`m_n` moment release along edge).
   - **Slab–Wall / Folded Plate Junctions:** non-coplanar intersecting surfaces along shared seam line.
   - **Contact / Foundation Interfaces (`V0.7.7` path):** elastic Winkler surface supports.

### 3.3 Strict Separation: Analytical Surface Topology vs Future FEM Mesh (`V0.4.4`)
- **Analytical entities (`StructuralSurface`, `StructuralOpening`, `0d-2d`/`1d-2d`/`2d-2d` relations)** live in `StructuralProject` and are persisted, validated (`SRF-001`–`SRF-008`), and tracked in `StructuralConnectivityGraph`.
- **Discretization nodes & finite elements (`V0.4.4`)** MUST remain a **derived artifact** linked by `parentSurfaceId` / `parentMemberId`. Regenerating or refining the FEM mesh must NEVER mutate or destroy analytical surfaces, openings, beam axes, end offsets, rigid links, or IFC physical–analytical associations.
- **Load Path Inspector (`CON-11`) Extension:** once `0d-2d`, `1d-2d`, and `2d-2d` edges populate `StructuralConnectivityGraph`, `inspectPotentialLoadPath` naturally extends to trace `Slab → Beam → Column → Foundation`, `Flat Slab → Column`, and `Slab → Shear Wall` topological paths (while quantitative tributary/FEM distribution remains in `V0.4.3`).
