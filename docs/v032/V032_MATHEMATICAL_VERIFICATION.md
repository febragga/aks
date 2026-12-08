# AKS V0.3.2 — Independent Mathematical Verification

- **Product:** AKS — Architecture, Knowledge & Structures (`aks@0.3.2`)
- **Methodology:** Every verification case below compares the live output of `inspectDxf` → `reconstructDxfSection` → `buildCustomSectionFromDxf` → `evaluateSection` → `sectionPrism` against **independently derived closed-form analytical formulas** (rectangle decomposition, Steiner's parallel-axis theorem, circular-segment formulas, 2×2 symmetric inertia tensor diagonalization, and divergence-theorem signed mesh volume). No oracle value is taken from the engine itself.
- **Probe Execution Environment:** Node.js `v22.14.0` (`--experimental-strip-types`), IEEE-754 double precision (`binary64`).

> [!IMPORTANT]
> This verification evaluates geometric and numerical accuracy of section property computations only. It does **not** certify AKS for professional structural analysis or design.

---

## 1. Plane Orientation & OCS/WCS Invariance (`M1` — Asymmetric L-Section)

### Analytical Oracle (`100 × 150 × 10 mm`, flange bottom-right `+Y`, web left `+Z`)
Decomposed into two axis-aligned rectangles in SI meters:
- Web: $b_1 = 0.01\text{ m}, h_1 = 0.15\text{ m}, A_1 = 1.5 \times 10^{-3}\text{ m}^2, (y_1, z_1) = (0.005, 0.075)\text{ m}$
- Flange: $b_2 = 0.09\text{ m}, h_2 = 0.01\text{ m}, A_2 = 0.9 \times 10^{-3}\text{ m}^2, (y_2, z_2) = (0.055, 0.005)\text{ m}$

Exact analytical values:
- $A = 2.400000 \times 10^{-3}\text{ m}^2$
- $y_c = 0.023750\text{ m}$, $z_c = 0.048750\text{ m}$
- $I_y = 5.576250 \times 10^{-6}\text{ m}^4$, $I_z = 2.026250 \times 10^{-6}\text{ m}^4$, $I_{yz} = -1.968750 \times 10^{-6}\text{ m}^4$
- $I_{\max} = 6.4520237668 \times 10^{-6}\text{ m}^4$, $I_{\min} = 1.1504762332 \times 10^{-6}\text{ m}^4$, $\theta = +23.981290455^\circ$
- $W_y^+ = 5.5074074 \times 10^{-5}\text{ m}^3$, $W_y^- = 1.1438462 \times 10^{-4}\text{ m}^3$
- $W_z^+ = 2.6573770 \times 10^{-5}\text{ m}^3$, $W_z^- = 8.5315789 \times 10^{-5}\text{ m}^3$

### Observed Engine Results Across Planes

| Plane / Representation | `yAxisWcs`, `zAxisWcs` | $A$ ($\text{m}^2$) | $I_{yz}$ ($\text{m}^4$) | $\theta$ ($^\circ$) | $W_z^+$ ($\text{m}^3$) | $W_z^-$ ($\text{m}^3$) | Verdict |
|---|---|---:|---:|---:|---:|---:|---|
| **Analytical Oracle** | — | `2.40000e-3` | `-1.96875e-6` | `+23.98129°` | `2.65738e-5` | `8.53158e-5` | Reference |
| **XY** (`normal = (0,0,+1)`) | `(1,0,0)`, `(0,1,0)` | `2.40000e-3` | `-1.96875e-6` | `+23.98129°` | `2.65738e-5` | `8.53158e-5` | **PASS** (`relErr < 1e-15`) |
| **YZ** (`normal = (+1,0,0)`) | `(0,1,0)`, `(0,0,1)` | `2.40000e-3` | `-1.96875e-6` | `+23.98129°` | `2.65738e-5` | `8.53158e-5` | **PASS** (`relErr < 1e-15`) |
| **XZ OCS** (`normal = (0,-1,0)`, `elev = 500`) | **`(-1,0,0)`**, `(0,0,1)` | `2.40000e-3` | **`+1.96875e-6`** | **`-23.98129°`** | **`8.53158e-5`** | **`2.65738e-5`** | **FAIL (`REV-02`: SILENT MIRROR)** |
| **XZ `LINE`s** (`y = -500 mm`) | **`(-1,0,0)`**, `(0,0,1)` | `2.40000e-3` | **`+1.96875e-6`** | **`-23.98129°`** | **`8.53158e-5`** | **`2.65738e-5`** | **FAIL (`REV-02`: SILENT MIRROR)** |
| **3D Inclined** (`Rx 37°, Ry 22°`) | Isometry | `relErr = 1.81e-16` | $I_{\max}$ `5.25e-16` | $I_{\min}$ `9.20e-16` | `planarDev = 1.04e-17 m` | — | **PASS** (invariants exact) |

**Diagnosis (`REV-02`):** In `dxf-geometry.ts:38-43`, `canonicalNormal([0, -1, 0])` negates the normal to `[0, +1, 0]`, causing `arbitraryAxes([0, +1, 0])` to produce `a = (-1, 0, 0)` instead of `(+1, 0, 0)`. This reflects the profile across the $z$-axis, flipping $I_{yz} \mapsto -I_{yz}$, $\theta \mapsto -\theta$, and swapping $W_z^+ \leftrightarrow W_z^-$ (**3.21× wrong section modulus**).

---

## 2. Complex Non-Convex Asymmetric Hollow Section Under Remote Translation & Rotation (`M2`)

### Geometry & Analytical Oracle
- Outer box: `300 × 500 mm` ($[0, 0.30] \times [0, 0.50]\text{ m}$)
- Rectangular void 1: `80 × 140 mm` at $[0.04, 0.12] \times [0.06, 0.20]\text{ m}$ (center $(0.08, 0.13)\text{ m}$)
- Circular void 2: $R = 45\text{ mm}$ centered at $(0.21, 0.35)\text{ m}$
- Tested both in canonical position AND after rigid rotation by **`37°`** followed by translation to **`(+500,000, -300,000) mm`** (`+500 m, -300 m`).

| Property | Analytical Oracle | Base Relative Error | Rotated 37° & Translated `(500 m, -300 m)` Rel. Error | Notes |
|---|---:|---:|---:|---|
| $A$ | `0.13243827488 m²` | `6.30e-6` | `6.30e-6` | Bounded by circular hole chord tessellation |
| $I_y$ | `2.8748057486e-3 m⁴` | `2.89e-6` | — | Centroidal |
| $I_z$ | `1.0368018110e-3 m⁴` | `3.43e-6` | — | Centroidal |
| $I_{yz}$ | `-1.3440045815e-4 m⁴` | `3.35e-5` | — | Exact sign |
| $I_{\max}$ | `2.8845815260e-3 m⁴` | `2.65e-6` | `2.65e-6` | Rotation/translation invariant |
| $I_{\min}$ | `1.0270260336e-3 m⁴` | `4.12e-6` | `4.12e-6` | Rotation/translation invariant |
| $I_p = I_y + I_z$ | `3.9116075596e-3 m⁴` | `3.03e-6` | `3.03e-6` | Trace error `0` |
| $\theta$ | `4.16015058°` | `|\Delta\theta| = 0.000148°` | — | Diagonalization residual `I12 = 1.63e-19` |
| $\det(I) = I_y I_z - I_{yz}^2$ | `Imax * Imin` | `0` | `0` | Exact eigenvalue product |
| $J$ (Saint-Venant torsion) | Unavailable | `null` | `null` | Properly marked `unavailable` |

**Result:** **PASS.** Anchor-shifted Kahan integration and inertia tensor diagonalization remain numerically rock-solid even at `500 km`-scale mm coordinates with mixed polygonal + circular voids.

---

## 3. Origin-Referenced Properties vs CAD Origin (`M3` — `REV-03`)

Tested on Codex's own `demos["hollow-section.dxf"]`: doubly-symmetric box `100 × 200 mm` outer (`[-50..50, -100..100]`) with `90 × 190 mm` void (`[-45..45, -95..95]`), **centered exactly at the CAD origin `(0, 0)`**, where `originWcsM = [-0.05, -0.10, 0]` and `plane.originalOrigin = [+0.05, +0.10]`.

| Property | True Value w.r.t. CAD Origin `(0, 0)` | Reported (Default) | Reported (`useCadOrigin: true`) | Ratio / Discrepancy |
|---|---:|---:|---:|---|
| $y_c$ | `0.000000 m` | **`+0.050000 m`** | **`+0.050000 m`** | Offset by `-originWcsM[0]` |
| $z_c$ | `0.000000 m` | **`+0.100000 m`** | **`+0.100000 m`** | Offset by `-originWcsM[1]` |
| $I_y$ (centroidal) | `1.522417e-5 m⁴` | `1.522417e-5 m⁴` | `1.522417e-5 m⁴` | Exact |
| $I_z$ (centroidal) | `5.124167e-6 m⁴` | `5.124167e-6 m⁴` | `5.124167e-6 m⁴` | Exact |
| $I_{y,O}$ | `1.522417e-5 m⁴` | **`4.422417e-5 m⁴`** | **`4.422417e-5 m⁴`** | **`2.905×` WRONG** |
| $I_{z,O}$ | `5.124167e-6 m⁴` | **`1.237417e-5 m⁴`** | **`1.237417e-5 m⁴`** | **`2.415×` WRONG** |
| $I_{yz,O}$ | `0.000000 m⁴` | **`+1.450000e-5 m⁴`** | **`+1.450000e-5 m⁴`** | **Spurious non-zero** |

Similarly, a rectangle shifted to `[100..300, 200..600] mm` (CAD centroid `(0.20, 0.40) m`) reports `yc = 0.10 m, zc = 0.20 m` (centroid relative to bottom-left corner `originWcsM = [0.10, 0.20, 0]`).

**Result:** **FAIL (`REV-03`).**

---

## 4. Shallow Bulge & Large-Radius Arc Tolerance Blow-up (`M4` — `REV-01`)

Tested on a `200 × 400 mm` closed `LWPOLYLINE` with a single edge carrying tiny bulge $b$ (and on an `ARC` with $R = 1000\text{ m}$, chord $0.2\text{ m}$):

| Case | True Profile Diagonal | Computed `sizeM` | `coincidenceToleranceM` | `planarityToleranceM` | Outcome |
|---|---:|---:|---:|---:|---|
| `bulge = 1e-4` | `0.447 m` | `500.00 m` | `5.00e-8 m` | `5.00e-6 m` | Inflated `1,118×` |
| `bulge = 1e-6` | `0.447 m` | `50,000.0 m` | `5.00e-6 m` | `5.00e-4 m` (`0.5 mm`) | Inflated `111,803×` |
| `bulge = 1e-9` | `0.447 m` | `50,000,000 m` | **`0.005 m` (`5 mm`)** | **`0.500 m` (`500 mm`)** | **Catastrophic tolerance blow-up** |
| `bulge = 1e-12` | `0.447 m` | `5.0e10 m` | **`5.0 m`** | **`500 m`** | **FAIL: entire profile collapses (`degenerate-contour`)** |
| `ARC R = 1000 m` | `0.447 m` | `1,000.0 m` | `1.00e-7 m` | `1.00e-5 m` | Inflated `2,236×` |
| **`bulge = 1e-9` + hole at `z = 400 mm`** | `0.447 m` | `50,000,000 m` | `0.005 m` | `0.500 m` | **FAIL: `ok: true` (`planarDeviationM = 0.400 m` silently passes!)** |
| **`bulge = 1e-9` + `4 mm` open gap (`gapTol = 0`, `applyRepairs = false`)** | `0.447 m` | `50,000,000 m` | `0.005 m` | `0.500 m` | **FAIL: `ok: true` (`maxCoincidenceShiftM = 0.004 m`, `repairs = 0` — silent snap!)** |

**Result:** **FAIL (`REV-01`).**

---

## 5. Bulge Mathematics Across All 4 Quadrants & Inverted OCS (`M5`, `M6`)

Analytical circular-segment area for chord $L = 0.20\text{ m}$ and bulge $b$:
$$\theta = 4 \arctan|b|, \quad R = \frac{L(|b| + 1/|b|)}{4}, \quad A_{\text{seg}} = \frac{1}{2} R^2 (\theta - \sin\theta)$$

| Case | Bulge $b$ | Analytical Area ($\text{m}^2$) | Engine Area ($\text{m}^2$) | Relative Error | Verdict |
|---|---:|---:|---:|---:|---|
| Rect + minor CCW outward bulge | `+0.5` | `0.0869889878` | `0.0869870811` | `2.19e-5` | **PASS** |
| Rect + CCW semicircle bulge | `+1.0` | `0.0957079633` | `0.0957059035` | `2.15e-5` | **PASS** |
| Rect + minor CW inward bulge | `-0.5` | `0.0730110122` | `0.0730129189` | `2.61e-5` | **PASS** |
| Rect + CW semicircle bulge | `-1.0` | `0.0642920367` | `0.0642940965` | `3.20e-5` | **PASS** |
| Reflex CCW major arc (`253.74°`) + chord | `+2.0` | `0.0420983974` | `0.0420938095` | `1.09e-4` | **PASS** |
| Reflex CW major arc (`-253.74°`) + chord | `-2.0` | `0.0420983974` | `0.0420938095` | `1.09e-4` | **PASS** |
| Opposite OCS normals `(0,0,+1)` outer + `(0,0,-1)` off-center hole | `0` | `0.0740000000` | `0.0740000000` | `1.88e-16` | **PASS** |
| Inverted OCS `(0,0,-1)` circle via bulges `[1, 1]` | `+1.0` | `0.0314159265` | `0.0314118070` | `1.31e-4` | **PASS** |

**Result:** **PASS.** All bulge quadrants (including reflex $|b| > 1$) and mixed opposite-normal OCS conversions match exact formulas within chord tolerance.

---

## 6. R12 Legacy `POLYLINE` Z-Coordinate Handling (`M7` — `REV-04`)

| Case | Input Geometry | Expected | Observed | Verdict |
|---|---|---|---|---|
| Non-coplanar 2D `POLYLINE` | Header `30=0`, 3 vertices at `z=0`, 1 vertex at `z=50 mm` | Reject (`non-coplanar`, `planarDev > 0.01 m`) | **`ok: true`, `planarDeviationM = 0`, `area = 0.08 m²`** | **FAIL (`REV-04`: SILENT FLATTENING)** |
| Coplanar elevated R12 `POLYLINE` + `LINE` | Header omits `30`, all `VERTEX` at `30=500 mm`, inner `LINE`s at `z=500 mm` | Valid hollow section (`A = 0.06 m²`, `planarDev = 0`) | **`ok: false`, `non-coplanar` (`planarDeviationM = 0.5 m`)** | **FAIL (`REV-04`: FALSE REJECTION)** |

---

## 7. Topology, Tessellation Stress, 3D Prism Volume & Persistence (`M8`, `M9`, `M10`)

| Probe | Expected | Observed | Verdict |
|---|---|---|---|
| Hairpin fold-back (`1e-8 mm` at `(100,0)`) | Reject | Rejected (`touching-contours`) | **PASS** |
| Vertex-touching hole | Reject | Rejected (`touching-contours`) | **PASS** |
| Two holes touching on shared edge | Reject | Rejected (`branching-vertex`) | **PASS** |
| 3-way ambiguous gap | Reject | Rejected (`ambiguous-endpoint`) | **PASS** |
| Depth-3 nesting (`400 → 300 → 200 → 100 mm`) | Blocked until region selected; `R0 = 0.07 m²`, `R1 = 0.03 m²` | `regions = 2`, `R0 = 0.070000`, `R1 = 0.030000` | **PASS** |
| Out-of-bounds `regionIndex = 5` | Blocked | Blocked (`disconnected-regions`) | **PASS** |
| Bolt plate with 37 circular holes (`R = 5 mm`) | Valid (`37` holes) | **`ok: false`, `8,292` segments (`vertex-limit-exceeded`)** | **FAIL (`REV-05`)** |
| `sectionPrism` off-center `[100..200, 50..250] mm`, centroid insertion | `vol = 0.02 m³`, `y ∈ [-0.05, 0.05]`, `z ∈ [-0.10, 0.10]` | `vol = 0.020000`, `y ∈ [-0.05, 0.05]`, `z ∈ [-0.10, 0.10]` | **PASS** |
| `sectionPrism` with `useCadOrigin: true` | `vol = 0.02 m³`, `y ∈ [0.10, 0.20]`, `z ∈ [0.05, 0.25]` | `vol = 0.020000`, `y ∈ [0.10, 0.20]`, `z ∈ [0.05, 0.25]` | **PASS** |
| `sectionPrism` with `useCadOrigin: true, reflected: true` | `vol = 0.02 m³`, `y ∈ [-0.20, -0.10]`, `z ∈ [0.05, 0.25]` | `vol = 0.020000`, `y ∈ [-0.20, -0.10]`, `z ∈ [0.05, 0.25]` | **PASS** |
| `serializeStructuralProject` round-trip + `isSectionDocument` + Undo/Redo | Byte-exact JSON, exact project restore | All `true` | **PASS** |

---

## 8. Post-Fix Re-Verification Summary (`REV-01`–`REV-07` Resolved)

Re-running the exact same independent probe scripts (`v032-adversarial-audit.mjs` and `v032-adversarial-audit-2.mjs`) after fixing `REV-01` through `REV-07` confirmed every failed probe now matches its analytical oracle:

| Probe | Defect | Pre-Fix Result | Post-Fix Result | Status |
|---|---|---|---|---|
| `M1` XZ OCS (`normal = (0,-1,0)`) & XZ `LINE`s | `REV-02` | `yAxis = [-1,0,0]`, `Iyz = +1.96875e-6`, `θ = -23.981°`, `Wz±` swapped | `yAxis = [+1,0,0]`, `Iyz = -1.96875e-6`, `θ = +23.98129°`, `Wz+ = 2.65738e-5`, `Wz- = 8.53158e-5` | **PASS** |
| `M3` Centered `hollow-section.dxf` | `REV-03` | `yc = 0.05`, `zc = 0.10`, `Iy,O = 4.422e-5` (`2.90×`), `Iyz,O = +1.45e-5` | `yc = 2.08e-17` (`0`), `zc = 4.16e-17` (`0`), `Iy,O = 1.52242e-5 === Iy`, `Iz,O = 5.12417e-6 === Iz`, `Iyz,O = -1.55e-21` (`0`) | **PASS** |
| `M3` Shifted rect `[100..300, 200..600] mm` | `REV-03` | Reported `[0.10, 0.20]` m | Reported `[0.20, 0.40]` m (exact CAD centroid) | **PASS** |
| `M4` `bulge = 1e-9` + hole at `z = 400 mm` | `REV-01` | `ok: true` (`planarityTol = 0.5 m`) | `ok: false`, `non-coplanar` (`planarDev = 0.4 m`, `planarityTol = 5.61e-9 m`) | **PASS** |
| `M4` `bulge = 1e-9` + `4 mm` open gap (`applyRepairs = false`) | `REV-01` | `ok: true` (`coincidenceTol = 5 mm`, silent snap) | `ok: false`, `open-contour` (`coincidenceTol = 4.47e-11 m`, `maxShift = 0`) | **PASS** |
| `M4` `bulge = 1e-12` & `ARC R = 1000 m` | `REV-01` | `bulge = 1e-12` collapsed; `ARC` `sizeM = 1000 m` | Both `ok: true`, `sizeM = 0.447214 m`, `area = 0.08 m²` | **PASS** |
| `M7` R12 `POLYLINE` non-coplanar `VERTEX` (`z = 50 mm`) | `REV-04` | Silently flattened (`planarDev = 0`) | `ok: false`, `non-coplanar` (`planarDev = 0.05 m`) | **PASS** |
| `M7` R12 `POLYLINE` elevated `VERTEX` (`z = 500 mm`) + `LINE` | `REV-04` | Falsely rejected (`planarDev = 0.5 m`) | `ok: true`, `planarDev = 0`, `area = 0.06 m²` | **PASS** |
| `M8` 37-hole bolt plate (`R = 5 mm`) | `REV-05` | Failed (`8,292` segments, `vertex-limit-exceeded`) | `ok: true`, `3,112` segments, area error `< 0.1%` | **PASS** |
| `M8` `ansi_1252`, `-3`, no `90`, dup-bulge, `ARC 0→360°` | `REV-06`, `REV-07` | All 5 failed | All 5 `ok: true` (`ARC 0→360°` area error `1.31e-4`) | **PASS** |
