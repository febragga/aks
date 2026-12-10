# AKS V0.4.0 — Structural Validation Engine: Preliminary Architecture

- **Target milestone:** `V0.4.0 — Structural Validation Engine`
- **Upstream baseline:** `V0.3.5 — Dual View System` (`schemaVersion: 1`, `solverReady: false`)
- **Downstream consumer:** `V0.5.0 — Structural Solver`
- **Core rule:** V0.4.0 is a **pure, read-only pre-analysis audit engine** over `StructuralProject`. It must **never** silently mutate geometry, fabricate supports/materials, or become a conflicting second stiffness solver duplicating V0.5.0.

---

## 1. Separation of Three Distinct Validation Domains

A common failure in structural preprocessors is collapsing topological checks, kinematic mechanism analysis, and solver stiffness assembly into a single pass/fail flag. V0.4.0 strictly isolates three ordered tiers:

```text
                StructuralProject (Canonical SI Z-up)
                                  │
      ┌───────────────────────────┼───────────────────────────┐
      ▼                           ▼                           ▼
Tier 1: Data & Property     Tier 2: Topology & Geometry  Tier 3: Kinematic
Completeness Audit          Graph Audit                  Equilibrium Audit
(Sections, Materials,       (Duplicates, Degenerates,    (6-DOF Equilibrium
 Loads, Supports, IFC)       Components, Non-Nodal X,     Matrix A / Nullspace
                             Offsets, Orphan Refs)        SVD / Rigid Modes)
      │                           │                           │
      └───────────────────────────┴───────────────────────────┘
                                  ▼
                   ValidationReport + SolverReadinessMatrix
           (Per-Analysis-Model Eligibility: Linear Frame 3D, Truss 3D)
                                  │
                                  ▼
       V0.3.5 Reserved Layer 20 (`reservedLayers.validation`) + Validation Inspector
```

1. **Tier 1 — Data & Property Integrity:** Verifies referential integrity, valid sections ($A, I_y, I_z, J$), valid linear-isotropic materials ($E, G, \nu$, density $\rho$ if self-weight active, $\alpha$ if thermal active), finite positive spring stiffnesses, load domain validity, and unconfirmed IFC partial records (`unknown` DOFs, unconfirmed constitutive models).
2. **Tier 2 — Topological & Geometric Graph Audit:** Detects coincident nodes, duplicate/overlapping members, zero-length/degenerate members, disconnected connected components, non-nodal 3D member crossings, orphan references, and blocked/incompatible `endOffsetsM`.
3. **Tier 3 — Kinematic & Static Determinacy / Mechanism Audit:** Evaluates global rigid-body modes, local member/release mechanisms (e.g., pinned-pinned collinear hinge chains, free axial/torsional spin at released nodes), inactive DOFs, and rank deficiency via dimensionally-scaled equilibrium/compatibility matrix SVD — **without** claiming that a kinematically admissible mesh is numerically well-conditioned or code-compliant.

---

## 2. Clean Boundary Between V0.4.0 and V0.5.0

- **Why V0.4.0 must not duplicate V0.5.0's solver stiffness matrix:** Building a separate full element stiffness assembler in TypeScript for V0.4.0 while V0.5.0 targets an external/WASM solver (e.g., PyNite or Rust/WASM) risks divergent element formulations (Euler-Bernoulli vs Timoshenko, warping, offset rigid arms, partial springs).
- **Safe V0.4.0 strategy:**
  1. Perform **exact pure-geometry kinematic compatibility / equilibrium rank analysis** on small-to-medium models using dimensionless equilibrium equations (translations scaled by characteristic length $L_c$ so force and moment rows share uniform scale!).
  2. Flag **structural-mechanics prerequisites** (missing $J$ on custom DXF sections when torsion is active, missing $G$, non-isotropic material assigned to linear-isotropic frame) explicitly as `not-supported-by-target-solver`.
  3. Reserve numerical ill-conditioning checks ($\kappa(K)$ / pivot ratio during Cholesky/LU factorization) explicitly for **V0.5.0** when the actual solver matrix is factored!

---

## 3. Reusing V0.3.5 Dual View Infrastructure

- Consumes `reservedLayers.validation` (`layer = 20` in `aks/src/features/viewer/state/dual-view.ts:15`) to render mechanism mode vectors, disconnected component tints, non-nodal crossing markers, and incomplete-property badges inside the existing single-context scissor renderer.
- Reuses `structuralSelectionBridge` (`selection-bridge.ts`) so clicking any validation issue highlights and frames both analytical entities and linked IFC physical elements across `Overlay` and `Split View`.
