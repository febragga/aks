# AKS V0.4.3 — Final Handoff to V0.4.4 (Discretization & Mesh Engine)

- **From Milestone:** `V0.4.3 — Load Transfer Engine`
- **To Milestone:** `V0.4.4 — Discretization & Mesh Engine`
- **Canonical Model Contract:** `StructuralProject` (`schemaVersion: 1`, SI units, Z-up)
- **Solver & Mesh Readiness at Handoff:** `loadTransferReady: true | false | "not-applicable"`, **`meshReady: false`**, **`numericalStabilityVerified: false`**, **`analysisReady: false`**, **`solverReady: false`**

---

## 1. Exact Consumption Contract for V0.4.4 Mesh Engine

`V0.4.4` must consume the outputs of `V0.4.2` (planar surfaces) and `V0.4.3` (`LoadTransferEngine`) without duplicating load interpretation or geometry evaluation.

### 1.1 Surface Geometry & Openings (`V0.4.2` + `V0.4.3`)

- **Local Surface Frame:** Every `PlanarStructuralSurface` provides a right-handed orthonormal frame `surface.frame = { origin, x, y, z }` in SI meters (`surfaceToWorld(frame, [u, v], lift)`).
- **Outer Loop & Openings:** `surface.outer` (CCW in local 2D `[u, v]`) and confirmed through openings (`throughOpenings(surface)`, CW loops in local 2D) define the exact constrained meshing domain $\Omega$.
- **Constrained Meshing Features:**
  - Confirmed `surface.connections` (`point` and `line` domains in local `[u, v]`) MUST become constrained vertices/edges in the surface mesh to guarantee shared nodes with supporting 1D members and 0D supports.
  - Regional load boundaries (`FemLoadDescriptor.integrationRegionLocal`), surface line loads (`lineStartLocal`, `lineEndLocal`), and surface point loads (`pointLocal`) are provided in local `[u, v]` so `V0.4.4` can either align mesh edges/nodes to them or integrate over clipped element subdomains.

### 1.2 Mesh-Independent `FemLoadDescriptor` Contract (`LTR-11`)

Every active surface load produces a deterministic `FemLoadDescriptor` inside `LoadTransferReport.femDescriptors`:

```ts
interface FemLoadDescriptor {
  readonly id: string; // deterministic stableHash ID
  readonly sourceLoadId: string;
  readonly sourceSurfaceId: string;
  readonly caseId?: string;
  readonly kind: "pressure" | "regional-pressure" | "line" | "point" | "self-weight";
  readonly areaBasis: "actual-surface" | "projected-horizontal";
  readonly frame: "global" | "local";
  readonly pressureGlobalNPerM2?: Vector;
  readonly linearVariation?: {
    readonly originLocal: Point2;
    readonly baseGlobalNPerM2: Vector;
    readonly duGlobalNPerM3: Vector;
    readonly dvGlobalNPerM3: Vector;
  };
  readonly lineStartLocal?: Point2;
  readonly lineEndLocal?: Point2;
  readonly lineStartForceGlobalNPerM?: Vector;
  readonly lineEndForceGlobalNPerM?: Vector;
  readonly pointLocal?: Point2;
  readonly pointForceGlobalN?: Vector;
  readonly pointMomentGlobalNm?: Vector;
  readonly gravityMS2?: Vector;
  readonly massPerAreaKgM2?: number;
  readonly integrationRegionLocal?: PolygonWithHoles2D;
  readonly integrationTrianglesLocal?: readonly Triangle2D[];
  readonly resultant: Resultant;
  readonly activeForSolver: boolean; // mutually exclusive with EquivalentMemberLoad.activeForSolver!
  readonly readiness: {
    readonly descriptorValid: boolean;
    readonly projectedToMesh: false; // V0.4.4 transitions this in mesh projection outputs
    readonly incorporatedInSolver: false; // V0.5.0
  };
  readonly formulationNote: string; // "fe = integral(N^T * p dOmega)"
}
```

### 1.3 Material, Thickness & Multilayer Sections

- Homogeneous sections (`family: "homogeneous-constant"`) expose `thicknessM` and `materialId`.
- Multilayer sections (`family: "multilayer"`) expose ordered `layers: SurfaceLayer[]` (`thicknessM`, `materialId`, optional `densityKgM3`). `V0.4.3` computes exact areal mass density $\sum \rho_i t_i$ for self-weight; `V0.4.4` / `V0.5.4` must decide whether composite laminate stiffness is supported or gated before plate solver execution.

### 1.4 Stable IDs, Provenance & Solver Exclusivity (`LTR-12`, `LTR-14`)

- **Deterministic IDs:** Every derived member load and FEM descriptor ID is generated via `stableHash` from `(sourceSurfaceId, sourceLoadId, receiver/kind, geometry)` so re-evaluations produce identical IDs.
- **No Double-Counting Invariant:** When `V0.4.4` maps loads to finite elements:
  - Project **only** `FemLoadDescriptor` items with `activeForSolver === true` onto surface finite elements.
  - Project **only** `EquivalentMemberLoad` items with `activeForSolver === true` onto discretized 1D frame elements.
  - Never activate both for the same `sourceLoadId`.
- **Conservation Verification Reuse:** After `V0.4.4` projects a `FemLoadDescriptor` onto element nodal vectors $\mathbf{f}_e = \int_{\Omega_e} \mathbf{N}^T \mathbf{p}\,d\Omega$, `V0.4.4` should verify that the summed nodal forces and moments equal `descriptor.resultant` within `LoadTransferTolerancePolicy`.

---

## 2. Known Limitations Carried Forward Honestly

1. **Tributary Scope:** `two-way-tributary` is intentionally restricted to rectangular 4-edge-supported panels using the 45° yield-line geometric partition. Irregular polygons, slabs with openings under two-way action, and floating interior point/line loads deliberately route to `fem-surface` (to be discretized by `V0.4.4` and solved in `V0.5.4+`).
2. **IFC Surface Load Import:** Synthetic/non-SI IFC surface actions lacking confirmed SI units remain explicitly flagged (`ltr-unsupported-ifc-surface-load`) rather than guessed.
3. **Tablet & Large-Scene WebGL:** Responsive touch layouts are verified in Playwright emulation; physical tablet validation and LOD thinning for >10,000 simultaneous 3D load arrows remain future refinements.
4. **No Mesh or Solver Yet:** `meshReady: false`, `numericalStabilityVerified: false`, `analysisReady: false`, and `solverReady: false` remain enforced in `ValidationEngine` and all UI badges.
