# AKS V0.3.3 — Mathematical Specification (Linear Isotropic Material Engine)

All calculations operate exclusively in **SI double precision (`binary64`)**. Presentation units (`MPa`, `GPa`, `kN/m³`, `10⁻⁶/°C`) exist solely in the UI formatting layer.

---

## 1. Linear Isotropic Elasticity Relations

For a homogeneous, linear-elastic isotropic continuum, any **two** independent elastic constants uniquely determine the remaining two. In V0.3.3, the primary pair is $(E, \nu)$ or $(E, G)$ (with optional validation against $K$ if declared).

### 1.1 Fundamental Closed-Form Equations

1. **Shear modulus $G$ from $(E, \nu)$:**
   $$G = \frac{E}{2(1 + \nu)}$$
2. **Bulk modulus $K$ from $(E, \nu)$:**
   $$K = \frac{E}{3(1 - 2\nu)}$$
3. **Poisson's ratio $\nu$ from $(E, G)$:**
   $$\nu = \frac{E}{2G} - 1$$
4. **Longitudinal modulus $E$ from $(G, \nu)$:**
   $$E = 2G(1 + \nu)$$
5. **Bulk modulus $K$ from $(E, G)$:**
   $$K = \frac{EG}{3(3G - E)} \quad \text{valid for } 3G > E \iff \nu < 0.5$$
6. **From $(K, G)$ (secondary fallback if both declared without $E, \nu$):**
   $$E = \frac{9KG}{3K + G}, \qquad \nu = \frac{3K - 2G}{2(3K + G)}$$

### 1.2 Thermodynamic Stability Domain (Mandatory Guards)

For positive-definite strain energy density in 3D isotropic linear elasticity:
- $E > 0$ (finite)
- $G > 0$ (finite)
- $K > 0$ (finite)
- **$-1 < \nu < 0.5$** (strictly!)

**Diagnostic classification:**
- **Error (`invalid-material-properties`):**
  - Any declared modulus ($E, G, K$) $\le 0$ or non-finite.
  - $\nu \le -1$ or $\nu \ge 0.5$ or non-finite (including $\nu = 0.5$ where $K \to \infty$!).
  - $\rho \le 0$ or $\gamma \le 0$ when declared.
  - Any strength ($f_c, f_t, f_y, f_u$) $\le 0$ when declared, or $f_u < f_y$ when both are declared.
  - $3G \le E$ when only $(E, G)$ are declared (implies $\nu \ge 0.5$, thermodynamically invalid).
- **Warning (`unusual-material-range`):**
  - Auxetic range $-1 < \nu < 0$ (physically valid for foams/metamaterials, unusual for standard civil materials).
  - Near-incompressible range $0.49 \le \nu < 0.5$ (warns of volumetric locking risk in future FEM).
  - Negative thermal expansion $\alpha_T < 0$ (physically possible for specialized ceramics/CFRP, unusual in civil structures).

---

## 2. Over-Constrained Elastic Constants Consistency Check

Real structural codes and IFC files frequently declare **all three** $(E, G, \nu)$ with code-rounded values!
- **Real example (ABNT NBR 8800:2024):** $E = 200\,000\text{ MPa}$, $\nu = 0.30$, $G = 77\,000\text{ MPa}$.
  Exact isotropic $G_{\text{iso}} = \frac{200\,000}{2(1 + 0.30)} = 76\,923.077\text{ MPa}$.
  Relative discrepancy:
  $$\delta_G = \frac{|G_{\text{decl}} - G_{\text{iso}}|}{G_{\text{iso}}} = \frac{76.923}{76\,923.077} \approx 0.00100 = 0.10\%$$
- **Real example (EN 1993-1-1):** $E = 210\,000\text{ MPa}$, $\nu = 0.30$, $G = 81\,000\text{ MPa}$.
  $G_{\text{iso}} = 80\,769.231\text{ MPa} \implies \delta_G \approx 0.286\%$.

### AKS Policy for Declared $(E, G, \nu)$ (and optional $K$)
1. Compute $\delta_G = \frac{|G_{\text{decl}} - G_{\text{iso}}|}{G_{\text{iso}}}$ (and $\delta_K = \frac{|K_{\text{decl}} - K_{\text{iso}}|}{K_{\text{iso}}}$ if $K$ is declared).
2. **Never silently overwrite** the user's or IFC's declared $G$! Keep declared $G$ with `method: "user-declared"` / `"ifc-declared"` and report exact discrepancy $\delta_G$:
   - $\delta_G \le 0.005$ (`0.5%`): **Consistent** (no error; info note if $\delta_G > 10^{-6}$ noting code rounding).
   - $0.005 < \delta_G \le 0.05$ (`0.5%–5%`): **Warning (`inconsistent-material-constants`)** reporting declared $G$, isotropic $G_{\text{iso}}$, and $\delta_G$.
   - $\delta_G > 0.05$ (`> 5%`): **Error (`inconsistent-material-constants`)** blocking `linearIsotropicReady` until the user reconciles $(E, G, \nu)$ or explicitly resets $G$ to derived.

---

## 3. Mass Density & Specific Weight

- Standard gravitational acceleration (ISO 80000-3 / CGPM):
  $$g_0 = 9.80665\text{ m/s}^2$$
- **Derivation rules:**
  1. If $\rho$ (`densityKgM3`) is declared and $\gamma$ (`unitWeightNPerM3`) is absent:
     $$\gamma = \rho \cdot g_0 \quad [\text{N/m}^3], \qquad \text{method} = \text{"derived-weight"}$$
  2. If $\gamma$ is declared and $\rho$ is absent:
     $$\rho = \frac{\gamma}{g_0} \quad [\text{kg/m}^3], \qquad \text{method} = \text{"derived-weight"}$$
  3. If both $\rho$ and $\gamma$ are declared: validate $|\gamma - \rho g_0| / (\rho g_0) \le 0.01$ (`1%`, accommodating engineering rounding such as $2500\text{ kg/m}^3 \leftrightarrow 25\text{ kN/m}^3$, which differs by $1.97\%$! **Therefore:** allow up to `2.5%` with an `info` note for standard $g \approx 10\text{ m/s}^2$ rounding, warn at `2.5%–5%`, error `> 5%`!).
     - *Note:* Checking $2500 \times 9.80665 = 24\,516.625\text{ N/m}^3$ vs $25\,000\text{ N/m}^3 \implies 1.97\%$ difference! Using `2.5%` prevents false warnings on standard Brazilian concrete `2500 kg/m³` / `25 kN/m³` data!

---

## 4. Section–Material Coupled Stiffness & Linear Mass (Read-Only Derived Summary)

When a member has both a valid evaluated `SectionEvaluation` (`A, I_y, I_z, I_{yz}, J`) and a valid `MaterialEvaluation` (`E, G, \rho, \gamma`), `evaluateMemberStiffness(sectionEval, materialEval)` computes:

| Quantity | Formula | SI Unit | Availability Condition |
|---|---|---|---|
| Axial stiffness $EA$ | $E \cdot A$ | $\text{N}$ | `E !== null && A !== null` |
| Bending stiffness $EI_y$ | $E \cdot I_y$ | $\text{N}\cdot\text{m}^2$ | `E !== null && Iy !== null` |
| Bending stiffness $EI_z$ | $E \cdot I_z$ | $\text{N}\cdot\text{m}^2$ | `E !== null && Iz !== null` |
| Product bending term $EI_{yz}$ | $E \cdot I_{yz}$ | $\text{N}\cdot\text{m}^2$ | `E !== null && Iyz !== null` (preserved without dropping asymmetry!) |
| Principal bending $EI_{\max}, EI_{\min}$ | $E \cdot I_{\max},\ E \cdot I_{\min}$ | $\text{N}\cdot\text{m}^2$ | `E !== null && major !== null` |
| Torsional stiffness $GJ$ | $G \cdot J$ | $\text{N}\cdot\text{m}^2$ | **`G !== null && J !== null`** — strictly `null` (`unavailable`) for DXF and non-verified section families! |
| Linear mass $m'$ | $\rho \cdot A$ | $\text{kg/m}$ | `density !== null && A !== null` |
| Linear self-weight $w'$ | $\gamma \cdot A$ | $\text{N/m}$ | `unitWeight !== null && A !== null` |

---

## 5. Stress–Strain Diagram Mathematical Contract

The UI stress–strain chart (`material-chart.tsx`) must strictly reflect **only what is mathematically defined**:
1. **Supported constitutive model (`linear-isotropic` with $E > 0$):**
   - Plots the exact linear hookean segment $\sigma(\varepsilon) = E \cdot \varepsilon$.
   - **Reference bounds (non-constitutive visual reference markers only):**
     - Tension positive limit marker: if $f_y$ is declared, plot linear segment up to $\varepsilon_y = f_y / E$ (with marker `(ε_y, f_y)` labeled *"Reference yield limit — linear model only"*); else if $f_t$ is declared, up to $\varepsilon_t = f_t / E$; else plot nominal elastic reference span $\varepsilon \in [-0.002, +0.002]$.
     - Compression negative limit marker: if $f_c$ is declared, plot linear segment down to $-\varepsilon_c = -f_c / E$ (with marker `(-ε_c, -f_c)`); else symmetric to tension if $f_y$ is declared.
   - **Strictly forbidden in V0.3.3:** Do **NOT** draw fabricated parabola-rectangle concrete curves, Mander confinement curves, or strain-hardening plastic plateaus unless a validated nonlinear constitutive model is implemented in a future version! Keep the plotted curve strictly linear and clearly labeled *"Linear elastic isotropic (V0.3.3)"*.
2. **Unsupported constitutive models (`linear-orthotropic`, `nonlinear`, etc.) or missing $E$:**
   - Do **NOT** plot a synthetic curve; display an explicit localized unavailable state explaining why the diagram cannot be rendered.

---

## 6. Readiness Flags (`MaterialEvaluation`)

```ts
export interface MaterialReadiness {
  readonly linearIsotropicElastic: boolean; // valid E > 0, G > 0, -1 < ν < 0.5, no consistency error, model === "linear-isotropic"
  readonly selfWeight: boolean;             // linearIsotropicElastic-independent check: density > 0 && finite
  readonly thermal: boolean;                // thermalExpansion finite (and non-null)
  readonly strengthDeclared: boolean;       // at least one of fc, ft, fy, fu > 0
  readonly solverSupportedModel: boolean;   // true ONLY for "linear-isotropic" in V0.3.3
}
```
