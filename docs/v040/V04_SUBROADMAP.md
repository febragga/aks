# AKS V0.4 — Sub-roadmap: Structural Validation & Analysis Readiness

This sub-roadmap breaks down milestone **V0.4 — Structural Validation & Analysis Readiness** into six incremental, verifiable engineering versions (`V0.4.0` through `V0.4.5`) designed to prepare AKS for both 3D frame analysis (`V0.5.0`) and native slab/plate analysis (`V0.5.4+`) without architectural rework.

---

## Dependency Chain

```text
V0.3.5 (Dual View System)
   └──► V0.4.0 — Structural Validation Engine       [IMPLEMENTED · solverReady: false]
           └──► V0.4.1 — Connectivity & Stability Engine   [PLANNED]
                   └──► V0.4.2 — Analytical Surface Core   [PLANNED]
                           └──► V0.4.3 — Load Transfer Engine     [PLANNED]
                                   └──► V0.4.4 — Discretization & Mesh Engine  [PLANNED]
                                           └──► V0.4.5 — Solver Interface & Readiness  [PLANNED]
                                                   └──► V0.5.0 — Linear Static Solver: 3D Frame
```

---

## V0.4.0 — Structural Validation Engine *(Implemented)*

- **Scope:** Baseline audit, pure-TS Validation Core, 49 modular rules (`REF-*`, `GEO-*`, `SEC-*`, `MAT-*`, `BND-*`, `LOD-*`, `IFC-*`), centralized SI tolerance policy, deterministic order-invariant IDs/fingerprints, 2D-ready rule/entity contracts, Validation UI (PT-BR/EN/FR) synced with Explorer/Inspector/Dual View, safe transactional fixes via Command Bus, formal readiness gate (`modelValid` vs `solverReady: false`), scale benchmarks (`100`–`50k` entities), and regression suite.
- **Acceptance Criteria:** All 193+ unit tests passing, 5/5 + 5/5 IFC reference checks passing, production + static builds passing, Playwright + Axe `0` violations, `solverReady === false`.

## V0.4.1 — Connectivity & Stability Engine *(Planned)*

- **Dependencies:** `V0.4.0`
- **Deliverables:** Structural connectivity graph, connected components, controlled transactional node merging, member splitting, intersection detection & resolution workflows, support connectivity checks, release compatibility, rigid links, end offsets, preliminary mechanism screening, load path inspector, connectivity viewport overlay, and benchmarks.
- **Acceptance Criteria:** Connectivity graph built in $O((V + E)\log V)$, deterministic mechanism screening without claiming numerical stiffness nonsingularity, transactional Undo/Redo on merge/split operations, zero regression on V0.4.0 validation rules.

## V0.4.2 — Analytical Surface Core *(Planned)*

- **Dependencies:** `V0.4.1`
- **Deliverables:** Native `StructuralSurface` and `StructuralOpening` entities in `StructuralProject`, polygonal outer boundaries and interior holes, surface sections and thickness definitions, constitutive material assignments (isotropic first, orthotropic-ready), surface local coordinate systems, reference planes and offsets, point/line/surface connections (to nodes, beams, columns, walls), manual slab modeling tools, IFC slab (`IfcSlab`, `IfcStructuralSurfaceMember`) adapters, 2D surface validation rules registered in `ValidationEngine`, physical–analytical dual-view surface rendering, native persistence with schema migration, and benchmarks.
- **Slab Preparation:** Supports one-way, two-way, continuous, cantilever, beam-supported, flat, ribbed-ready, mat/foundation, shear-wall, and shell-ready topologies via general polygonal contours + local coordinate frames + edge/internal connections.
- **Acceptance Criteria:** Round-trip `*.aks.json` migration preserving V0.2–V0.4.1 models, IFC slab extraction without false geometry fabrication, full 2D validation coverage in `ValidationEngine`.

## V0.4.3 — Load Transfer Engine *(Planned)*

- **Dependencies:** `V0.4.2`
- **Deliverables:** Surface load schema (uniform, regional polygonal, line loads on surfaces, point loads on surfaces), surface self-weight derivation, tributary area geometric engine, one-way slab load distribution, approximate two-way slab load distribution, equivalent member load generation, FEM load projection contracts, explicit load provenance tracking, exact force & moment conservation verification ($\sum F$, $\sum M$), double-counting prevention, and load transfer visualization.
- **Acceptance Criteria:** Conservation residuals within strict SI tolerance for every transferred load case; explicit distinction between approximate tributary transfer and FEM projection; zero silent double counting with member self-weight or manual beam loads.

## V0.4.4 — Discretization & Mesh Engine *(Planned)*

- **Dependencies:** `V0.4.3`
- **Deliverables:** Canonical mesh schema, 1D member discretization, 2D quadrilateral/triangular/polygonal surface meshing respecting openings and internal point/line constraints, shared nodes across frame–surface interfaces, global and local mesh refinement controls, mesh quality validation (aspect ratio, Jacobian, skewness, warp), DOF mapping, boundary condition mapping, load mapping, automatic mesh invalidation and incremental regeneration on model edits, FEM wireframe/element visualization, and discretization benchmarks.
- **Acceptance Criteria:** Conforming shared nodes at beam–slab and column–slab intersections, deterministic mesh topology for fixed inputs, explicit mesh quality diagnostics integrated into `ValidationEngine`.

## V0.4.5 — Solver Interface & Readiness *(Planned)*

- **Dependencies:** `V0.4.4`
- **Deliverables:** Versioned `AnalysisRequest` and `AnalysisResult` contracts, solver capabilities descriptor, deterministic analysis model compiler, global DOF registry, constraint/MPC compiler, element formulation registry (0D/1D/2D), load vector compiler, solver adapter interface, comparative solver backend evaluation (WASM / Worker / external reference), formal analysis readiness gate (`analysisCompiled`), cryptographic model fingerprinting, Worker execution infrastructure, compiler benchmarks, and final technical handoff to `V0.5.0`.
- **Acceptance Criteria:** Complete compiled analysis payload verified on synthetic frames and slabs with deterministic DOF numbering and zero UI-thread blocking; `V0.5.0` can plug in a 3D frame linear static solver without altering `StructuralProject` or `ValidationEngine`.
