# Verificação matemática independente — AKS V0.3.3

---

## Parte 1 — Oráculo sintético da Phase B (Codex)

Com $E=200\,\mathrm{GPa}$, $\nu=0{,}30$, $\rho=7850\,\mathrm{kg/m^3}$, $A=0{,}02\,\mathrm{m^2}$, $L=3\,\mathrm m$ e $g=9{,}80665\,\mathrm{m/s^2}$, o oráculo foi reproduzido em aritmética decimal .NET no PowerShell, sem importar código do AKS.

| Grandeza | Valor de referência |
|---|---:|
| $G$ | 76,923076923076923 GPa |
| $K$ | 166,666666666666667 GPa |
| $\lambda$ | 115,384615384615385 GPa |
| $EA$ | 4.000.000.000 N |
| Massa linear | 157 kg/m |
| Massa total | 471 kg |
| Peso total | 4.618,93215 N |

A multiplicação do pedido indicava $4\times10^{10}\,\mathrm N$. A unidade Pa e a área em m² produzem $200.000.000.000\times0{,}02=4.000.000.000\,\mathrm N$. Os dados permanecem sintéticos.

```powershell
$E = [decimal]200000000000
$nu = [decimal]0.30
$A = [decimal]0.02
$L = [decimal]3
$rho = [decimal]7850
$g = [decimal]9.80665
$G = $E / (2 * (1 + $nu))
$K = $E / (3 * (1 - 2 * $nu))
$G
$K
$K - 2 * $G / 3
$E * $A
$rho * $A
$rho * $A * $L
$rho * $g * $A * $L
```

O retângulo usa $I_y=bh^3/12$ e $I_z=hb^3/12$. Para 45°, ambas as diagonais são a média e $I_{yz}=(I_z-I_y)/2$. O perfil I de cantos retos tem $A=2bt_f+(h-2t_f)t_w$. A seção vazada retangular subtrai a área interna. O triângulo de teste tem $I_y=bh^3/36$, $I_{yz}=-b^2h^2/72$, com a origem CAD afastada do centroide. O teste exige $GJ$ indisponível nesse DXF. Um oráculo adicional verifica eixos espelhados, densidade zero e as faixas próximas de singularidade.

A comparação física IFC usa os oráculos existentes do IfcOpenShell 0.8.5. Os novos testes semânticos verificam STEP sintético em IFC2x3 e IFC4, escalas, ambiguidades e precedência. [Testes constitutivos](../../aks/tests/material-engine.test.mjs) · [Testes IFC](../../aks/tests/ifc-material.test.mjs)

---

## Parte 2 — Verificação matemática independente da Phase C (Gemini)

Todos os ensaios abaixo foram executados de forma independente contra a implementação em `aks/src/lib/aks/structural/materials/` utilizando fórmulas fechadas analíticas e um integrador independente pelo Teorema de Green em polígono rotacionado (sem reutilizar `rotateSectionInertia` ou `sections/engine.ts` no cálculo de referência).

### 2.1 Pares elásticos isotrópicos ($E, \nu, G, K, \lambda$)

Estado de referência: $E_0 = 210\,\mathrm{GPa}$, $\nu_0 = 0{,}28 \implies G_0 = \frac{E_0}{2(1+\nu_0)} = 82{,}03125\,\mathrm{GPa}$, $K_0 = \frac{E_0}{3(1-2\nu_0)} = 159{,}090909\ldots\,\mathrm{GPa}$, $\lambda_0 = \frac{E_0\nu_0}{(1+\nu_0)(1-2\nu_0)} = 104{,}403409\ldots\,\mathrm{GPa}$.

| Par declarado | Status | `linearIsotropicElastic` | Erro rel. $E$ | Erro rel. $\nu$ | Erro rel. $G$ | Erro rel. $K$ | Erro rel. $\lambda$ | Resultado |
|---|---|---|---:|---:|---:|---:|---:|---|
| `(E, ν)` | `valid` | `true` | `0` | `0` | `0` | `0` | `0` | **PASS** |
| `(E, G)` | `valid` | `true` | `0` | `0` | `0` | `0` | `0` | **PASS** |
| `(G, ν)` | `valid` | `true` | `0` | `0` | `0` | `0` | `0` | **PASS** |
| `(K, G)` | `valid` | `true` | `0` | `0` | `0` | `0` | `0` | **PASS** |
| `(E, K)` | `incomplete` | `false` | `null` | `null` | `null` | `null` | `null` | **GAP (`REV-M06`)** |
| `(K, ν)` | `incomplete` | `false` | `null` | `null` | `null` | `null` | `null` | **GAP (`REV-M06`)** |

### 2.2 Estabilidade numérica: quase-incompressibilidade ($\nu \to 0{,}5^-$) e materiais auxéticos ($-1 < \nu < 0$)

| Regime | Entrada | Status | Erro rel. $K$ / $G$ | Diagnósticos | Avaliação |
|---|---|---|---|---|---|
| Quase-incompressível `(E, ν)` | $\nu = 0{,}49, 0{,}499, 0{,}499999, 0{,}5 - 10^{-9}$ | `valid` | `0` / `0` | `warning:unusual-material-range` | **PASS** |
| Limite singular `(E, ν)` | $\nu = 0{,}5 - 10^{-11}$ | `invalid` | — | `error:material-numerical-range` | **PASS** (guarda ativa) |
| Fora do domínio `(E, ν)` | $\nu = 0{,}5$, $\nu = 0{,}51$ | `invalid` | — | `error:invalid-material-properties` | **PASS** |
| Quase-incompressível `(E, G)` | $\varepsilon = 10^{-3}$ ($\nu = 0{,}499$) | `valid` | $K$: $1{,}11\times 10^{-13}$ (direto: $8{,}75\times 10^{-14}$) | `warning:unusual-material-range` | **PASS** |
| Quase-incompressível `(E, G)` | $\varepsilon = 10^{-6}$ ($\nu = 0{,}499999$) | `valid` | $K$: $5{,}55\times 10^{-11}$ (direto: $2{,}20\times 10^{-11}$) | `warning:unusual-material-range` | **PASS** |
| Quase-incompressível `(E, G)` | $\varepsilon = 10^{-9}$ ($\nu = 0{,}5 - 10^{-9}$) | `valid` | $K$: $5{,}55\times 10^{-8}$ (direto: $2{,}79\times 10^{-8}$) | `warning:unusual-material-range` | **PASS** (fórmula direta ~2× mais precisa) |
| Limite singular `(E, G)` | $\varepsilon = 10^{-12}$ | `invalid` | — | `error:material-numerical-range` | **PASS** |
| Auxético `(E, ν)` | $\nu = -0{,}1, -0{,}5, -0{,}99, -1 + 10^{-9}$ | `valid` | `0` / `0` ($\lambda$ exato) | `warning:unusual-material-range` | **PASS** |
| Limite auxético `(E, ν)` | $\nu = -1 + 10^{-11}$ | `invalid` | — | `error:material-numerical-range` | **PASS** |
| Fora do domínio auxético | $\nu = -1$, $\nu = -1{,}01$ | `invalid` | — | `error:invalid-material-properties` | **PASS** |
| Escalas extremas & não-finitos | $E = 10^{-12}$, $10^{15}\text{ Pa}$ (`valid`); $10^{308}$ (`material-numerical-range`); $0, -200\text{ GPa}, \text{NaN}, \infty$ (`invalid`) | Conforme | Todos valores `analysis` finitos | Conforme | **PASS** |

### 2.3 Consistência de constantes redundantes ($E = 200\text{ GPa}, \nu = 0{,}30, G_{\text{decl}} = G_{\text{ref}}(1 + \delta)$)

| Discrepância $\delta$ | Status | `linearIsotropicElastic` | `analysis.ePa` | Diagnóstico | Observação |
|---:|---|---|---:|---|---|
| `0,0%` | `valid` | `true` | `200e9` | — | **PASS** |
| `0,4%` ($\le 0{,}5\%$) | `valid` | `true` | `200e9` | `info:inconsistent-material-constants` | **PASS** |
| `0,6%`, `2,0%`, `4,9%` ($0{,}5\% < \delta \le 5\%$) | **`incomplete`** | `false` | `null` | `warning:inconsistent-material-constants` | **UX confusa (`REV-M06`)**: todos os 3 campos estão preenchidos, mas status aparece como *incompleto* |
| `5,1%`, `20,0%` ($> 5\%$) | `invalid` | `false` | `null` | `error:inconsistent-material-constants` | **PASS** |

### 2.4 Massa, peso específico e gravidade ($g$)

| Caso | `status` | $\rho$ (`analysis`) | $\gamma$ (`analysis`) | `selfWeight` | Diagnósticos | Avaliação |
|---|---|---:|---:|---|---|---|
| $\rho = 2500\text{ kg/m}^3$, $g = 9{,}80665$ | `incomplete` *(sem $E$)* | `2500` | `24516,625` | `true` | — | **PASS** |
| $\gamma = 25000\text{ N/m}^3$, $g = 9{,}80665$ | `incomplete` | `2549,2905` | `25000` | `true` | — | **PASS** |
| $\rho = 2500$, $\gamma = 25000$ ($\delta \approx 1{,}93\%$) | `incomplete` | `2500` | `24516,625` | `true` | `info:inconsistent-material-constants` | **PASS** (preserva massa/peso distintos sem bloquear arredondamento normativo) |
| $\rho = 2500$, $\gamma = 26000$ ($\delta \approx 5{,}7\%$) | `invalid` | `null` | `null` | `false` | `error:inconsistent-material-constants` | **PASS** |
| $\rho = 2500$, $g = 10\text{ m/s}^2$ | `incomplete` | `2500` | `25000` | `true` | — | **PASS** |
| $\rho = 2500$, $g = 0$ | `invalid` | `null` | `null` | `false` | `error:material-numerical-range` | **PASS** |
| $\rho = 0$ (barra sem massa explícita) | `incomplete` | `0` | `0` | `true` | — | **PASS** |

### 2.5 Flexão acoplada, rotação, reflexão, perfil IFC rotacionado e origem CAD

| Ensaio | Oráculo independente | Valor do motor | Erro rel. / Status |
|---|---|---|---|
| **Cantoneira assimétrica `L100×70×10`** (`0°, 30°, 45°, 90°, 137° × {refletida: false, true}`, 10 combinações) | Integração independente pelo Teorema de Green sobre o polígono efetivamente refletido e rotacionado | `evaluateMemberStiffness` ($EI_y, EI_z, EI_{yz}$) | **PASS**: erro rel. $\le 3{,}76 \times 10^{-15}$, 10/10 sinais de $EI_{yz}$ exatos |
| **Perfil `I` com `section.placement.rotationRad = π/2`** (`IfcParameterizedProfileDef.Position`) | $EI_y = 1{,}352\,355\times 10^6$, $EI_z = 17{,}741\,837\times 10^6\text{ N}\cdot\text{m}^2$ | $EI_y = 17{,}741\,837\times 10^6$, $EI_z = 1{,}352\,355\times 10^6\text{ N}\cdot\text{m}^2$ | **FAIL (`REV-M01`, High)**: `placement.rotationRad` ignorado, troca silenciosa $EI_y \leftrightarrow EI_z$ |
| **Perfil `I` simétrico a `0°` (`portal`, `M1`)** | $EI_{yz} = 0$ exato por simetria | $EI_{yz} = -3{,}642\,24 \times 10^{-9}\text{ N}\cdot\text{m}^2$ ($2{,}05\times 10^{-16}\cdot EI_y$) | **DEFECT (`REV-M04`, Medium)**: ruído exibido cru no Inspector |
| **Retângulo DXF deslocado em `(500, -300) m` com `referenceOriginM = [0, 0]`** | Centroidal $EA, EI_y, EI_z$ exatos; $GJ = \text{null}$ | $EA$ ($\le 1{,}7\times 10^{-13}$), $EI_y$ ($\le 5{,}7\times 10^{-14}$), $EI_z$ ($\le 6{,}3\times 10^{-13}$), $GJ = \text{null}$ | **PASS** (rigidez centroidal preservada e $J$ ausente em DXF) |
| **Edição compartilhada + invalidação de cache + Undo** | `EA` reduzido a 50% em todas as 3 barras e restaurado a 100% no Undo | `allHalvedAfterEdit: true`, `allRestoredAfterUndo: true` | **PASS** |
| **Propriedades ausentes nunca viram zero** | `analysis.* === undefined` e `stiffness.* === null` | `analysisValuesAllUndefined: true`, `stiffnessAllNull: true` | **PASS** |
| **Cor de apresentação customizada (`#123456`)** | `#123456` na viewport | `#674584` (claro) / `#c1a6df` (escuro) | **FAIL (`REV-M03`, Medium)** |

---

## Parte 3 — Corpus independente IFC de interpretação semântica e mecânica de materiais (13 cenários)

> **Distinção explícita entre fixtures sintéticas e modelos BIM reais:** Os 13 cenários abaixo (16 variantes) foram construídos como **arquivos STEP sintéticos** aderentes às especificações oficiais buildingSMART (`IFC2x3 TC1`, `IFC4 ADD2 TC1` e `IFC4.3 ADD2`) e executados integralmente pelo pipeline real do AKS (`extractIfc` com `web-ifc 0.0.81` → `indexIfc` → `structuralProjectFromIfc` → `evaluateMaterial`). Como `ifcopenshell` não está instalado no Python local, a conferência externa utilizou as especificações lexicais buildingSMART + o corpus de 5 amostras reais buildingSMART com oráculos IfcOpenShell 0.8.5 (`test:ifc-reference`: 5/5 aprovados para geometria/inventário). **Estes resultados não constituem homologação de interoperabilidade com exportadores BIM comerciais.**

| ID | Cenário | Schema | Comportamento observado no AKS | Diagnósticos | Resultado |
|---|---|---|---|---|---|
| `IFC-M01` | Material sem propriedades mecânicas (`C30 Concrete`) | IFC4 | `category: concrete`, `constitutiveModel: unspecified`, `analysis.ePa: null`, `evalStatus: incomplete` | — | **PASS** (não fabrica $E$/$\nu$) |
| `IFC-M02` | Material com apenas $E = 210\text{ GPa}$ explícito | IFC4 | `elastic.ePa: 210e9`, `constitutiveModel: linear-isotropic`, `evalStatus: incomplete`, `analysis.ePa: null` | — | **PASS** (exige 2 constantes) |
| `IFC-M03A` | Material com $E = 210\text{ GPa}$ e $\nu = 0{,}30$ | IFC4 | `valid`, `linearIsotropicElastic: true`, $G = 80{,}7692\text{ GPa}$ | — | **PASS** |
| `IFC-M03B` | **IFC2x3 `IfcMechanicalMaterialProperties` ($E, G, \nu$ explícitos)** | **IFC2X3** | `category: generic`, **`constitutiveModel: unspecified`**, **`evalStatus: incomplete`**, **`analysis.ePa: null`** | `warning:missing-material-properties` *(αT sem unidade)* | **FAIL (`REV-M02`, High)**: IFC2x3 não possui atributo `Category` em `IfcMaterial` |
| `IFC-M03C` | Material com $E = 210\text{ GPa}$ e $\nu = 0{,}30$ | IFC4X3_ADD2 | `valid`, `linearIsotropicElastic: true`, $G = 80{,}7692\text{ GPa}$ | — | **PASS** *(experimental)* |
| `IFC-M03D` | **IFC4 com `Category = 'Structural Steel'` (real-world BIM)** | **IFC4** | `category: generic`, **`constitutiveModel: unspecified`**, **`evalStatus: incomplete`**, **`analysis.ePa: null`** | — | **FAIL (`REV-M02`, High)**: exige match exato `"steel"` |
| `IFC-M04` | $E, G, \nu$ inconsistentes ($G$ +20% fora) | IFC4 | `evalStatus: invalid`, `linearIsotropicElastic: false`, `analysis.*: null` | `error:inconsistent-material-constants` | **PASS** |
| `IFC-M05` | Unidade explícita da propriedade (`GPa`) diferente da global (`MPa`) | IFC4 | `elastic.ePa: 200e9 Pa`, `valid`, $G = 76{,}9231\text{ GPa}$ | — | **PASS** |
| `IFC-M06` | Material associado a tipo físico (`IfcBeamType` → `IfcBeam` → `IfcStructuralCurveMember`) | IFC4 | Material `Type Steel` extraído (`valid`, $E=205\text{ GPa}$), mas `M1.materialId = null` (sem associação direta no membro analítico) | — | **PARTIAL (`REV-M08`, Low)**: sem diagnóstico informativo |
| `IFC-M07` | Sobrescrita na ocorrência física (`IfcBeam`) sobre tipo (`IfcBeamType`) | IFC4 | Ambos os materiais (`205 GPa` e `215 GPa`) extraídos sem perda; `M1.materialId = null` | — | **PARTIAL (`REV-M08`, Low)** |
| `IFC-M08` | Material multicamadas (`IfcMaterialLayerSet`, 2 camadas) | IFC4 | Preservado como `category: composite`, `constitutiveModel: composite`, `evalStatus: unsupported`, constituintes retidos | `warning:unsupported-material-model` | **PASS** (não homogeneíza) |
| `IFC-M09` | Material composto (`IfcMaterialConstituentSet`, 2 constituintes) | IFC4 | Preservado como `composite`, `evalStatus: unsupported`, 4 referências retidas | `warning:unsupported-material-model` | **PASS** |
| `IFC-M10` | Perfil multimaterial (`IfcMaterialProfileSet`, 2 perfis) | IFC4 | Preservado como `composite`, `evalStatus: unsupported` + diagnóstico `ambiguous-property` | `warning:unsupported-material-model`, `warning:ambiguous-property` | **PASS** |
| `IFC-M11` | Propriedades duplicadas conflitantes (`YoungModulus` = `200 GPa` vs `210 GPa`) | IFC4 | `importConflicts: ["ePa"]`, `evalStatus: invalid`, `analysis.*: null` | `warning:ambiguous-property`, `error:inconsistent-material-constants` | **PASS** |
| `IFC-M12` | Valores inválidos ($E = -50\text{ GPa}, \nu = 0{,}6, \rho = -100\text{ kg/m}^3$) | IFC4 | `evalStatus: invalid`, 3× `error:invalid-material-properties`, `analysis.*: null` | `error:invalid-material-properties` (×3) | **PASS** |
| `IFC-M13` | Dois `IfcMaterial` distintos com mesmo `Name = 'Steel'` e $E$ diferentes (`200` vs `210 GPa`) | IFC4 | Dois IDs distintos escopados por ExpressID (`#40` e `#50`), `M1 → #40`, `M2 → #50`, zero mistura | — | **PASS** |
