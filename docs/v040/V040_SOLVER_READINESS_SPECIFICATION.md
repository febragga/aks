# AKS V0.4.0 — Solver Readiness Specification

Defines the strict multi-gate readiness contract separating data integrity, element compatibility, kinematic validation, property availability, and actual solver support.

---

## 1. Six Independent Readiness Gates

A model is **never** reduced to a single opaque boolean without exposing all six independent gates:

| # | Gate | What It Proves | What It Does **NOT** Prove |
|---|---|---|---|
| 1 | **`data-integrity`** | Zero broken references, finite SI coordinates, valid schemas/enums. | Does not prove physical completeness or stability. |
| 2 | **`topology`** | Valid member lengths, no exact duplicates, connected component map built, non-nodal crossings reviewed. | Does not prove kinematic stability (a connected graph can be a mechanism). |
| 3 | **`property-completeness`** | Required $A, I_y, I_z, J, E, G/\nu, \rho, \alpha$ present and consistent for active actions and element types. | Does not verify code compliance or capacity. |
| 4 | **`element-compatibility`** | Every member's `type`, `constitutiveModel`, `endOffsetsM`, `releases`, and `loads` are supported by the selected `AnalysisProfileId`. | Does not validate nonlinear/buckling/P-Delta behavior. |
| 5 | **`kinematics`** | Scaled equilibrium/compatibility SVD confirms zero rigid-body modes and zero unrestrained mechanisms per connected component (or reports `not-evaluated` if over DOF budget). | Does not guarantee numerical stiffness conditioning (e.g., $k_{\text{spring}} = 10^{-6}$ vs $EA/L = 10^{10}$). |
| 6 | **`solver-support`** | Target solver binary/service for `AnalysisProfileId` is actually installed, version-matched, and enabled. | **Explicitly `fail / unavailable` in V0.4.0** (solver ships in V0.5.0!). |

---

## 2. Guardrail Against Premature `solverReady`

- Throughout **V0.4.0**, `StructuralProject` and `AnalyticalDataInventory` keep `solverReady: false` (`solverAvailable: false` in `ValidationReport`).
- When Gates 1–5 all pass, the UI reports **"Model validated for linear-isotropic 3D frame handoff (Solver pending V0.5.0)"** — never *"Analysis Ready / Certified"*.
- Any `blocker` in Gates 1–5 marks `overallReadiness: "blocked"` and lists the exact blocking findings with click-to-isolate actions.
- Any `not-evaluated` gate (e.g., dense SVD skipped above DOF budget, or missing external IFC geometry) prevents declaring full validation and displays `"not-evaluated"` transparently.
