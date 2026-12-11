# AKS V0.4.1 — Preliminary Mechanism Screening Specification (`CON-10`)

- **Module:** `aks/src/lib/aks/structural/connectivity/mechanism-screening.ts`
- **Validation Rules:** `CON-009` (Level 2), `CON-010` (Level 3), `CON-002` (Level 1), `CON-006`/`CON-007` (Level 4)
- **Strict Invariant:** `numericalStabilityVerified: false` · `solverReady: false`

---

## 1. Four-Level Screening Architecture

Mechanism screening never relies on naive element/node/support counting formulas (which fail on general 3D frames, releases, and geometrically singular layouts). Instead, it executes four distinct, transparent engineering levels:

### Level 1 — Topological Screening
- Identifies isolated nodes (`MECH-L1-ISOLATED-NODE`), unsupported components (`MECH-L1-UNSUPPORTED-COMPONENT`), and loaded components with zero topological paths to external supports (`MECH-L1-LOADED-UNSUPPORTED-COMPONENT`).
- Explicitly recognizes `independent-substructure` (multiple spatially separated supported buildings/expansion-joint blocks) without falsely classifying them as errors.

### Level 2 — 3D Rigid-Body Boundary Screening (6×k Support Wrench Rank)
For each supported connected component:
- Places a reference origin at the component centroid $\vec{c}$ and normalizes lever arms $\vec{r}_i = (\vec{p}_i - \vec{c}) / L_c$ by the component's characteristic bounding-box diagonal $L_c$ for numerical conditioning.
- For each restrained translational DOF (`fixed` or `spring`) along unit direction $\hat{e}$ (global or oriented support local axis): appends generalized 6D wrench row $[\hat{e}_x, \hat{e}_y, \hat{e}_z, (\vec{r}_i \times \hat{e})_x, (\vec{r}_i \times \hat{e})_y, (\vec{r}_i \times \hat{e})_z]$.
- For each restrained rotational DOF along $\hat{e}$: appends $[0, 0, 0, \hat{e}_x, \hat{e}_y, \hat{e}_z]$.
- Evaluates numerical rank ($0 \le \text{rank} \le 6$) via Gaussian elimination with partial pivoting (`eps = 1e-7`).
- **What this catches:** collinear pins in 3D (rank 5/6 → free rotation about the line through the pins!), parallel rollers, concurrent reactions, or missing out-of-plane restraint (`MECH-L2-RIGID-BODY-MODE-DEFICIENCY`).
- **Explicit distinction:** this 6-column support wrench matrix is **NOT** a global structural stiffness matrix.

### Level 3 — Local Kinematic Screening
- Incompatible releases from `CON-07` (`MECH-L3-RELEASE-KINEMATIC-MECHANISM`): axial release on truss, all-6-DOF detached end, both-ends axial slide or torsional spin.
- All-pinned unsupported frame joints (`MECH-L3-ALL-PINNED-JOINT`): every frame member incident to an unsupported node releases bending rotations without nodal rotational restraint.
- Articulated 4-bar closed quadrilateral loops (`MECH-L3-ARTICULATED-QUADRILATERAL`): 4 nodes, 4 pin-ended/truss members, zero diagonal brace.
- Geometrically collinear pinned intermediate nodes (`MECH-L3-COLLINEAR-PINNED-NODE`): two collinear pin-ended bars meeting at an unsupported node (zero transverse stiffness).

### Level 4 — Constraint-Level Screening
- Evaluates master–slave rigid-link constraint hierarchies (`MECH-L4-RIGID-LINK-CYCLE`, `MECH-L4-CONSTRAINT-CONFLICT`), flagging cyclic dependencies and multi-master over-constraints as `insufficient-information` / `inconclusive`.

---

## 2. Possible Screening Result States

| State | Meaning |
|---|---|
| `no-issue-detected` | No mechanism or deficiency detected within Levels 1–4 screening. **Does NOT prove global stability.** |
| `potential-mechanism` | Rigid-body rank deficiency (`< 6/6`) or local kinematic mechanism pattern identified. |
| `unrestrained-component` | Component has zero external supports or is an isolated node. |
| `constraint-conflict` | Conflicting rigid-link / support / release constraint definitions detected. |
| `insufficient-information` | Unknown support DOFs, empty model, or cyclic/multi-master rigid links prevent conclusive screening. |
| `unsupported-configuration` | Model contains entities outside V0.4.1 screening scope (e.g., 2D surface entities deferred to V0.4.2). |
| `numerical-verification-required` | Definitive verification requires stiffness assembly & factorization (`V0.5.0`). |

---

## 3. Explicit Mathematical Limitations

V0.4.1 mechanism screening **cannot and does not**:
- Assemble global stiffness matrices or solve displacements/internal forces;
- Detect subtle multi-bay/3D spatial Maxwell–Calladine infinitesimal mechanisms or self-stress degeneracies;
- Compute buckling eigenvalues, P-Delta geometric stiffness, modal frequencies, or safety factors;
- Guarantee numerical stability (`numericalStabilityVerified` is permanently `false` in V0.4.1).
