# AKS V0.3.3 — Independent Acceptance Tests Specification

All numerical oracles below are derived from closed-form isotropic continuum mechanics and standard SI conversions (`g_0 = 9.80665 m/s²`), independent of the engine under test.

---

## 1. Mathematical & Constitutive Unit Tests (`aks/tests/material-engine.test.mjs`)

### Group A — Linear Isotropic Elasticity & Thermodynamic Bounds

| ID | Scenario | Input (SI) | Independent Expected Oracle |
|---|---|---|---|
| **M01** | Derive $G$ and $K$ from $(E, \nu)$ (Steel) | $E = 2.0 \times 10^{11}\text{ Pa}, \nu = 0.30$ | $G = 76\,923\,076\,923.07692\text{ Pa}$ (`derived-isotropic`), $K = 166\,666\,666\,666.66666\text{ Pa}$ (`derived-isotropic`), `linearIsotropicElastic = true`, rel. error `< 1e-12`. |
| **M02** | Derive $\nu$ and $K$ from $(E, G)$ | $E = 2.1 \times 10^{11}\text{ Pa}, G = 8.076923076923077 \times 10^{10}\text{ Pa}$ | $\nu = 0.30$ (`derived-isotropic`), $K = 1.75 \times 10^{11}\text{ Pa}$, rel. error `< 1e-12`. |
| **M03** | Derive $E$ and $K$ from $(G, \nu)$ (Concrete) | $G = 1.25 \times 10^{10}\text{ Pa}, \nu = 0.20$ | $E = 3.0 \times 10^{10}\text{ Pa}$, $K = 1.66666666667 \times 10^{10}\text{ Pa}$, rel. error `< 1e-12`. |
| **M04** | Derive $E$ and $\nu$ from $(K, G)$ | $K = 1.666666666666667 \times 10^{11}\text{ Pa}, G = 7.692307692307692 \times 10^{10}\text{ Pa}$ | $E = 2.0 \times 10^{11}\text{ Pa}$, $\nu = 0.30$, rel. error `< 1e-12`. |
| **M05** | Over-constrained code-rounded $(E, G, \nu)$ (NBR 8800 steel) | $E = 200\text{ GPa}, \nu = 0.30, G = 77\text{ GPa}$ | Preserves declared $G = 77\text{ GPa}$ (never silently overwritten!), $\delta_G \approx 0.00100 \le 0.5\%$, `linearIsotropicElastic = true`, info note only. |
| **M06** | Moderately inconsistent $(E, G, \nu)$ (`2%` drift) | $E = 200\text{ GPa}, \nu = 0.30, G = 78.5\text{ GPa}$ | Preserves declared $G$, emits `warning` (`inconsistent-material-constants`) with $\delta_G \approx 2.05\%$. |
| **M07** | Severely inconsistent $(E, G, \nu)$ (`> 5%` drift) | $E = 200\text{ GPa}, \nu = 0.30, G = 95\text{ GPa}$ | Emits `error` (`inconsistent-material-constants`), `linearIsotropicElastic = false`. |
| **M08** | Invalid thermodynamic Poisson bounds | $\nu = 0.5$, $\nu = 0.55$, $\nu = -1.0$, $\nu = -1.2$, `NaN` | Rejected (`invalid-material-properties`), `linearIsotropicElastic = false`, never divides by zero for $K$. |
| **M09** | Invalid $(E, G)$ implying $\nu \ge 0.5$ or $\nu \le -1$ | $E = 300\text{ GPa}, G = 100\text{ GPa}$ ($3G = E \Rightarrow \nu = 0.5$) | Rejected (`invalid-material-properties`), `linearIsotropicElastic = false`. |
| **M10** | Auxetic / near-incompressible warnings | $\nu = -0.2$ and $\nu = 0.495$ with $E = 10\text{ GPa}$ | Valid thermodynamically (`linearIsotropicElastic = true`), emits `warning` (`unusual-material-range`). |
| **M11** | Invalid moduli, density, or strength ordering | $E \le 0$, $\rho \le 0$, $f_u < f_y$ ($f_y = 350\text{ MPa}, f_u = 300\text{ MPa}$) | Rejected (`invalid-material-properties`), `status = "invalid"`. |
| **M12** | Density ↔ Specific weight derivation & consistency | (a) $\rho = 2500\text{ kg/m}^3$; (b) $\gamma = 24\,516.625\text{ N/m}^3$; (c) both $\rho = 2500, \gamma = 25\,000$ (`1.97%`); (d) both $\rho = 2500, \gamma = 30\,000$ (`> 5%`) | (a) $\gamma = 24\,516.625\text{ N/m}^3$ (`derived-weight`); (b) $\rho = 2500\text{ kg/m}^3$; (c) info note, `selfWeight = true`; (d) `error` (`inconsistent-material-constants`), `selfWeight = false`. |
| **M13** | Partial material (only $E$ declared, no $\nu, G, \rho, \alpha_T$) | $E = 30\text{ GPa}$ | `G = null`, `poisson = null`, `K = null`, `density = null`, `thermalExpansion = null`, `selfWeight = false`, `thermal = false` — zero fabricated defaults! |
| **M14** | Future constitutive models (`linear-orthotropic`, `nonlinear`, `time-dependent`) | `constitutiveModel: "linear-orthotropic"` | Explicitly tagged `solverSupportedModel = false`, `linearIsotropicElastic = false`, diagnostic `unsupported-material-model`, stress-strain chart returns unavailable. |

### Group B — Section–Material Coupling & Stress–Strain Sampling

| ID | Scenario | Input | Independent Expected Oracle |
|---|---|---|---|
| **M15** | Coupled stiffness on rectangular section (`200 × 400 mm`) + Steel (`200 GPa, ν=0.30, ρ=7850`) | `evaluateMemberStiffness(rectEval, steelEval)` | $EA = 1.6 \times 10^{10}\text{ N}$, $EI_y = 2.1333333333 \times 10^8\text{ N·m}^2$, $EI_z = 5.3333333333 \times 10^7\text{ N·m}^2$, $GJ = G \cdot J_{\text{SV}} > 0$, $m' = 628.0\text{ kg/m}$, $w' = 6158.5762\text{ N/m}$. |
| **M16** | Coupled stiffness on DXF custom section (`J = null`) + asymmetric L-section (`Iyz ≠ 0`) | `evaluateMemberStiffness(dxfEval, matEval)` | $EA, EI_y, EI_z, EI_{yz} \ne 0$ exact; **`GJ = null`** (`unavailable`) — never fabricated from $I_p$! |
| **M17** | Stress–strain sampling (`linear-isotropic`) | Steel A36 ($E = 200\text{ GPa}, f_y = 250\text{ MPa}$) | Strictly collinear points on $\sigma = E\varepsilon$; $\varepsilon_y = 0.00125$; no plastic plateau or nonlinear curve fabricated. |

### Group C — IFC2x3, IFC4 & IFC4.3 Material Extraction

| ID | Scenario | Input | Expected Result |
|---|---|---|---|
| **M18** | IFC4 `Pset_MaterialMechanical` + `Pset_MaterialCommon` + `Pset_MaterialConcrete` | Synthetic IFC4 analytical member with `YoungModulus`, `PoissonRatio`, `ThermalExpansionCoefficient`, `MassDensity`, `CompressiveStrength` in `MPa`, `kg/m³`, `1/K` | All converted cleanly to SI (`Pa`, `1`, `1/K`, `kg/m³`), per-property `DeclaredValue` references preserved, `G` and `K` derived isotropically. |
| **M19** | IFC2x3 `IfcMechanicalSteelMaterialProperties` + `IfcGeneralMaterialProperties` | Synthetic IFC2x3 analytical member with direct STEP scalar attributes (`YoungModulus`, `ShearModulus`, `PoissonRatio`, `ThermalExpansionCoefficient`, `YieldStress`, `UltimateStress`, `MassDensity`) | Extracted into `StructuralMaterial` with verified project units (previously returned `null` in `properties.ts:118`!). |
| **M20** | IFC2x3 `IfcMechanicalConcreteMaterialProperties` + `IfcExtendedMaterialProperties` | Synthetic IFC2x3 concrete material with `CompressiveStrength` and `ExtendedProperties` | `strength.compressionPa` mapped in SI; extended properties preserved in `declared`. |
| **M21** | IFC missing unit & conflicting duplicate properties | (a) `YoungModulus = 210000` with no `PRESSUREUNIT`/`MODULUSOFELASTICITYUNIT`; (b) two Psets declaring `200 GPa` and `210 GPa` | (a) `declared` retains raw value, `elastic.ePa === undefined`, `missing-material-properties`; (b) `elastic.ePa === undefined`, `ambiguous-property` emitted. |
| **M22** | IFC material name only (`"Concrete C30"`) with zero Psets | `IfcMaterial("Concrete C30")` | Preserved as named material with `elastic.ePa === undefined`; **zero fabricated properties** from the name string. |

### Group D — Commands, Transactions, Undo/Redo, Persistence & Personal Library

| ID | Scenario | Expected Result |
|---|---|---|
| **M23** | `create-material`, `assign-material` (single & batch), `update-material` (with `expectedRevision`), `duplicate-material` | Atomic transactions; stale revision returns `stale-material`; shared update updates all referencing members' stiffness; duplicating IFC material strips `GlobalId` and marks `copy-from-ifc-material`. |
| **M24** | `delete-material` protection & replacement | Deleting in-use material without `replacementId` returns `has-dependencies`; deleting with valid `replacementId` reassigns members atomically; deleting material referenced by `modifications[].original.materialAssignment` returns `has-dependencies`. |
| **M25** | Undo/Redo & atomic rollback | Undo/Redo restores `materials`, `members[].materialId`, and `modifications` identically to pre-transaction snapshot; invalid batch rolls back without leaving orphan materials. |
| **M26** | Serialization round-trip (`*.aks.json`, `schemaVersion: 1`) & V0.2/V0.3.2 backward compatibility | `serializeStructuralProject` → `deserializeStructuralProject` byte-exact; older V0.2/V0.3.0/V0.3.1/V0.3.2 JSON files without new optional material fields deserialize cleanly; `isMaterialDocument` validates personal library items. |
| **M27** | Standard catalog integrity | Every catalog entry passes `evaluateMaterial` with `status !== "invalid"`, has explicit `catalog.standard`, `edition`, `license`, and zero fabricated proprietary tables. |

---

## 2. Browser, Accessibility, Benchmarks & Regression Verification (Phase B)

1. **Regression Suites:**
   - `npm run lint` (`0` errors)
   - `npm run typecheck` (`0` errors)
   - `npm test` (all prior `130+` tests + roadmap tests + new `material-engine.test.mjs`)
   - `npm run test:ifc-reference` (`5/5` buildingSMART models, `0` mismatches)
   - `npm run build` & `GEOGEN_STATIC_EXPORT=1 npm run build`
2. **Playwright + Axe WCAG 2.2 AA (`scripts/verify-materials.mjs`):**
   - Open Material Library from Explorer and Member Inspector.
   - Inspect Standard Library (`C30`, `ASTM A36`), verify derived `G`, `K`, `γ`, stress-strain linear SVG diagram, and side-by-side comparison.
   - Create custom material, trigger invalid $\nu = 0.5$ guard, fix, save & assign to multiple members, verify Inspector stiffness summary ($EA, EI_y, EI_z, m'$), enable **"By Material"** viewport coloring (preserving camera & canvas & picking by ID), test Undo/Redo, personal library reload persistence, and standalone export.
   - Verify `0` console/page/HTTP errors, `0` Axe WCAG 2.2 AA violations, and `0 px` horizontal overflow in PT-BR light desktop (`1440×900`), FR dark tablet (`768×1024`), and EN dark phone (`375×812`) on both Next.js and static export.
3. **Benchmarks (`scripts/benchmark-materials.mjs`):**
   - Measure `evaluateMaterial` cold & `WeakMap`-cached cost across `100`, `1,000`, and `10,000` members sharing `1` vs `50` material definitions, plus batch `assign-material` and `update-material` times.
