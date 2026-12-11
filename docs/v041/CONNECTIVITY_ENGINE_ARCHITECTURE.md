# AKS V0.4.1 — Connectivity & Stability Engine Architecture

- **Milestone:** `V0.4.1 — Connectivity & Stability Engine`
- **Core Location:** `aks/src/lib/aks/structural/connectivity/`
- **Canonical Domain:** `StructuralProject` (`schemaVersion: 1`, SI, global Z-up, right-handed local frames)
- **Solver & Stability Gate:** `numericalStabilityVerified: false` · `solverReady: false`

---

## 1. Architectural Distinction of Structural Concepts

The V0.4.1 architecture explicitly separates seven non-equivalent engineering concepts:
1. **Geometric connectivity:** spatial proximity or intersection in 3D space (meters, SI).
2. **Topological connectivity:** shared node identity or explicit relation (`member-incidence`, `rigid-link`, `explicit-connection`) in the derived graph.
3. **Kinematic connectivity:** transmitted degrees of freedom accounting for member releases (`tx..rz`), rigid links, and reference frames.
4. **Mechanical continuity:** preservation of cross-section, material, orientation, load transfer, and lack of artificial internal hinges.
5. **DOF constraints:** nodal supports (`fixed`, `free`, `spring`, oriented frames) and master–slave rigid constraints.
6. **Potential load paths:** topological graph reachability (`BFS`) from loads/entities to external supports — strictly NOT physical force distribution.
7. **Numerical structural stability:** stiffness matrix positive-definiteness and nonsingularity — strictly deferred to `V0.5.0+` solver (`numericalStabilityVerified: false`).

---

## 2. Derived Graph & Module Layout (`CON-01` – `CON-11`)

```text
aks/src/lib/aks/structural/connectivity/
├── types.ts                Canonical graph, component, intersection, preview, screening & load-path contracts
├── graph.ts                CON-01: O(V + E) derived StructuralConnectivityGraph + kinematic cache
├── components.ts           CON-02: Deterministic BFS connected components & cross-component coincidence
├── intersections.ts        CON-05: Spatial-hashed 3D intersection classifier (vs apparent XY crossings)
├── operations.ts           CON-03/04/05.2: Non-transitive node merge, load-conserving split & atomic connect
├── support-release.ts      CON-06/07: Component support reachability & 3D local-to-global release checks
├── rigid-links.ts          CON-08: Exact 3D small-displacement kinematics & cycle/conflict validation
├── end-offsets.ts          CON-09: Global/local offset evaluation & duplicate eccentricity detection
├── mechanism-screening.ts  CON-10: 4-level screening (incl. exact 6-DOF support wrench rank)
├── load-path.ts            CON-11: Potential Load Path — Topological Inspection
├── engine.ts               ConnectivityEngine orchestrator with kinematic-fingerprint LRU cache
└── index.ts                Public barrel exports
```

---

## 3. Granular Invalidation & Caching (`fingerprint.ts`)

`StructuralProject` remains the single canonical source of truth; `StructuralConnectivityGraph` and `ConnectivityReport` are **never persisted** into `*.aks.json`. Three distinct order-invariant FNV-1a 64-bit fingerprints separate invalidation scopes:
- **`computeTopologicalFingerprint(model)`:** hashes nodes (positions), members (endpoints, type, offsets), surfaces, connections, and rigid links.
- **`computeKinematicFingerprint(model)`:** extends topological hash with supports, releases, rigid link DOFs/frames, and member local frames (`referenceZ`, `rollRad`).
- **`computeMechanicalFingerprint(model)`:** extends kinematic hash with sections, material constitutive/elastic/density/thermal constants, loads, cases, and combinations.

**Result:** Visual-only changes (material `appearance.colorHex`, group color/visibility, viewport selection, camera presets) keep `kinematicFingerprint` identical and hit the `ConnectivityEngine` cache in sub-millisecond time (`visualEditCacheHit: true`), avoiding graph rebuilds completely.

---

## 4. Integration with Validation Engine (`CON-001` – `CON-010`)

- Ten new modular rules (`validation/rules/connectivity.ts`) register into the existing `ValidationRuleRegistry` across four new categories (`connectivity`, `kinematics`, `constraints`, `mechanism-screening`), expanding the catalog from **49 → 59 rules** without duplicating `GEO-002`, `GEO-006`, `GEO-007`, or `BND-006`.
- `ValidationContext.getConnectivity()` lazily computes/reuses the cached `ConnectivityReport` so geometry-only runs incur zero connectivity cost.
- `ValidationReadiness` (`readiness.ts`) now exposes `topologyValid`, `connectivityChecked`, `constraintsChecked`, `supportConnectivityChecked`, `mechanismScreeningCompleted`, `unresolvedMechanismWarnings`, `surfaceModelReady` (`"not-applicable"` when no surfaces exist, `false` otherwise), `meshReady: false`, `numericalStabilityVerified: false`, and `solverReady: false`.

---

## 5. 0D–1D–2D Extensibility (V0.4.2 Preparation)

Every `ConnectivityRelation` carries an explicit `ConnectivityRelationDimension`:
- Implemented in V0.4.1: `"0d-0d"` (supports, rigid links), `"0d-1d"` (member incidences, releases, explicit connections), `"1d-1d"` (intersections).
- Reserved for V0.4.2+: `"0d-2d"` (column–slab point connections, point surface supports), `"1d-2d"` (beam/wall–slab edge & interior line connections), `"2d-2d"` (surface-to-surface seams & contact interfaces).
