# AKS V0.4.0 — Kinematic Validation Research (6-DOF Spatial Frames)

Research foundation establishing mathematically rigorous kinematic checks and documenting why heuristic counting formulas fail for 3D structural frames.

---

## 1. Why Heuristic Counting & Topological Connectivity Are Insufficient

1. **A fully connected graph can still be globally unstable:** A single 3D portal frame with 6 pin/roller restraints arranged such that all 6 reaction lines intersect a single common axis (or lie in parallel planes) satisfies $r = 6$, yet possesses an infinitesimal or finite **rigid-body rotational mechanism** about that axis!
2. **Maxwell / Grübler / Kutzbach scalar counts ($r + m \ge 6j$) are necessary only, never sufficient:** A structure can be simultaneously **statically indeterminate** in one bay ($r > 6$) and **kinematically unstable** (a mechanism) in another bay (e.g., three collinear internal hinges along a beam, a member released in torsion $r_x$ at both ends spinning freely about its own axis, or a planar truss braced only in-plane with out-of-plane free rotation).
3. **Inactive DOFs are not physical collapses:** A pure 3D truss node (all incident bars pinned in $r_x, r_y, r_z$) has 3 unrestrained rotational DOFs that carry zero stiffness; they must be classified distinctly as **`inactive-dof`** rather than confused with a catastrophic global collapse mechanism.

---

## 2. Exact Linearized Kinematic Compatibility / Equilibrium Formulation

For a 3D frame with $n$ nodes ($6n$ global nodal DOFs $\mathbf{d} = [\mathbf{u}_1, \boldsymbol{\theta}_1, \dots, \mathbf{u}_n, \boldsymbol{\theta}_n]^T$), each structural constraint imposes linear kinematic relations on $\mathbf{d}$:

### 2.1 Dimensional Scaling (Critical for Numerical Rank!)
Translations $u_i$ have units of meters (`m`) while rotations $\theta_i$ are dimensionless (`rad`). Mixing them raw in a matrix $B$ corrupts singular values by factors of $L$ or $L^2$.
- Define characteristic structural length $L_c = \max(\text{median member length}, \text{bounding box span} / 10, 1.0\,\text{m})$.
- Normalize rotational DOFs via $\tilde{\boldsymbol{\theta}}_i = L_c \boldsymbol{\theta}_i$ (units: `m`) so **every** column of the scaled kinematic constraint matrix $\tilde{B}$ is dimensionally homogeneous!

### 2.2 Constraint Rows Included in $\tilde{B}$
1. **Nodal supports (`fixed` and positive finite `spring`):** In support frame $\mathbf{R}_s$, each restrained/spring translation row gives $\mathbf{e}_k^T \mathbf{u}_i = 0$ and each restrained/spring rotation row gives $\mathbf{e}_k^T \tilde{\boldsymbol{\theta}}_i = 0$. (Note: for kinematic rank, a positive spring provides geometric restraint; numerical softness $k \ll EA/L$ is flagged separately as a stiffness-conditioning warning for V0.5.0.)
2. **Member internal deformation modes (6 independent rigid-constraint modes per straight bar of length $L$, transformed by local frame $\mathbf{R}_m$):**
   - Axial extension: $(\mathbf{u}_j - \mathbf{u}_i)\cdot \hat{\mathbf{x}} = 0$ (dropped if `fx` released at either end).
   - Torsion: $(\tilde{\boldsymbol{\theta}}_j - \tilde{\boldsymbol{\theta}}_i)\cdot \hat{\mathbf{x}} = 0$ (dropped if `mx` released at either end; if released at **both** ends, member spins freely → emit `local-mechanism`!).
   - Bending in $xy$ plane (2 independent modes: shear-flexure compatibility at start & end; reduced by 1 if `mz` released at one end, reduced to zero shear capacity if `mz` released at both ends — wait: pinned-pinned still transmits axial force!).
   - Bending in $xz$ plane (2 independent modes with `my` releases handled symmetrically).
   - Shear releases (`fy`, `fz`) drop the corresponding transverse compatibility constraint.

### 2.3 Nullspace & SVD Rank Analysis
Compute the Singular Value Decomposition $\tilde{B} = U \Sigma V^T$ (or sparse QR / randomized nullspace on larger systems):
- **Numerical rank tolerance:** $\tau = \max(\text{rows}, \text{cols}) \cdot \varepsilon_{\text{mach}} \cdot \sigma_{\max}$ with an explicit engineering floor $\tau_{\text{eng}} = 10^{-8} \cdot \sigma_{\max}$ (modes with $10^{-8} < \sigma_i / \sigma_{\max} < 10^{-4}$ are reported as **`near-mechanism / poor geometric conditioning`** warnings rather than silent passes!).
- Every right singular vector $\mathbf{v}_k$ with $\sigma_k \le \tau_{\text{eng}}$ yields a **concrete, visualizable displacement mode** (`KinematicModeWitness`) classified into:
  1. **`inactive-dof`:** Zero column norm in $\tilde{B}$ (e.g., drilling rotation at an all-pinned truss node).
  2. **`local-mechanism`:** Support localized to a single node/member (e.g., double torsion release, collinear hinge).
  3. **`component-rigid-body` / `global-rigid-body`:** Pure rigid motion $\mathbf{u}_i = \mathbf{t} + \boldsymbol{\omega} \times (\mathbf{p}_i - \mathbf{p}_0)$ across an entire connected component.

---

## 3. Complexity Limits & Honest Execution Scope

- Dense JS/WASM SVD is instantaneous for $\le 300$ nodes ($1800$ DOFs, $< 200\,\text{ms}$ in a Web Worker), whereas $10,000$-member models ($60,000$ DOFs) require sparse LU/QR or iterative Lanczos/subspace methods (or component-level decomposition first!).
- Therefore, V0.4.0 Phase A/B must run kinematic SVD **per connected component** inside a **Web Worker** with explicit DOF budget limits; components exceeding the dense SVD budget must honestly report `state: "not-evaluated"` (`kinematic-budget-exceeded`) rather than freezing the main thread or faking a pass!
