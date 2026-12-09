# AKS V0.3.4 — Independent Mathematical Verification

- **Oracle implementation:** Independent Python `3.15.2` script (`decimal.Decimal` at 50 significant digits + 5-point Gauss-Legendre numerical quadrature on $[a, b]$). Zero code shared with the AKS TypeScript engine.
- **Environment note:** Local Python `3.15.2` does not have third-party `numpy` installed; 50-digit `decimal.Decimal` + 5-point Gauss-Legendre quadrature provides strictly higher precision than IEEE-754 float64 NumPy and exposes float64 rounding behavior directly.
- **Precision standard:** Relative error $\varepsilon_{\text{rel}} = \|x_{\text{AKS}} - x_{\text{oracle}}\| / \|x_{\text{oracle}}\|$ targeting $\le 10^{-14}$ for well-conditioned formulas (and analytically bounded conditioning near singularities).

---

## 1. V0.3.3 Post-Fix Independent Mathematical Oracles

### 1.1 Composed Section Rotation & Reflection (`FIX-M01`)
- **Formula:** For polygon vertices $P$ of an asymmetric L-section transformed by intrinsic placement rotation $R(\alpha)$, reflection $S = \mathrm{diag}(-1, 1)$, and occurrence rotation $R(\beta)$, the transformed polygon is $P' = R(\beta) S R(\alpha) P = R(\beta - \alpha) S P$. Second moments of area are integrated directly over $P'$ via Green's theorem:
  $$A = \frac{1}{2}\sum (y_i z_{i+1} - y_{i+1} z_i), \quad I_{yy} = \frac{1}{12}\sum (z_i^2 + z_i z_{i+1} + z_{i+1}^2)(y_i z_{i+1} - y_{i+1} z_i)$$
  $$I_{zz} = \frac{1}{12}\sum (y_i^2 + y_i y_{i+1} + y_{i+1}^2)(y_i z_{i+1} - y_{i+1} z_i), \quad I_{yz} = \frac{1}{24}\sum (y_i z_{i+1} + 2 y_i z_i + 2 y_{i+1} z_{i+1} + y_{i+1} z_i)(y_i z_{i+1} - y_{i+1} z_i)$$
- **Test case:** Asymmetric L-section with $\alpha = \pi/6$, mirrored (`S`), $\beta = \pi/4$.
- **Results:**
  - `EIy` relative error: `1.52e-16`
  - `EIz` relative error: `6.66e-16`
  - `EIyz` relative error: `1.64e-15`
  - `placement90 === occurrence90`: `true`

### 1.2 Symmetry Zeroing vs Physically Small Coupled Bending (`FIX-M04`)
- **Hypothesis:** Doubly symmetric I-section at $0^\circ$ and $90^\circ$ must yield exact `0` (`Object.is(..., 0)`), while at $0.5^\circ$ must preserve non-zero coupled bending stiffness $EI_{yz}$.
- **Results:**
  - $0^\circ$: `Object.is(EIyz, 0) === true`
  - $90^\circ$: `Object.is(EIyz, 0) === true`
  - $0.5^\circ$: `EIyz = -150168.8444 N·m²` (preserved, not truncated)

### 1.3 All Six Isotropic Elastic Pairs & Near-Incompressibility (`FIX-M06`)
- **Formulas:** $G = \frac{E}{2(1+\nu)}$, $K = \frac{E}{3(1-2\nu)}$, $\lambda = \frac{E\nu}{(1+\nu)(1-2\nu)}$, inverted across all $\binom{4}{2} = 6$ pairs from $\{E, G, K, \nu\}$ over domain $E > 0, G > 0, K > 0, -1 < \nu < 0.5$.
- **50-digit Decimal oracle comparison (nominal steel $E = 210\,\text{GPa}, \nu = 0.3$):**

| Input Pair | Status | $E$ rel err | $\nu$ rel err | $G$ rel err | $K$ rel err | $\lambda$ rel err |
|---|---|---|---|---|---|---|
| `(E, ν)` | `valid` | `0.0` | `0.0` | `0.0` | `1.92e-16` | `2.92e-16` |
| `(E, G)` | `valid` | `0.0` | `0.0` | `0.0` | `0.0` | `2.92e-16` |
| `(G, ν)` | `valid` | `0.0` | `0.0` | `0.0` | `1.92e-16` | `2.92e-16` |
| `(K, G)` | `valid` | `0.0` | `0.0` | `0.0` | `1.92e-16` | `2.92e-16` |
| `(E, K)` | `valid` | `0.0` | `0.0` | `0.0` | `1.92e-16` | `2.92e-16` |
| `(K, ν)` | `valid` | `0.0` | `0.0` | `0.0` | `1.92e-16` | `2.92e-16` |

- **Near-incompressible `(E, G)` at $\nu = 0.5 - 10^{-9}$:** Condition number of $3G - E$ scales as $O(1/(1-2\nu)) \approx 5 \times 10^8$; Sterbenz-exact subtraction produces `K_rel_err = 1.19e-7` (matching theoretical float64 conditioning bound $\kappa \cdot u \approx 1.1 \times 10^{-7}$).
- **Redundant 2% mismatch:** Correctly flagged `status: "inconsistent"`.

---

## 2. V0.3.4 Independent Mathematical Oracles

| Case | Mathematical Formula & Domain | Units | Independent Oracle | AKS Output | Rel Error |
|---|---|---|---|---|---|
| **Self-Weight** ($\rho=7850$, $A=0.02$, $L=3$, $g_z=-9.80665$, $f=1$) | $m' = \rho A$, $m = m' L$, $q_z = m' g_z f$, $F_z = q_z L$ | $\text{kg/m}$, $\text{kg}$, $\text{N/m}$, $\text{N}$ | $m'=157$, $m=471$, $q_z=-1539.64405$, $F_z=-4618.93215$ | $m'=157.00000000000003$, $m=471.0000000000001$, $q_z=-1539.64405$, $F_z=-4618.932150000001$ | $m$: `2.41e-16`, $q_z$: `0.0`, $F_z$: `1.97e-16` |
| **Projected Load 60°** ($L=6$, $\theta=60^\circ$, $q_{\text{proj}}=-10\,\text{kN/m}$ on horizontal projection $\mathbf{d}=\hat{\mathbf{z}}$) | $J_p = \|\mathbf{t} \times \hat{\mathbf{z}}\| = \cos 60^\circ = 0.5$; $F_z = q_{\text{proj}} J_p L$; $M_y = -x_c F_z$ | $\text{N}$, $\text{N·m}$ | $F_z = -30000$, $M_y = +45000$ | Exact match to 15+ digits | $F$: `3.64e-16`, $M$: `6.47e-16` |
| **3D Oblique Partial Trapezoid** (5-pt Gauss-Legendre) | $\mathbf{F} = \int_a^b \mathbf{q}(s)\,ds$, $\mathbf{M}_O = \int_a^b \mathbf{r}(s) \times \mathbf{q}(s)\,ds$ | $\text{N}$, $\text{N·m}$ | 5-pt Gauss-Legendre (exact for degree $\le 9$ polynomials) | Exact match | $F$: `2.09e-16`, $M$: `9.79e-17` |
| **Zero-Force / Non-Zero-Moment Couple** (antisymmetric linear load, 5-pt Gauss-Legendre) | $\mathbf{F} = \mathbf{0}$, $\mathbf{M}_O = \int_a^b \mathbf{r}(s) \times \mathbf{q}(s)\,ds \neq \mathbf{0}$ | $\text{N}$, $\text{N·m}$ | $\|\mathbf{F}\| = 0$, $\mathbf{M}_O = [-30169.88933, +22627.41700, 0]$ | $\|\mathbf{F}\| = 0.0$, $\mathbf{M}_O$ matches | $\|\mathbf{F}\|$: `0.0` abs, $M$: `2.16e-16` |
| **Thermal Uniform & Gradient** ($L=6$, $\alpha=12\times 10^{-6}$, $\Delta T = 30\,\text{K}$, $\Delta T_z = 20\,\text{K}$) | $\varepsilon = \alpha \Delta T$, $\Delta L = \varepsilon L$, $\kappa_y = \alpha \Delta T_z / h_z$ | `1`, `m`, `1/m` | $\varepsilon = 3.6\times 10^{-4}$, $\Delta L = 2.16\times 10^{-3}$ | Exact match | $\varepsilon$: `0.0`, $\Delta L$: `0.0`, $\kappa_y$: `1.81e-16` |
| **Thermal on Rotated + Reflected L-Section** | Bounds $h_y, h_z$ computed from transformed polygon $R(\beta) S R(\alpha) P$ | `1/m` | Independent transformed polygon bounding depth | Exact match | $\kappa_y$: `0.0`, $\kappa_z$: `0.0` |
| **Collinear / Eccentric / Overlapping Offsets** | $L_{\text{clear}} = L - d_{\text{start}} - d_{\text{end}}$ (only when collinear & $L_{\text{clear}} > 0$) | `m` | Collinear $5.5\,\text{m}$; eccentric blocked; overlap blocked | `5.5 m`; eccentric blocked (`true`); overlap blocked (`true`) | `0.0` |
| **Neumaier Compensated Sum** | `[1e15, +1, -1e15]` | `N` | `1.0` | `1.0` (`true`) | `0.0` |

---

## 3. Edge-Case Findings Triggered by Independent Probing & Fixed in Phase C (`FIX-L04`)

1. **Near-parallel oblique projected load:** When $\mathbf{t}$ and $\mathbf{d}$ are parallel up to float64 rounding ($\|\mathbf{t} \times \mathbf{d}\| \sim 10^{-16}$), pre-fix code accepted non-zero $J_p$. Post-`FIX-L04`, `projection <= 1e-8` snaps cleanly to `0` and emits `load-zero-projection`.
2. **Zero-density idealized member vs zero gravity vector:** Pre-fix `massKg <= 0` rejected $\rho = 0$ while allowing $\mathbf{g} = \mathbf{0}$. Post-`FIX-L04`, $\rho = 0$ produces valid zero self-weight (`[0, 0, 0]`) while $\|\mathbf{g}\| = 0$ is blocked.
3. **Anisotropic / orthotropic thermal guard:** Pre-fix `loads/query.ts` evaluated isotropic $\varepsilon = \alpha \Delta T$ on orthotropic `timber`. Post-`FIX-L04`, anisotropic/orthotropic/composite materials are explicitly blocked from scalar isotropic thermal evaluation with diagnostic `load-thermal-material`.
