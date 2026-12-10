# AKS V0.4.0 — Topology & Property Validation Plan

Specifies deterministic graph, spatial-geometry, and property-completeness checks to implement on top of AKS's existing `IncrementalStructuralIndex`, `structuralQuery`, and `clash/geometry-distance.ts` primitives.

---

## 1. Topological & Geometric Checks

| Check | Exact Criterion | Algorithm & Complexity | Severity |
|---|---|---|---|
| **Coincident nodes** | $\|\mathbf{p}_i - \mathbf{p}_j\| \le \varepsilon_{\text{tol}}$ ($i \neq j$) | Spatial hash grid (`cellSize = toleranceM`, already prototyped in `query.ts:75-103`) — $O(N)$ | `warning` (or `blocker` if both are unlinked endpoints of a split span) |
| **Duplicate / overlapping members** | (a) Same unordered `(startNodeId, endNodeId)`; (b) Collinear overlapping segments sharing $> \varepsilon_{\text{tol}}$ length | (a) Canonical pair hash $O(M)$; (b) Spatial grid / BVH pair sweep using `geometry-distance.ts` — $O(M \log M)$ | `blocker` (exact duplicate) / `warning` (partial overlap) |
| **Degenerate / short members** | $L \le \varepsilon_{\text{tol}}$ or `startNodeId === endNodeId` or non-finite coordinates | Single pass $O(M)$ | `blocker` |
| **Disconnected components** | BFS/DFS over node-member adjacency (`getConnectedComponents()`) yielding $> 1$ component | $O(N + M)$; evaluate support/kinematics **per component** independently! | `info` (if all components supported) / `blocker` (if any component unsupported) |
| **Isolated nodes** | Node degree `=== 0` (unused by any member) | $O(N)$; note if isolated node carries a load or support (`warning`) | `info` / `warning` |
| **Apparently connected / T-junction nodes** | Node $k$ lies on interior of member $(i, j)$ within distance $\le \varepsilon_{\text{tol}}$ without splitting it | Spatial grid query of nodes against member AABBs + exact point-to-segment distance | `warning` (explicitly distinguishes intentional pass-by vs missing split) |
| **Non-nodal 3D crossings** | Two skew/coplanar members whose 3D segment-to-segment distance $\le \varepsilon_{\text{tol}}$ at interior parameters $s, t \in (0, 1)$ | BVH broadphase + exact 3D segment distance (reusing `aks/src/lib/akg/clash/geometry-distance.ts`); strictly rejects apparent 2D projection crossings | `warning` (e.g., X-bracing without central node — user must confirm whether intentional or missing connection) |
| **Orphan / dangling references** | Member referencing missing node/section/material; support/load/release referencing missing node/member/case; combination referencing missing case | $O(\text{entities})$ map lookups | `blocker` |
| **Incompatible / eccentric offsets** | `endOffsetsM` non-collinear, overlapping ($L_{\text{clear}} \le \varepsilon_{\text{tol}}$), or `unresolvedEndOffsets: true` | Reuse `resolveActionSpan()` (`loads/span.ts`) | `blocker` (for profiles without rigid-arm offset support) |

---

## 2. Property, Boundary & Load Completeness Checks

1. **Sections:** Missing `sectionId`, invalid contour geometry, missing $A / I_y / I_z$, and **missing Saint-Venant torsion $J$** (explicitly flagged on DXF custom sections or unsupported profiles whenever 3D frame analysis requires $GJ > 0$).
2. **Materials:** Missing `materialId`, `constitutiveModel !== "linear-isotropic"`, `status === "inconsistent"` or `"incomplete"`, missing $E$ or $G/\nu$, missing $\rho$ when active self-weight exists, missing $\alpha$ when active thermal load exists, or unconfirmed IFC2x3 material (`warning:unconfirmed-constitutive-model`).
3. **Supports & Releases:** Unknown DOF conditions (`{ type: "unknown" }`) from partial IFC imports, invalid/non-positive spring stiffness, conflicting boundary conditions, or invalid support frames.
4. **Loads, Cases & Combinations:** Any active `ActionDiagnostic` from `queryProjectLoads` (`load-reference`, `load-frame`, `load-span`, `load-position`, `load-value`, `load-projection`, `load-thermal-material`, `load-factor`), unavailable IFC load actions (`LoadCase.unavailableActions`), or empty combinations.
5. **IFC Partial Interpretation:** Retained `IfcStructural*` records that were not converted into active analytical entities (`model.retained` / `importDiagnostics`) are surfaced explicitly as `interoperability` warnings so the user knows the analytical model may be a subset of the source IFC.
