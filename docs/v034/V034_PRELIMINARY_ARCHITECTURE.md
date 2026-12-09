# AKS V0.3.4 — Loads & Supports: Arquitetura Preliminar

> [!NOTE]
> **Consolidado na Phase A da V0.3.4:** Este rascunho preliminar foi auditado, criticado e consolidado nos documentos oficiais [`V034_AUDIT.md`](V034_AUDIT.md), [`V034_COORDINATE_CONVENTIONS.md`](V034_COORDINATE_CONVENTIONS.md), [`V034_MATHEMATICAL_SPECIFICATION.md`](V034_MATHEMATICAL_SPECIFICATION.md), [`V034_IFC_COMPATIBILITY_MATRIX.md`](V034_IFC_COMPATIBILITY_MATRIX.md), [`V034_UI_SPECIFICATION.md`](V034_UI_SPECIFICATION.md) e [`V034_IMPLEMENTATION_PLAN.md`](V034_IMPLEMENTATION_PLAN.md). Consulte as versões consolidadas como fonte normativa para a Phase B (especialmente quanto a `endOffsetsM` não colineares, separação `frame` vs `lengthMetric` e reflexão polar vs axial).

- **Versão-alvo:** `V0.3.4 — Loads & Supports`
- **Status:** Especificação preliminar produzida na Phase C da `V0.3.3` (**nenhum código de produção da V0.3.4 implementado nesta fase**)
- **Pré-requisito obrigatório:** Aprovação das correções da `V0.3.3` ([`../v033/V033_FIX_LIST.md`](../v033/V033_FIX_LIST.md))
- **Princípio arquitetônico central:** O núcleo de cargas e apoios é **estritamente independente de qualquer solver estrutural**. Ele modela, valida, persiste e visualiza condições de contorno, liberações e ações físicas em unidades SI sobre `StructuralProject`, sem montar matriz de rigidez nem calcular reações/esforços (responsabilidade exclusiva da `V0.5.0`).

---

## 1. Convenções de eixos, gravidade e seis graus de liberdade

### 1.1 Sistema global (Z-up dextrógiro)
- O AKS adota sistema global cartesiano ortonormal dextrógiro **Z-up** em SI (`m`, `N`, `N·m`, `rad`, `K`).
- O vetor de aceleração da gravidade é **propriedade de projeto / caso de carga**, nunca embutido silenciosamente em cada material:
  - Padrão global: $\vec{g}_0 = (0,\; 0,\; -9{,}80665)\;\mathrm{m/s^2}$.
  - Um caso de carga de peso próprio define explicitamente o vetor (ou fator multiplicador de $\vec{g}_0$, ex.: `gravityFactor: [0, 0, -1]` ou `gravityMS2: [0, 0, -9.80665]`), permitindo tanto gravidade padrão quanto variações controladas ($g = 9{,}81$ ou $10{,}0\;\mathrm{m/s^2}$ ou ações pseudo-estáticas laterais) com total rastreabilidade.

### 1.2 Referencial local de barras
- Eixo local $x$: vetor unitário do nó inicial (`startNodeId`) ao nó final (`endNodeId`).
- Eixos locais $y$ e $z$: obtidos pela rotina determinística de referencial ortonormal dextrógiro de `V0.2.0` (`referenceZ`, `rollRad`), respeitando a rotação efetiva da seção (`section.placement.rotationRad` → reflexão → `member.sectionRotationRad`) corrigida em `FIX-M01`.
- Cargas em barras devem declarar explicitamente seu sistema de referência (`frame`):
  - `global`: forças expressas em $(X, Y, Z)$ globais aplicadas ao longo do **comprimento real** da barra;
  - `global-projected`: forças globais projetadas sobre o comprimento projetado no plano perpendicular à direção da carga (essencial para sobrecarga de telhado/cobertura em barras inclinadas — ex.: carga vertical $q_Z$ por metro de projeção horizontal $\Delta s_{\text{proj}} = L \cos\theta$);
  - `local`: forças expressas nos eixos locais $(x, y, z)$ da barra;
  - `custom`: referencial ortonormal explícito $(u, v, w)$ validado.

### 1.3 Seis graus de liberdade por nó (reticulado espacial 3D)
Cada nó estrutural possui exatamente 6 graus de liberdade (DOFs):
- Translações: `ux`, `uy`, `uz` (unidades: $\mathrm{m}$, força conjugada em $\mathrm{N}$, rigidez de mola em $\mathrm{N/m}$).
- Rotações (regra da mão direita): `rx`, `ry`, `rz` (unidades: $\mathrm{rad}$, momento conjugado em $\mathrm{N\cdot m}$, rigidez de mola rotacional em $\mathrm{N\cdot m/rad}$).

---

## 2. Separação conceitual obrigatória: Apoios vs Liberações vs Vínculos Cinemáticos

Uma falha clássica de ferramentas estruturais simplificadas é misturar condições de contorno externas com liberações internas de elementos. No AKS V0.3.4, os três conceitos são **entidades distintas e mutuamente ortogonais**:

| Conceito | Entidade no modelo | Alvo | Referencial | Significado mecânico |
|---|---|---|---|---|
| **Apoio nodal (`Support`)** | `model.supports` | Nó (`nodeId`) | Global (padrão) ou referencial local inclinado (`frame`) | Restrição externa entre o nó e a fundação/meio externo: `fixed` (engaste), `pinned` (apoio fixo 2º gênero), `roller` (apoio móvel 1º gênero), `spring` (mola translacional/rotacional $k_i > 0$), `free`. *(Não linearidade unilateral — ex.: só compressão — permanece reservada como contrato futuro, bloqueada para solver linear.)* |
| **Liberação de extremidade (`Release`)** | `model.releases` | Barra (`memberId`) + extremidade (`start` ou `end`) | **Sempre local** da barra (`fx, fy, fz, mx, my, mz`) | Desacoplamento interno entre a extremidade da barra e o nó incidente: `rigid` (padrão), `released` (rótula / pino / deslizante), `partial-spring` (ligação semirrígida $k > 0$). Nunca restringe o nó em si; apenas altera a conexão barra–nó. |
| **Vínculo cinemático (`KinematicConstraint`, reservado)** | Contrato separado (não misturado em `supports`/`releases`) | Conjunto de nós (mestre–escravo, diafragma rígido, vínculo rígido) | Global ou plano de diafragma | Equação multiponto (MPC) impondo relação cinemática entre DOFs de nós distintos. Documentado na V0.3.4 como fronteira arquitetônica para não poluir `Support` nem `Release` antes da `V0.5.0`/`V0.7.0`. |

> **Regra de validação (V0.3.4 + V0.4.0):** Liberar todas as barras incidentes a um mesmo nó em um mesmo grau de liberdade (por exemplo, liberar `my` e `mz` em todas as barras de um nó rotulado sem mola) cria rotação livre do nó (mecanismo local). A `V0.3.4` deve registrar a liberação fielmente e sinalizar diagnóstico preventivo; a `V0.4.0` bloqueará a matriz singular antes do solver.

---

## 3. Taxonomia de ações e cargas

1. **Cargas nodais (`nodal-force`, `nodal-moment`):**
   - Força concentrada $(F_x, F_y, F_z)$ em $\mathrm{N}$ e momento concentrado $(M_x, M_y, M_z)$ em $\mathrm{N\cdot m}$ aplicados a um nó (`nodeId`), em referencial `global` ou `custom`.
2. **Cargas distribuídas em barras (`member-distributed-uniform`, `member-distributed-trapezoidal`):**
   - Uniforme: vetor constante $\vec{q}$ ($\mathrm{N/m}$) ou momento distribuído $\vec{m}$ ($\mathrm{N\cdot m/m}$) em $[a, b]$ (padrão $[0, 1]$ relativo ou metros absolutos).
   - Trapezoidal / triangular: valores iniciais $\vec{q}_1$ na posição $a$ e finais $\vec{q}_2$ na posição $b$ ($0 \le a < b \le L_{\text{eff}}$), onde o caso triangular ocorre naturalmente quando $\vec{q}_1 = \vec{0}$ ou $\vec{q}_2 = \vec{0}$.
   - Suporte explícito a coordenadas **relativas** ($s \in [0, 1]$) e **absolutas** ($x \in [0, L_{\text{eff}}]$), preservando a intenção paramétrica quando o nó da barra é movido (com validação caso uma posição absoluta ultrapasse o novo comprimento!).
3. **Cargas concentradas ao longo de barras (`member-point-force`, `member-point-moment`):**
   - Força $\vec{F}$ ($\mathrm{N}$) ou momento $\vec{M}$ ($\mathrm{N\cdot m}$) aplicado em posição $s \in [0, 1]$ ou $x \in [0, L_{\text{eff}}]$ ao longo da barra.
4. **Peso próprio (`self-weight`):**
   - Declarado como **gerador explícito vinculado a um `LoadCase`** (ex.: `SelfWeightGenerator` com `gravityVectorMS2`, `factor`, escopo `all-members` ou conjunto explícito `memberIds`).
   - Derivado dinamicamente de:
     $$\vec{q}_{\text{sw},i} = f_{\text{sw}} \cdot \rho_i \cdot A_i \cdot \vec{g}$$
     exigindo `material.readiness.selfWeight === true` ($\rho_i \ge 0$ válido) e `section.calculated.area.value > 0`.
   - **Nunca** fabrica $\rho$ nem $A$ quando ausentes: barras sem material/seção válidos geram diagnóstico explícito `incomplete-self-weight` em vez de assumir massa zero silenciosamente.
5. **Ações térmicas (`member-thermal`):**
   - Variação uniforme de temperatura $\Delta T_0$ ($\mathrm{K}$) — gera deformação axial livre $\varepsilon_0 = \alpha_T \Delta T_0$.
   - Gradientes térmicos através da seção $\Delta T_y$ (entre faces $+y/-y$) e $\Delta T_z$ (entre faces $+z/-z$) em $\mathrm{K}$ (ou gradiente explícito $\partial T/\partial y$, $\partial T/\partial z$ em $\mathrm{K/m}$) — exigem `material.analysis.thermalExpansionPerK` e altura/largura efetiva da seção ($h_y, h_z$ a partir do bounding box da seção na orientação efetiva da barra).

---

## 4. Comprimento efetivo de barras com offsets rígidos (`endOffsetsM`)

O contrato `StructuralMember` já prevê `endOffsetsM?: { start?: Vector; end?: Vector }` (e `member.ts:35` já zera `totalLength` quando `endOffsetsM` está presente). A `V0.3.4` deve adotar uma política explícita e auditável:

- **Comprimento eixo-a-eixo (centerline):** $L_{\text{cl}} = \|\mathbf{P}_{\text{end}} - \mathbf{P}_{\text{start}}\|$.
- **Comprimento livre efetivo (clear span):** $L_{\text{eff}} = \|(\mathbf{P}_{\text{end}} + \vec{e}_{\text{end}}) - (\mathbf{P}_{\text{start}} + \vec{e}_{\text{start}})\|$, validando $L_{\text{eff}} > L_{\min}$ e ausência de inversão de orientação ($\vec{u}_{\text{eff}} \cdot \vec{u}_{\text{cl}} > 0$).
- **Política de aplicação de cargas em barras com offsets:**
  - Cada carga de barra e o gerador de peso próprio registram `spanBasis: "clear-span" | "centerline"` (padrão `"clear-span"` para cargas distribuídas físicas e peso próprio, prevenindo sobreposição de volume nas zonas rígidas de nós viga–pilar; `"centerline"` disponível explicitamente para compatibilidade com modelos analíticos IFC sem zonas rígidas).
  - As posições $a, b$ de cargas parciais e pontuais são sempre validadas contra o `spanBasis` declarado.

---

## 5. Casos de carga, combinações, rastreabilidade e prevenção de peso próprio duplicado

### 5.1 Casos de carga (`LoadCase`) e Combinações (`LoadCombination`)
- Todo `Load` pertence obrigatoriamente a um `caseId` existente (sem cargas órfãs).
- Categorias iniciais de `LoadCase`: `dead` (permanente), `self-weight` (peso próprio dedicado), `live` (sobrecarga/acidental), `wind` (vento), `snow` (neve), `thermal` (temperatura), `seismic` (sísmica), `other`.
- `LoadCombination` define superposição linear $\sum_k \gamma_k \cdot \text{Case}_k$ com etiqueta normativa/estado limite (`ULS` / `SLS` / `custom`) sem embutir verificações normativas automáticas ainda.
  - **Restrição explícita:** Apenas combinações lineares são suportadas enquanto o futuro solver for linear elástico.

### 5.2 Identidade de cargas geradas e rastreabilidade físico → nodal equivalente
- Cargas declaradas pelo usuário ou importadas de IFC possuem ID estável persistido em `model.loads`.
- Cargas **derivadas automaticamente** (como o peso próprio por barra gerado a partir de um `SelfWeightAction`) **não** devem ser duplicadas manualmente como entradas estáticas mutáveis em `model.loads` (o que quebraria a sincronização ao trocar uma seção ou material!). Em vez disso:
  - Persiste-se a **definição declarativa** da ação de peso próprio (`id` estável, `caseId`, `factor`, `gravityMS2`, `spanBasis`, `scope`).
  - A expansão por barra produz registros determinísticos em memória com ID estável derivado (`derived:sw:${actionId}:${memberId}`) contendo `sourceActionId`, `memberId`, `materialId`, `sectionId`, `materialRevision`, `sectionRevision`, `qNm` e `totalWeightN`.
- **Rastreabilidade para a `V0.5.0` (Equivalent Nodal Loads):** Toda futura conversão de cargas ao longo de barras em forças nodais equivalentes de engastamento perfeito (`FixedEndForces`) deverá referenciar `{ loadId | derivedLoadId, caseId, memberId, spanBasis, formula: "euler-bernoulli-prismatic" }` para permitir auditoria de equilíbrio global ($\sum F_{\text{aplicadas}} + \sum R_{\text{apoios}} = 0$) na `V0.6.0`.

### 5.3 Prevenção de duplicação de peso próprio (crítico em engenharia)
Duplicar peso próprio é um dos erros de modelagem mais frequentes em projetos estruturais. A `V0.3.4` deve implementar **três barreiras explícitas**:
1. **Unicidade por `LoadCase`:** No máximo uma ação `self-weight` ativa por `LoadCase` sobre a mesma barra (com erro de validação `duplicate-self-weight-in-case` caso duas ações cubram a mesma barra no mesmo caso).
2. **Alarme em combinações (`duplicate-self-weight-in-combination`):** Se uma `LoadCombination` combinar dois ou mais `LoadCase` que contenham ações `self-weight` sobrepondo a mesma barra com fatores $\neq 0$, emitir diagnóstico `warning` explícito listando os casos sobrepostos e a soma efetiva dos fatores de gravidade (ex.: `1.4 + 1.4 = 2.8g`).
3. **Detecção de carga permanente manual sobreposta (`overlapping-dead-load-hint`):** Quando uma barra possuir peso próprio automático ativo **e** carga distribuída manual na categoria `dead` no mesmo caso, sinalizar `info` no Inspector para que o engenheiro confirme se a parcela manual representa apenas revestimento/permanente adicional (SDL — *superimposed dead load*) e não o peso próprio novamente.

---

## 6. Independência do solver e fronteiras com etapas futuras

- **O que a V0.3.4 implementa:** Contrato de dados, comandos transacionais + Undo/Redo, validação pré-cálculo de cargas/apoios/liberações, gerador determinístico de peso próprio, simbologia 3D (setas de força, duplas setas de momento, polígonos de carga distribuída, cones/molas de apoio, círculos de rótula em extremidades), tabelas de casos/combinações, interpretação de `IfcStructuralLoad*`/`IfcBoundaryCondition` já retidos pelo `ifc-adapter.ts` e persistência em `*.aks.json`.
- **O que a V0.3.4 NÃO implementa:** Análise matricial, condensação estática de liberações, forças nodais equivalentes numéricas de solver, verificação de mecanismo cinemático por rank de matriz (`V0.4.0`), deslocamentos/reações/diagramas (`V0.5.0`–`V0.6.0`), nem envelopes normativos automáticos.
