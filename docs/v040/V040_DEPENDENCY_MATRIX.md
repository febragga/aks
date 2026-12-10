# AKS V0.4.0 — Dependency Matrix

Maps all upstream infrastructure consumed by **V0.4.0 — Structural Validation Engine** and downstream milestones that depend on its validation gates.

---

## 1. Upstream Dependencies (Consumed by V0.4.0)

| Milestone | Existing Module / Asset Consumed | Role in V0.4.0 |
|---|---|---|
| **V0.1.0** | `aks/src/lib/akg/clash/geometry-distance.ts`, `bvh` broadphase, i18n | Exact 3D segment-to-segment and point-to-segment distances for T-junctions & non-nodal crossings |
| **V0.2.0** | `StructuralProject`, `structuralQuery`, `getConnectedComponents()`, `getDiagnostics()` | Canonical model, adjacency graph, connected components, base integrity checks |
| **V0.3.0** | `IncrementalStructuralIndex`, `commands.ts` | Fast spatial queries and non-destructive user-triggered repair actions (e.g., `MergeNodes`, `SplitMember`) |
| **V0.3.1 / V0.3.2** | `sections/engine.ts` (`evaluateSection`), DXF torsion availability | Section property completeness ($A, I_y, I_z, J$ presence & validity) |
| **V0.3.3** | `materials/engine.ts` (`evaluateMaterial`, `readiness`), `materials/member.ts` | Linear-isotropic readiness, inconsistent constant detection, $\rho$/$\alpha$ checks |
| **V0.3.4** | `supports/conditions.ts`, `loads/query.ts` (`queryProjectLoads`), `loads/span.ts` (`resolveActionSpan`) | 6-DOF boundary states, member releases, active load diagnostics, offset clear-span checks |
| **V0.3.5** | `reservedLayers.validation` (`20`), `structuralSelectionBridge`, `discrepancies.ts`, `DualViewToolbar`, `vaul` mobile sheet | Layer slot for mechanism/validation overlays, cross-view highlighting, discrepancy input references, responsive UI shell |

---

## 2. Downstream Consumers (Unlocked by V0.4.0)

| Milestone | V0.4.0 Capability Consumed | Strict Boundary |
|---|---|---|
| **V0.5.0 — Structural Solver** | `ValidationReport` Gates 1–5 (`overallReadiness === "ready-for-solver-handoff"`) before serializing `SolverInput` | V0.5.0 performs actual stiffness assembly, factorization conditioning checks, and solves equilibrium; V0.4.0 never runs a solver. |
| **V0.6.0 — Structural Results** | Component IDs and active DOF maps for consistent result mapping | No result diagrams in V0.4.0. |
| **V0.7.0 — Surface & FEM Analysis** | Extends `AnalysisProfileId` and topology checks to 2D plate/shell meshes | V0.4.0 targets 1D straight frame/truss models first; surfaces remain explicitly `not-evaluated`. |
| **V0.7.1–V0.7.4 — MEP Coordination** | Reuses `ValidationFinding` severity/evidence pattern for structural opening verification | No MEP logic in V0.4.0. |
