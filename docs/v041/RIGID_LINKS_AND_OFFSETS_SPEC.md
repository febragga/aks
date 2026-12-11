# AKS V0.4.1 — Rigid Links & End Offsets Specification (`CON-08`, `CON-09`)

## 1. Schema & Persistence Evolution (`model.ts`, `serialization.ts`)

Following the established additive evolution convention of AKS (`V0.3.0`–`V0.3.5`), `StructuralProject.schemaVersion` remains `1` with explicitly validated optional fields:
- `StructuralModel.rigidLinks?: readonly StructuralRigidLink[]`
- `StructuralMember.endOffsetsFrame?: "global" | "local"` (defaults to `"global"` when omitted)
- `StructuralMember.parentMemberId?: string` (split provenance trace)

**Compatibility Guarantees:**
- **Backward compatibility (tested):** All `V0.2.0`–`V0.4.0` `schemaVersion: 1` files load losslessly (`rigidLinks` omitted/empty, `endOffsetsFrame` defaulting to `"global"`).
- **Forward boundary (explicit):** Because `serialization.ts` enforces strict closed object schemas, older `V0.4.0` readers reject files containing `rigidLinks`, `endOffsetsFrame`, or `parentMemberId` with `"project-schema"` rather than silently discarding kinematic constraints.
- Derived graphs, caches, and validation/connectivity reports are never persisted.

---

## 2. Rigid Links (`CON-08` — `StructuralRigidLink`)

### 2.1 Canonical Contract
```ts
export interface StructuralRigidLink extends Entity {
  readonly masterNodeId: string;
  readonly slaveNodeId: string;
  readonly eccentricityM?: Vector;
  readonly kind: "rigid-full" | "rigid-translational" | "diaphragm-xy" | "custom";
  readonly dofs: readonly DegreeOfFreedom[];
  readonly frame: "global" | "local" | Frame;
  readonly physicalReferences?: readonly SourceReference[];
  readonly notes?: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}
```
Rigid links are represented as explicit kinematic constraints — **never** approximated silently by artificially stiff frame members (which degrade stiffness matrix conditioning).

### 2.2 Small-Displacement 3D Kinematic Formulation (`evaluateRigidLinkKinematics`)
Under linearized small-rotation assumptions, for eccentricity vector $\vec{r} = \vec{x}_{\text{slave}} - \vec{x}_{\text{master}}$ (or explicit `eccentricityM`) in the reference configuration:

$$\vec{u}_{\text{slave}} = \vec{u}_{\text{master}} + \vec{\theta}_{\text{master}} \times \vec{r}$$
$$\vec{\theta}_{\text{slave}} = \vec{\theta}_{\text{master}}$$

### 2.3 Validation Rules (`CON-006`, `CON-007`)
- **Errors:** missing `masterNodeId` or `slaveNodeId`, self-reference (`master === slave`), empty `dofs`, non-finite `eccentricityM`, invalid custom `frame`.
- **Warnings:** `eccentricityM` mismatch vs geometric node vector $\vec{r}$, duplicate/redundant link pair, chained master–slave depth `> 0` (requires topological ordering in future `V0.4.5` constraint compiler), conflict with fixed support on slave DOF, conflict with member release at slave DOF.
- **Inconclusive (`CON-007`):** directed dependency cycles and multiple masters driving the same slave DOF are explicitly classified as `"inconclusive"` (never blindly marked valid or invalid without constraint-matrix compatibility verification).

### 2.4 Scope Boundary & Future Solver Requirements
V0.4.1 implements authoring (`create-rigid-link`, `update-rigid-link`, `delete-rigid-link`), persistence, Undo/Redo, and kinematic validation. Incorporating multi-point constraints (MPC / static condensation / Lagrange multipliers) into global equations belongs to `V0.4.5` (Constraint Compiler) and `V0.5.0` (Solver).

---

## 3. Member End Offsets (`CON-09`)

### 3.1 Conceptual Distinction
- **Physical axis:** centroidal/reference line of physical IFC solid.
- **Analytical axis:** node-to-node geometric line segment `startNode → endNode`.
- **End offset (`endOffsetsM`):** rigid geometric shift from analytical node to effective deformable element end, expressed in `"global"` or member `"local"` `(x, y, z)` coordinates.
- **Deformable length:** Euclidean distance between `effectiveStartPosition` and `effectiveEndPosition`.
- **Rigid end zone vs Rigid link:** end offsets belong to one member's extremity; rigid links couple two distinct nodes.

### 3.2 Validation (`CON-008` — `evaluateEndOffsets`)
- Non-finite offset components or invalid local frame → `error`.
- Degenerate deformable length ($\le \text{zeroLengthMemberM}$) → `error`.
- Excessive offset reducing deformable span below 10% of node-to-node length or unresolved IFC offset → `warning`.
- **Duplicate eccentricity guard:** if a member end carries a non-zero end offset AND the same node is attached to a `StructuralRigidLink`, flags `potential-duplicate-eccentricity-with-rigid-link` so eccentricity is never silently double-counted.

### 3.3 Future Solver Requirements
The future `V0.4.5` compiler / `V0.5.0` solver must apply the rigid-offset transformation matrix $T_{\text{off}}$ to member stiffness matrices and fixed-end forces, respecting `spanBasis` (`clear-span` vs `centerline`) for member loads.
