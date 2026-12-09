# AKS V0.3.3 — Technical Research: CAE Benchmarks, IFC & Structural Standards

This document records verified benchmarking of structural engineering software material engines, OpenBIM IFC schemas, and applicable Brazilian and international standards to guide the V0.3.3 Material Engine without fabricating normative tables or claiming unverified code compliance.

---

## 1. Software & Framework Benchmarking

| Software / Engine | Material Categories | Elastic / Physical Core | Constitutive Models | Key UX & Architecture Lessons for AKS |
|---|---|---|---|---|
| **Autodesk Robot Structural Analysis** | Steel, Concrete, Aluminum, Timber, Other | $E, \nu, G, \gamma$ (unit weight), $\alpha_T$, damping, $f_y/f_u/f_{ck}$ | Linear isotropic default; dedicated orthotropic definitions for panels/plates | Strict separation by material family; displays derived $G = E / [2(1+\nu)]$ immediately and flags overrides. |
| **SAP2000 & ETABS (CSI)** | Steel, Concrete, Rebar, Tendon, Aluminum, Cold-Formed, Masonry, Other | $E, \nu, G, \alpha_T$, weight/mass per unit volume ($w, \rho$), design strengths | Isotropic, Orthotropic ($E_1, E_2, E_3, G_{ij}, \nu_{ij}$), Anisotropic, Uniaxial (rebar), Nonlinear stress-strain curves (Mander, Park, etc.) | Explicit distinction between **weight density** ($\gamma$) and **mass density** ($\rho = \gamma/g$); clear "Quick Material" vs "Advanced Property Data" split; separate **Structural Steel** and **Rebar** categories. |
| **RFEM / RSTAB (Dlubal)** | Concrete, Steel, Timber, Aluminum, Masonry, Glass, Soil, Plastics, Generic | $E, G, \nu, \rho, \gamma, \alpha_T$, standard-tagged database | Linear isotropic, Orthotropic elastic (2D/3D), Isotropic/Orthotropic plastic, Tsai-Wu, Damage | Searchable library by standard/region/category; explicit **constitutive model selector** clearly disables unsupported solver features; shows lock/derived relation between $E, G, \nu$. |
| **AltoQi Eberick** | Concrete (C20–C90), Rebar (CA-25/50/60), Structural Steel, Structural Masonry | $f_{ck}$, aggregate factor $\alpha_E$, $E_{ci}$ vs $E_{cs}$, $\nu = 0.2$, $\gamma = 25\text{ kN/m}^3$, $\alpha_T$ | Linear isotropic concrete with NBR 6118 secant stiffness options | Highlights the critical Brazilian distinction between **initial tangent modulus ($E_{ci}$)** and **secant modulus ($E_{cs}$)** for concrete — AKS must label clearly which modulus is stored as $E$. |
| **CYPE (CYPECAD / CYPE 3D)** | Concrete, Structural Steel, Cold-Formed Steel, Timber, Aluminum, Masonry | $E, \nu, G, \gamma, \alpha_T$, code-linked strength classes | Linear isotropic bars/shells; timber grain orientation & composite deck presets | Clean unit-aware tables; separates material definition from cross-section geometry while computing combined stiffness/weight downstream. |
| **OpenSees / OpenSeesPy** | Constitutive-first (`uniaxialMaterial`, `nDMaterial`) | `ElasticIsotropic(matTag, E, nu, rho=0.0)` | Extensive library (Elastic, Steel01/02, Concrete01/02/04, ElasticOrthotropic, J2Plasticity) | Pure numeric separation of `matTag`, elastic constants, and density; demonstrates why AKS must keep material IDs decoupled from geometry and explicitly declare constitutive model tags (`linear-isotropic`). |
| **PyNite (`FEModel3D`)** | Generic isotropic (`add_material(name, E, G, nu, rho)`) | Explicitly requires all four: `E`, `G`, `nu`, `rho` | Linear isotropic 3D | **Direct implication for AKS V0.5.0:** PyNite (leading initial solver candidate) requires $E, G, \nu, \rho$ explicitly; AKS Material Engine must always resolve $G$ (declared or derived via $E/[2(1+\nu)]$) and verify consistency before handing off to a solver. |
| **FreeCAD FEM** | Material cards (`.FCMat` / `Std_Material`) | `YoungsModulus`, `PoissonRatio`, `Density`, `ThermalExpansionCoefficient`, `YieldStrength`, `UltimateTensileStrength` | Linear elastic isotropic (`*ELASTIC`, `*DENSITY` in CalculiX) + nonlinear extensions | Portable, human-readable, provenance-tagged property cards with explicit units and clear source/license metadata. |
| **buildingSMART IFC** | `IfcMaterial` + `Category`, `IfcMaterialLayerSet`, `IfcMaterialProfileSet`, `IfcMaterialConstituentSet` | IFC4/4.3 `Pset_MaterialMechanical`, `Pset_MaterialCommon`, `Pset_MaterialConcrete`, `Pset_MaterialSteel`, `Pset_MaterialWood`; IFC2x3 `IfcMechanicalMaterialProperties` & subtypes | Descriptive/property-based (no mandatory constitutive solver model) | Material definitions are often incomplete in real BIM exports (e.g., `IfcMaterial("Concrete C30")` with zero mechanical Psets). AKS must preserve partial IFC materials without fabricating missing $E, \nu, \rho$. |

### Primary Official References Verified
- OpenSees `ElasticIsotropic`: <https://opensees.github.io/OpenSeesDocumentation/user/manual/material/ndMaterials/ElasticIsotropic.html>
- buildingSMART IFC4 ADD2 `Pset_MaterialMechanical`: <https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcmaterialresource/pset/pset_materialmechanical.htm>
- buildingSMART IFC4.3 `Pset_MaterialMechanical`: <https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/Pset_MaterialMechanical.htm>
- buildingSMART IFC2x3 TC1 `IfcMechanicalMaterialProperties`: <https://standards.buildingsmart.org/IFC/RELEASE/IFC2x3/TC1/HTML/ifcmaterialpropertyresource/lexical/ifcmechanicalmaterialproperties.htm>
- PyNite documentation: <https://pynite.readthedocs.io/>
- FreeCAD FEM Material workbench: <https://wiki.freecad.org/FEM_MaterialSolid>

---

## 2. Brazilian & International Structural Standards Survey

> [!IMPORTANT]
> **Licensing & Non-Fabrication Policy:** ABNT NBR, Eurocode (CEN), ACI, and AISC texts are copyrighted standards. AKS V0.3.3 must **NOT** copy proprietary tables verbatim and must **NOT** claim normative design compliance. The reference entries below document **widely established engineering reference parameters** and standard-published closed-form equations with explicit edition, applicability, and limitations; any standard-library entry shipped in AKS must tag every parameter with its exact origin, edition, and warning that project-specific testing/verification is required.

### 2.1 Brazilian Standards (ABNT NBR)

| Standard | Edition | Scope | Key Verified Reference Parameters & Formulas | Applicability & Limitations for AKS V0.3.3 |
|---|---|---|---|---|
| **ABNT NBR 6118** | **2023** (*Projeto de estruturas de concreto*) | Structural concrete (normal-weight, $2000 \le \rho \le 2800\text{ kg/m}^3$, classes C20–C90) | - **Group I ($20 \le f_{ck} \le 50\text{ MPa}$):** $E_{ci} = \alpha_E \cdot 5600 \sqrt{f_{ck}}$ (MPa)<br>- **Group II ($55 \le f_{ck} \le 90\text{ MPa}$):** $E_{ci} = 21.5 \times 10^3 \cdot \alpha_E \cdot (f_{ck}/10 + 1.25)^{1/3}$ (MPa)<br>- **Aggregate factor $\alpha_E$:** Basalt/diabase `1.2`, Granite/gneiss `1.0`, Limestone `0.9`, Sandstone `0.7`<br>- **Secant modulus:** $E_{cs} = \alpha_i E_{ci}$, $\alpha_i = \min(0.8 + 0.2 \cdot f_{ck}/80,\ 1.0)$<br>- **Poisson:** $\nu = 0.20$ (for $\sigma_c \le 0.5 f_{ck}$)<br>- **Shear modulus:** $G_c = E_{cs} / [2(1+\nu)]$<br>- **Thermal expansion:** $\alpha_T = 1.0 \times 10^{-5}\text{ K}^{-1}$<br>- **Density (absent tests):** plain concrete `2400 kg/m³`, reinforced concrete `2500 kg/m³` | Valid only for normal-weight concrete; $E$ depends strongly on coarse aggregate ($\alpha_E$) and cracking/creep (not modeled in linear elastic V0.3.3). Catalog presets must explicitly state whether $E$ uses $E_{cs}$ (granite $\alpha_E=1.0$) or $E_{ci}$. |
| **ABNT NBR 8800** | **2024** (*Projeto de estruturas de aço e de estruturas mistas de aço e concreto*) | Hot-rolled/welded structural steel and steel-concrete composite structures | - $E = 200\,000\text{ MPa}$ (`200 GPa`)<br>- $\nu = 0.30$<br>- $G = 77\,000\text{ MPa}$ (`77 GPa`; note exact isotropic $200 / 2.6 = 76.923\text{ GPa}$, relative difference `0.10%`)<br>- $\rho = 7850\text{ kg/m}^3$<br>- $\alpha_T = 1.2 \times 10^{-5}\text{ K}^{-1}$<br>- Common grades referenced in Brazil (ASTM A36: $f_y = 250\text{ MPa}, f_u = 400\text{ MPa}$; ASTM A572 Gr.50 / A992: $f_y = 345\text{ MPa}, f_u = 450\text{ MPa}$) | Notice that `G = 77 GPa` rounded vs `E/[2(1+ν)] = 76.923 GPa` differs by `0.10%` — **critical insight for AKS consistency tolerances!** |
| **ABNT NBR 7480** | **2024** (*Aço destinado a armaduras para estruturas de concreto armado*) | Reinforcing steel bars and wires (CA-25, CA-50, CA-60) | - **CA-50:** $f_{yk} = 500\text{ MPa}$ (with NBR 6118 elastic modulus for passive rebar $E_s = 210\,000\text{ MPa}$, $\rho = 7850\text{ kg/m}^3$, $\nu = 0.30$, $\alpha_T = 1.0\text{–}1.2 \times 10^{-5}\text{ K}^{-1}$)<br>- **CA-60:** $f_{yk} = 600\text{ MPa}$; **CA-25:** $f_{yk} = 250\text{ MPa}$ | Rebar is distinct from structural steel (`E = 210 GPa` per NBR 6118 vs `200 GPa` per NBR 8800). Stored in its own category `rebar` for future RC section/opening verification (`V0.7.3`). |
| **ABNT NBR 14762** | **2010** (*Dimensionamento de estruturas de aço constituídas por perfis formados a frio*) | Cold-formed structural steel profiles | - $E = 200\,000\text{ MPa}$, $G = 77\,000\text{ MPa}$, $\nu = 0.30$, $\rho = 7850\text{ kg/m}^3$ | Same linear-elastic constants as NBR 8800; local/distortional buckling is outside V0.3.3. |
| **ABNT NBR 7190-1** | **2022** (*Projeto de estruturas de madeira — Parte 1: Critérios de dimensionamento*) | Structural timber (native & planted species, visual/mechanical classes) | - Timber is **orthotropic and moisture/load-duration dependent** ($E_0$ parallel to grain $\gg E_{90}$ perpendicular to grain; modification factors $k_{mod,1}, k_{mod,2}$). | **Crucial architectural constraint:** In V0.3.3, timber catalog entries must carry an explicit warning that linear isotropic modeling is an approximation for 1D axial/bending members only, and full orthotropy awaits `V0.7.0`. |
| **ABNT NBR 16868-1** | **2020** (*Alvenaria estrutural — Parte 1: Projeto*) | Structural masonry (concrete & ceramic blocks) | - Secant modulus derived from prism compressive strength ($f_{pk}$); 2020 revision removed the old 16 GPa cap for concrete block masonry; composite/anisotropic behavior (bed joints vs head joints). | Must be flagged as a **homogenized isotropic approximation** when used in linear isotropic models; no automatic block/mortar composite homogenization in V0.3.3. |

### 2.2 International Reference Standards

| Standard | Edition | Scope | Key Verified Elastic Reference Constants |
|---|---|---|---|
| **EN 1992-1-1** (Eurocode 2) | 2004 / 2023 revision | Concrete | $E_{cm} = 22\,[(f_{ck}+8)/10]^{0.3}\text{ GPa}$, $\nu = 0.20$ (uncracked), $\alpha_T = 1.0 \times 10^{-5}\text{ K}^{-1}$, $\rho = 2500\text{ kg/m}^3$ (RC). |
| **EN 1993-1-1** (Eurocode 3) | 2005 / 2022 revision | Structural steel | $E = 210\,000\text{ MPa}$, $\nu = 0.30$, $G \approx 81\,000\text{ MPa}$ (`80.769 GPa` exact), $\rho = 7850\text{ kg/m}^3$, $\alpha_T = 1.2 \times 10^{-5}\text{ K}^{-1}$ (S235, S275, S355). |
| **ACI 318** | 318-19 / 318-25 | Structural concrete (US) | Normal-weight concrete: $E_c \approx 4700\sqrt{f'_c}\text{ MPa}$ (general $0.043 w_c^{1.5}\sqrt{f'_c}$ with $w_c$ in $\text{kg/m}^3$). |
| **AISC 360** | 360-22 | Structural steel (US) | $E = 29\,000\text{ ksi} \approx 200\,000\text{ MPa}$, $\nu = 0.30$, $G = 11\,200\text{ ksi} \approx 77\,200\text{ MPa}$, $\rho = 7850\text{ kg/m}^3$. |
| **EN 1999-1-1 / AA ADM** | Reference | Structural aluminum (e.g., 6061-T6 / 6082-T6) | $E \approx 70\,000\text{ MPa}$, $\nu \approx 0.33$, $G \approx 26\,316\text{ MPa}$, $\rho \approx 2700\text{ kg/m}^3$, $\alpha_T \approx 2.3 \times 10^{-5}\text{ K}^{-1}$. |

---

## 3. Initial Standard Library Recommendations for AKS V0.3.3

To stay concise, non-proprietary, educational, and immediately useful in Brazil and internationally, Phase B should ship a **curated, small, verifiable reference catalog** (10–14 entries, each with explicit standard/reference metadata, derivation note, and `referenceOnly: true` / non-certification notice):
1. **Concrete (ABNT NBR 6118:2023 reference, granite $\alpha_E = 1.0$, $E_{cs}$, $\rho = 2500\text{ kg/m}^3$):** `C25`, `C30`, `C40` (computing $E_{cs}$ transparently from the published formula, with $E_{ci}$ documented in metadata/notes).
2. **Structural Steel (ABNT NBR 8800:2024 / ASTM & Eurocode 3 reference):** `ASTM A36` ($E=200\text{ GPa}, f_y=250\text{ MPa}, f_u=400\text{ MPa}$), `ASTM A572 Gr.50` ($E=200\text{ GPa}, f_y=345\text{ MPa}, f_u=450\text{ MPa}$), `S355 (EN 1993)` ($E=210\text{ GPa}, f_y=355\text{ MPa}, f_u=490\text{ MPa}$).
3. **Reinforcing Steel (ABNT NBR 7480:2024 / NBR 6118:2023 reference):** `CA-50` ($E=210\text{ GPa}, f_{yk}=500\text{ MPa}$).
4. **Aluminum (reference):** `Aluminum 6061-T6` ($E=70\text{ GPa}, \nu=0.33, \rho=2700\text{ kg/m}^3, f_y=240\text{ MPa}$).
5. **Timber (reference isotropic approximation, explicit warning):** `Timber C30 (isotropic approx.)` — clearly tagged with limitation note that timber is orthotropic (`NBR 7190-1:2022`).
6. **Masonry (reference homogenized isotropic approximation, explicit warning):** `Structural Masonry (homogenized approx.)` — clearly tagged with `NBR 16868-1:2020` scope warning.
7. **Generic:** `Generic Linear Isotropic` (user-editable starter template).
