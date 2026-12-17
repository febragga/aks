# AKS V0.4.3 — Numerical Validation Report

- **Milestone:** `V0.4.3 — Load Transfer Engine`
- **Primary Test Suite:** `aks/tests/load-transfer.test.mjs` (`13/13` analytical & edge-case tests)
- **Independent Oracle:** 50-digit arbitrary-precision Python `Decimal` verification script (zero shared code with AKS TypeScript)
- **Units:** Strict SI (`m`, `m²`, `N`, `N/m`, `N/m²`, `N·m`, `kg/m³`, `m/s²`), global Z-up right-handed coordinates

---

## 1. Independent Python 50-Digit `Decimal` Oracle Results

All mandatory analytical benchmark cases (**Cases A–F**) plus an inclined 30° roof (`actual-surface` vs `projected-horizontal`) were derived analytically in Python (`decimal.getcontext().prec = 50`) and compared against live `LoadTransferEngine` outputs.

| Case | Metric | Python 50-Digit Oracle | AKS V0.4.3 Output | Abs. Error | Rel. Error | Force Residual | Moment Residual | Status |
|---|---|---:|---:|---:|---:|---:|---:|---|
| **Case A** — 4m × 6m One-Way Uniform (`q = -5 kN/m²`, span Y) | Source Force $F_z$ (N) | `-120000.0` | `-120000` | `0.0` | `0.0` | `0.0 N` | `0.0 N·m` | PASS |
| Case A | Beam Line Load $w_z$ (N/m) | `-10000.0` | `-10000` | `0.0` | `0.0` | — | — | PASS |
| Case A | Moment about Origin $M_x$ (N·m) | `-240000.0` | `-240000` | `0.0` | `0.0` | — | — | PASS |
| Case A | Moment about Origin $M_y$ (N·m) | `+360000.0` | `+360000` | `0.0` | `0.0` | — | — | PASS |
| **Case B** — 4m × 6m Two-Way 45° Rect (`q = -5 kN/m²`) | Source Force $F_z$ (N) | `-120000.0` | `-120000` | `0.0` | `0.0` | `1.455e-11 N` | `5.821e-11 N·m` | PASS |
| Case B | Short Beam (4m) Total $F_z$ (N) | `-20000.0` | `-20000` | `0.0` | `0.0` | — | — | PASS |
| Case B | Long Beam (6m) Total $F_z$ (N) | `-40000.0` | `-40000.000000000015` | `1.455e-11` | `3.638e-16` | — | — | PASS |
| **Case C** — 4m × 4m Two-Way 45° Square (`q = -5 kN/m²`) | Source Force $F_z$ (N) | `-80000.0` | `-80000` | `0.0` | `0.0` | `0.0 N` | `0.0 N·m` | PASS |
| Case C | Each Edge Beam Total $F_z$ (N) | `-20000.0` | `-20000` | `0.0` | `0.0` | — | — | PASS |
| **Case D** — 4m × 6m Slab with 1m × 2m Opening (`q = -5 kN/m²`) | Net Loaded Area (m²) | `22.0` | `22` | `0.0` | `0.0` | `0.0 N` | `2.910e-11 N·m` | PASS |
| Case D | Source Force $F_z$ (N) | `-110000.0` | `-110000` | `0.0` | `0.0` | — | — | PASS |
| Case D | Each Beam Total $F_z$ (N) | `-55000.0` | `-55000` | `0.0` | `0.0` | — | — | PASS |
| **Case E** — Eccentric Regional `[1,3]×[0.5,1.5]` (`q = -10 kN/m²`) | Source Force $F_z$ (N) | `-20000.0` | `-20000.000000000004` | `3.638e-12` | `1.819e-16` | `3.638e-12 N` | `8.135e-12 N·m` | PASS |
| Case E | South Beam ($y=0$) Force $F_z$ (N) | `-15000.0` | `-15000` | `0.0` | `0.0` | — | — | PASS |
| Case E | North Beam ($y=4$) Force $F_z$ (N) | `-5000.0` | `-5000` | `0.0` | `0.0` | — | — | PASS |
| Case E | Moment about Origin $M_x$ (N·m) | `-20000.0` | `-20000` | `0.0` | `0.0` | — | — | PASS |
| Case E | Moment about Origin $M_y$ (N·m) | `+40000.0` | `+40000` | `0.0` | `0.0` | — | — | PASS |
| **Case F** — Surface Self-Weight (`t=0.15m`, `ρ=2500`, `g=-9.81`, `A_net=22m²`) | Source Force $F_z$ (N) | `-80932.5` | `-80932.5` | `0.0` | `0.0` | `0.0 N` | `0.0 N·m` | PASS |
| Case F | Each Beam Total $F_z$ (N) | `-40466.25` | `-40466.25` | `0.0` | `0.0` | — | — | PASS |
| **Inclined 30° Roof** (`5m × 4m`, `q = -1 kN/m²`) | `actual-surface` $F_z$ (N) | `-20000.0` | `-20000` | `0.0` | `0.0` | `0.0 N` | `0.0 N·m` | PASS |
| Inclined 30° Roof | `projected-horizontal` $F_z$ (N) | `-17320.508075688773` | `-17320.508075688776` | `3.638e-12` | `2.100e-16` | `0.0 N` | `0.0 N·m` | PASS |

**Result:** **21/21 metrics PASS** within IEEE-754 double-precision machine epsilon (`max relError = 3.638e-16`).

---

## 2. Quadrature & Member Projection Accuracy

- **Surface Integration (`polygon2d.ts`):** Uses 3-point edge-midpoint Gauss quadrature over triangulated polygons with Neumaier compensated summation. This rule is mathematically **exact** for all polynomials up to degree 2 — which covers constant pressure ($p = c$), linearly varying pressure ($p(u, v) = a + bu + cv$), and their first-moment lever-arm products ($u \cdot p(u,v)$, $v \cdot p(u,v)$).
- **Exact Moment-Preserving Linear Member Projection:** For every tributary triangle/strip sliced across member vertices $[u_0, u_1]$ of length $\Delta u$, the projected linear load intensity is solved directly from the integrated force $F$ and local first moment $M_u$ about $u_0$:
  $$w_0 = \frac{4 F}{\Delta u} - \frac{6 M_u}{\Delta u^2}, \qquad w_1 = \frac{6 M_u}{\Delta u^2} - \frac{2 F}{\Delta u}$$
  guaranteeing $\int_{u_0}^{u_1} w(u)\,du = F$ and $\int_{u_0}^{u_1} (u - u_0) w(u)\,du = M_u$ to machine precision without silent rescaling.
- **Connection Eccentricity Conservation:** When a surface connection line is offset from the receiving member's analytical centerline by vector $\mathbf{r}_{\text{ecc}}$, the projection explicitly emits the compensating distributed torsional/moment couple $\mathbf{m} = \mathbf{r}_{\text{ecc}} \times \mathbf{f}$ so full 3D vector moment equilibrium about the global origin is preserved.

---

## 3. Additional Automated Edge-Case & Adversarial Coverage (`load-transfer.test.mjs`)

1. **Inclined Surfaces:** Explicit `actual-surface` vs `projected-horizontal`; missing `areaBasis` on inclined slab emits `ltr-inclined-area-basis-missing`; vertical wall with `projected-horizontal` emits `ltr-vertical-projected-area-zero`.
2. **Coordinate-Frame Invariance:** Reversed beam orientation (`endNode -> startNode`) and rigid 3D rotation + `+500,000 m` IFC georeferenced translation preserve force/moment magnitudes and conservation identically.
3. **Line & Point Loads:** Direct coincident beam projection, one-way lever-arm transfer, unresolved floating point/line loads (`ltr-point-transfer-unresolved`, `ltr-line-transfer-unresolved`), point inside opening (`ltr-point-inside-opening`), and line clipped across opening.
4. **Linear Variable & Unsupported Nonlinear Loads:** Linearly varying hydrostatic/earth pressure conserves both force and eccentric moment; nonlinear/unsupported variation emits `ltr-unsupported-variation`.
5. **Topology & Geometry Boundaries:** Multi-bay internal support, missing supports (`ltr-no-supporting-members`), unsupported cantilever overhang (`ltr-unsupported-cantilever`), concave L-slab, self-intersecting bowtie region (`ltr-invalid-region`), and invalid material density (`ltr-self-weight-invalid-density`).
6. **Double-Counting & Exclusivity:** Independent overlapping regional loads permitted; duplicate `sourceActionId` or duplicate surface self-weight in same load case blocked (`LTR-007`); simultaneous `equivalentMemberLoads` + `femDescriptor` active flag blocked (`ltr-fem-member-exclusivity-conflict`).
7. **Adversarial Moment Check:** Verified `verifyLoadConservation` catches an imbalanced moment even when total force matches identically (`forcePassed: true`, `momentPassed: false`, `status: "failed"`).
8. **Transactions, Caching, Cancellation & Persistence:** Full Command Bus Undo/Redo, incremental cache hit/miss verification, `AbortController` cooperative cancellation, `*.aks.json` serialization round-trip, and 75-rule Validation Engine + Readiness Gate (`solverReady: false`).
