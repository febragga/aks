# AKS V0.3.4 — Plano de Testes de Aceitação Independentes

- **Objetivo:** Definir casos verificáveis, com oráculos fechados independentes (sem depender do código sob teste para gerar o valor esperado), cobrindo o Gate da `V0.3.3`, o núcleo matemático da `V0.3.4`, interoperabilidade IFC (`IFC2x3`/`IFC4`/`IFC4.3`), persistência, Undo/Redo, interface, acessibilidade e regressões.

---

## 1. Testes obrigatórios do Gate V0.3.3 (`FIX-M01`–`FIX-M09`)

| ID | Caso | Resultado esperado verificável |
|---|---|---|
| `GATE-01` | Perfil `I` com `section.placement.rotationRad = π/2` (`FIX-M01`) | `evaluateMemberStiffness` retorna exatamente os mesmos `eiyNm2`/`eizNm2`/`eiyzNm2` que `occurrence.sectionRotationRad = π/2`; composição `(π/6, reflected=true, π/4)` casa com integrador poligonal $\le 10^{-12}$. |
| `GATE-02` | IFC4 `Category='Structural Steel'` e `'Concreto Armado'` + `Pset_MaterialMechanical` (`FIX-M02`) | `category: "steel"`/`"concrete"`, `constitutiveModel: "linear-isotropic"`, `evalStatus: "valid"`. |
| `GATE-03` | IFC2x3 `IfcMaterial('A36')` (sem `Category`) + `IfcMechanicalMaterialProperties` (`FIX-M02`) | **Não** promove silenciosamente para isotrópico; preserva valores em `declared`/`elastic`, emite `warning:unconfirmed-constitutive-model`; após confirmação explícita do usuário via comando, `constitutiveModel: "linear-isotropic"` e `evalStatus: "valid"`. |
| `GATE-04` | IFC4 `Category='Madeira'` / `'Timber'` / `'Alvenaria'` com `Pset_MaterialMechanical` (`FIX-M02`) | Permanece bloqueado para análise isotrópica (`linearIsotropicElastic: false`), mesmo com $E, \nu$ escalares presentes. |
| `GATE-05` | `material.appearance.colorHex = "#123456"` (`FIX-M03`) | `structuralMaterialColor` retorna `"#123456"` em tema claro e escuro. |
| `GATE-06` | Perfil `I` duplamente simétrico a `0°` e `90°` (`FIX-M04`) | `Object.is(stiffness.eiyzNm2, 0) === true` (zero absoluto sem `-0` nem `10^-9`). |
| `GATE-07` | Pares `(E, K)` e `(K, ν)`, guarda $E \ge 9K$, e discrepância de `2%` (`FIX-M06`) | `(E, K)` e `(K, ν)` batem oráculo fechado $\le 10^{-14}$; $E \ge 9K$ retorna `invalid`; discrepância `2%` não reporta `incomplete` com 3 campos preenchidos. |
| `GATE-08` | Catálogo ampliado (`FIX-M07`) + `units.ts` + enums `serialization.ts` (`FIX-M09`) | Todas as novas entradas brasileiras/internacionais válidas; madeira/alvenaria bloqueadas para solver isotrópico; conversões `t/m³`, `1/°C`, `ksi`, `psi` exatas; JSON com `constitutiveModel: "banana"` rejeitado. |

---

## 2. Testes unitários do núcleo de Apoios e Liberações (`loads-supports.test.mjs`)

| ID | Cenário | Critério de aceite |
|---|---|---|
| `SUP-01` | Presets `fixed`, `pinned`, `roller-normal-z`, `roller-x`, `roller-y`, `roller-z`, `elastic`, `oriented` | Cada preset gera exatamente os 6 DOFs esperados; `pinned` ≠ rótula de barra; todo `roller-*` declara explicitamente as direções restritas. |
| `SUP-02` | Validação de rigidez de mola | `stiffness <= 0`, `NaN`, `Infinity` rejeitados; valores finitos $> 0$ aceitos e serializados em SI. |
| `SUP-03` | Apoio inclinado (`Support.frame`) | Rejeita frame não ortonormal ou levógiro ($\det = -1$); aceita frame ortonormal dextrógiro ($\det = +1$). |
| `SUP-04` | Unicidade e substituição de apoio por nó + Undo/Redo | Segundo `set-support` no mesmo nó substitui o primeiro atomicamente; `Undo` restaura exatamente o apoio anterior; `Redo` reaplica o novo. |
| `SUP-05` | Preservação de `{ type: "unknown" }` | Condições desconhecidas vindas de IFC jamais viram `free` ou `fixed` após serialização/desserialização ou consulta. |
| `REL-01` | Liberações independentes em `start` e `end` (6 DOFs locais) + mola parcial | Unicidade por `(memberId, end)`; separação estrita de `model.supports`. |
| `REL-02` | Reorientação da seção (`sectionRotationRad`) NÃO gira cargas locais nem liberações | Girar `sectionRotationRad` de `0°` para `90°` preserva `MemberRelease.conditions` e `frame: "local"` intactos no referencial da barra. |
| `REL-03` | Detecção preventiva de mecanismo local | `rx` liberado em `start` e `end` da mesma barra (ou `tx` em ambas pontas) emite `warning:local-release-mechanism-hint`. |

---

## 3. Testes matemáticos de Cargas, Projeções, Offsets, Peso Próprio, Térmica e Reflexão

| ID | Cenário & Oráculo fechado independente | Critério de aceite |
|---|---|---|
| `LOAD-01` | Carga nodal `[1000, -2000, -5000] N` + momento `[0, 3000, 0] N·m` em $\mathbf{P} = [2, 3, 4]\;\mathrm{m}$ | $\vec{F}_{\text{res}} = [1000, -2000, -5000]$, $\vec{M}_{O,\text{res}} = \mathbf{P} \times \vec{F} + \vec{M} = [-7000, 17000, -7000]\;\mathrm{N\cdot m}$ (erro $\le 10^{-12}$). |
| `LOAD-02` | Carga trapezoidal parcial em barra inclinada 3D $[0,0,0] \to [3, 0, 4]$ ($L=5\;\mathrm{m}$), `s ∈ [1, 4]` ($\Delta s=3$), $\vec{q}_1=[0,0,-2000]$, $\vec{q}_2=[0,0,-5000]\;\mathrm{N/m}$, `true` | $\vec{F}_{\text{res}} = [0, 0, -10500]\;\mathrm{N}$; centroide de carga em $s_c = 1 + 3\cdot\frac{2000 + 2\cdot 5000}{3(2000+5000)} = 2{,}7142857\;\mathrm{m}$ ($X_c = 2{,}7142857\times 0{,}6 = 1{,}6285714\;\mathrm{m}$); $M_{O,y} = +1{,}6285714 \times 10500 = +17100\;\mathrm{N\cdot m}$ exato! |
| `LOAD-03` | Carga projetada vertical (`projectionAxis: "global-z"`) de $-1000\;\mathrm{N/m}$ na barra inclinada $[0,0,0]\to[3,0,4]$ ($L=5$, projeção horizontal $= 3\;\mathrm{m}$) | $\kappa_{\text{proj}} = 3/5 = 0{,}6$; $\vec{F}_{\text{res}} = [0, 0, -3000]\;\mathrm{N}$ (e não $-5000$!). Barra vertical $[0,0,0]\to[0,0,4]$ sob `"global-z"` retorna $\vec{F}_{\text{res}} = [0,0,0]$ + `warning:projected-load-parallel-to-member` (sem NaN!). |
| `LOAD-04` | **Espelhamento Polar vs Axial (`mirror-entities`)** no plano $YZ$ ($\hat{n} = [1,0,0]$) | Força global $[10, 20, -30] \mapsto [-10, 20, -30]$; Momento global $[10, 20, -30] \mapsto [+10, -20, +30]$ ($\vec{M}' = -R\vec{M}$!). Em eixos locais da barra espelhada: força local $(f_x, f_y, f_z) \mapsto (f_x, -f_y, f_z)$ e momento local $(m_x, m_y, m_z) \mapsto (-m_x, +m_y, -m_z)$. |
| `OFF-01` | Offsets colineares vs excêntricos (`endOffsetsM`) | Barra de $6\;\mathrm{m}$ ao longo de $+X$ com `start: [0.3, 0, 0], end: [-0.2, 0, 0]` → `clearLengthM = 5.5 m`; sobreposição `start: [4,0,0], end: [-3,0,0]` → `error:invalid-offset-clear-span`; offset excêntrico `start: [0.3, 0, 0.15]` → `status: "eccentric-unsupported"`, `clearLengthM: null`, bloqueia peso próprio em `clear-span`. |
| `SW-01` | Self-Weight Engine (`q = ρ·A·g·fator`) + recálculo reativo | Aço $\rho=7850$, retângulo $0{,}2\times 0{,}4$ ($A=0{,}08$), $L=5\;\mathrm{m}$, $\vec{g}=[0,0,-9{,}80665]$, $f=1{,}0$ → $q_z = -6158{,}5762\;\mathrm{N/m}$, $F_z = -30792{,}881\;\mathrm{N}$. Ao dobrar a seção ou alterar $\rho$, `getDerivedSelfWeight` atualiza instantaneamente e reverte no Undo. |
| `SW-02` | Prevenção de duplicação de peso próprio vs carga `dead` legítima | Duas `SelfWeightAction` na mesma barra no mesmo caso → `error:duplicate-self-weight-in-case`; dois casos com `self-weight` na mesma combinação → `warning:duplicate-self-weight-in-combination`; `self-weight` + carga manual `dead` (revestimento) → apenas `info` (sem erro!). |
| `THM-01` | Ação térmica uniforme e gradiente (`temperature`) | $\alpha_T = 1{,}2\times 10^{-5}\;\mathrm{K}^{-1}$, $\Delta T_0 = +30\;\mathrm{K}$, $L = 4\;\mathrm{m}$ → $\varepsilon_0 = 3{,}6\times 10^{-4}$, $\Delta L_{\text{free}} = 1{,}44\;\mathrm{mm}$; gradiente $\Delta T_z = +20\;\mathrm{K}$ sobre $h_z = 0{,}4\;\mathrm{m}$ → $\kappa_y = +6{,}0\times 10^{-4}\;\mathrm{rad/m}$; resultante estática externa $\vec{F}_{\text{res}} = \vec{0}, \vec{M}_{\text{res}} = \vec{0}$! Material sem $\alpha_T$ → `warning:thermal-missing-alpha`. |
| `CMB-01` | Combinações lineares (`1.4·G + 1.4·Q - 0.9·W`) + exclusão protegida | Resultante combinada iguala exatamente $\sum \gamma_k (\vec{F}_k, \vec{M}_{O,k})$; caso referenciado por combinação/cargas bloqueia exclusão não confirmada; Undo restaura caso + cargas + combinação atomicamente. |
| `SER-01` | Retrocompatibilidade `schemaVersion: 1` | Todos os exemplos `*.aks.json` das versões `V0.2.0`–`V0.3.3` desserializam sem perda; novo projeto V0.3.4 faz round-trip idêntico byte-a-byte. |

---

## 4. Testes IFC de Cargas e Apoios (`ifc-loads-supports.test.mjs`)

Fixtures STEP sintéticas cobrindo `IFC2x3`, `IFC4` e `IFC4X3_ADD2`:
1. `IfcBoundaryNodeCondition` IFC2x3 (`LinearStiffnessX = -1`, `0`, positivo em `kN/m`, `$` → `unknown`) e IFC4 (`TranslationalStiffnessX = .T./.F./5000./$`).
2. `IfcStructuralPointAction` (`GLOBAL_COORDS` com apenas `ForceZ` definido e `ForceX/Y = $`, mais `LOCAL_COORDS` em barra).
3. `IfcStructuralLinearAction` (IFC2x3) e `IfcStructuralCurveAction` (IFC4/4.3) com `IfcStructuralLoadLinearForce` (`TRUE_LENGTH` e `PROJECTED_LENGTH` unidirecional vs ambíguo multi-componente).
4. `IfcStructuralLoadConfiguration` de 2 pontos (carga trapezoidal) vs 4 pontos (retida como `unsupported-record`).
5. `IfcStructuralLoadTemperature` em `DEGREE_CELSIUS` ($\Delta T = 25\,^\circ\mathrm{C} \implies 25\,\mathrm{K}$, **jamais** $298{,}15\,\mathrm{K}$!).
6. `IfcStructuralLoadCase` (IFC4, incluindo `SelfWeightCoefficients`), `IfcStructuralLoadGroup` (`LOAD_CASE` em IFC2x3; `LOAD_COMBINATION`), `IfcRelAssignsToGroupByFactor` (IFC4/4.3) e ciclo defensivo de grupos aninhados.
7. Regressão do corpus real buildingSMART: `npm run test:ifc-reference` (`5/5` amostras com `mismatches: []`).

---

## 5. Testes de Navegador, Acessibilidade e Benchmarks

- **`verify-loads-supports.mjs` (Next.js + Exportação Estática):**
  - Aplicar apoio `pinned`/`fixed`/`roller-normal-z`, aplicar liberação `pinned-bending`, criar caso de carga + carga distribuída trapezoidal + peso próprio + combinação linear, alternar caso/combinação e escala de símbolos, testar Undo/Redo, salvar/reabrir `*.aks.json`.
  - Verificar `0` erros de console/página, `0` violações Axe WCAG 2.2 AA em temas claro e escuro, `PT-BR`/`EN`/`FR`, desktop (`1440×900`), tablet (`768×1024`) e mobile (`375×812`, `0 px` overflow).
  - Verificar que alternar caso de carga **não** altera dimensões do canvas nem quebra a câmera.
- **`benchmark-loads-supports.mjs`:**
  - Medir `100`, `1.000` e `10.000` barras com peso próprio + cargas distribuídas + 5 combinações (pelo menos `n = 15` repetições após warmup para p50/p95 reais): avaliação de peso próprio, resultante estática, superposição de combinações, serialização e desserialização.
- **Regressões obrigatórias:** `test:aks`, `test:structural:browser`, `test:modeler:browser`, `test:sections:browser`, `test:custom-sections:browser`, `test:materials:browser`, `test:roadmap:browser`.
