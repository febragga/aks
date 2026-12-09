# AKS V0.3.4 — Especificação Matemática (Sem Solver)

- **Fronteira inviolável:** Esta especificação define exclusivamente a matemática de **definição, validação, decomposição de offsets, peso próprio, ações térmicas livres, resultantes estáticas de verificação e superposição linear de ações**. **Não** define matriz de rigidez, forças nodais equivalentes de engastamento perfeito, condensação de liberações nem resolução de deslocamentos/reações (escopo exclusivo da `V0.5.0`).

---

## 1. Análise rigorosa de `endOffsetsM` e Comprimento Aplicável

### 1.1 Crítica à formulação simplista e definição adotada
Em `model.ts:67`, `StructuralMember.endOffsetsM?: { start?: Vector; end?: Vector }` armazena dois vetores 3D em metros (no sistema global Z-up ou local — política abaixo exige definição explícita em **coordenadas globais SI** compatível com `StructuralNode.position`, onde `start` é o deslocamento a partir de $\mathbf{P}_A$ e `end` é o deslocamento a partir de $\mathbf{P}_B$).

Seja $\vec{d} = \mathbf{P}_B - \mathbf{P}_A$, $L_{\text{cl}} = \|\vec{d}\| > \varepsilon_{\text{geom}}$ e $\hat{x} = \vec{d} / L_{\text{cl}}$.
Decompomos cada vetor de offset $\vec{e}_A = \text{endOffsetsM.start} \text{ (ou } \vec{0}\text{)}$ e $\vec{e}_B = \text{endOffsetsM.end} \text{ (ou } \vec{0}\text{)}$ nas componentes **axial** (ao longo de $\hat{x}$) e **transversal** (excentricidade perpendicular a $\hat{x}$):
$$a_A = \vec{e}_A \cdot \hat{x}, \qquad \vec{e}_{A,\perp} = \vec{e}_A - a_A \hat{x}$$
$$a_B = -\vec{e}_B \cdot \hat{x}, \qquad \vec{e}_{B,\perp} = \vec{e}_B - (-a_B) \hat{x}$$
*(Convenção de sinal: um encurtamento rígido no nó inicial aponta no sentido $+\hat{x}$, logo $a_A > 0$; um encurtamento rígido no nó final aponta no sentido $-\hat{x}$, logo $a_B > 0$.)*

### 1.2 Critérios de validade de `resolveMemberSpan(member, startPos, endPos, tol)`
1. **Sem `endOffsetsM` (ou ambos nulos):**
   - `status: "valid"`, `centerlineLengthM = L_cl`, `clearLengthM = L_cl`, `effectiveStart = P_A`, `effectiveEnd = P_B`, `eccentricityM = 0`.
2. **Offsets estritamente colineares ($\|\vec{e}_{A,\perp}\| \le \varepsilon_{\text{tol}}$ e $\|\vec{e}_{B,\perp}\| \le \varepsilon_{\text{tol}}$):**
   - Exigir encurtamento não negativo ($a_A \ge -\varepsilon_{\text{tol}}$ e $a_B \ge -\varepsilon_{\text{tol}}$; offsets que *estendem* além dos nós são rejeitados como `invalid-end-offset`).
   - Comprimento livre: $L_{\text{clear}} = L_{\text{cl}} - a_A - a_B$.
   - Exigir $L_{\text{clear}} > \max(\varepsilon_{\text{tol}}, 10^{-6}\;\mathrm{m})$ (caso contrário, zonas rígidas se sobrepõem ou invertem o eixo → `status: "invalid"`, diagnóstico `error:invalid-offset-clear-span`).
   - Pontos efetivos: $\mathbf{P}'_A = \mathbf{P}_A + a_A \hat{x}$, $\mathbf{P}'_B = \mathbf{P}_B - a_B \hat{x}$.
3. **Offsets não colineares ($\|\vec{e}_{A,\perp}\| > \varepsilon_{\text{tol}}$ ou $\|\vec{e}_{B,\perp}\| > \varepsilon_{\text{tol}}$):**
   - **Proibido** usar $\|\mathbf{P}'_B - \mathbf{P}'_A\|$ como comprimento efetivo da barra, pois excentricidades transversais inclinam artificialmente o eixo e induzem momentos de excentricidade que não podem ser modelados por mero encurtamento de vão!
   - Resultado: `status: "eccentric-unsupported"`, `clearLengthM = null`, preserva `endOffsetsM` intacto, emite diagnóstico `warning:unsupported-eccentric-offset`, e **bloqueia** cálculos derivados sobre `spanBasis: "clear-span"` (como peso próprio e cargas em clear-span), evitando silenciar erro físico.

---

## 2. Self-Weight Engine (`q = ρ · A · g · fator`)

Para cada ação `SelfWeightAction` com vetor gravidade $\vec{g} \in \mathbb{R}^3$ ($\mathrm{m/s^2}$, padrão $[0, 0, -9{,}80665]$), fator finito $f \in \mathbb{R}$ (padrão $1{,}0$), `spanBasis` e `scope`:

1. **Validação da ação:**
   - $\vec{g}$ finito com $\|\vec{g}\| > 0$; $f$ finito (nota: $f = 0$ é permitido com aviso `info:zero-factor-self-weight`, produzindo $\vec{q} = \vec{0}$).
2. **Avaliação por barra $m$ no escopo:**
   - Excluir tipos não prismáticos sem massa de barra (`rigid-link`, `spring`) com registro explícito; barras `cable`, `beam`, `column`, `frame`, `truss`, `generic` são avaliadas normalmente.
   - Obter área $A_m$ de `evaluateSection(section).calculated.area.value` (exigir $A_m > 0$ finito) e massa específica $\rho_m$ de `evaluateMaterial(material).analysis.densityKgM3` (exigir `readiness.selfWeight === true` e $\rho_m \ge 0$ finito).
     - *Nota física fundamental:* $\rho_m$ é utilizado diretamente com o vetor $\vec{g}$ da ação ($\vec{q}_m = \rho_m A_m f \vec{g}$), garantindo consistência quando o engenheiro altera $\vec{g}$ (por exemplo, $g = 10\;\mathrm{m/s^2}$ ou gravidade inclinada), **sem** misturar o $g_0 = 9{,}80665$ interno do material! Se o material tiver declarado apenas `unitWeightNPerM3` ($\gamma$), `evaluateMaterial` já fornece $\rho_m = \gamma / g_0$ e $\vec{q}_m = \rho_m A_m f \vec{g}$ mantém-se exato.
   - Obter comprimento $L_m$ conforme `spanBasis` via `resolveMemberSpan` (se `clearLengthM === null` em `clear-span`, bloquear a barra com `warning:incomplete-self-weight`).
   - Carga linear distribuída global ($\mathrm{N/m}$):
     $$\vec{q}_m = (\rho_m \cdot A_m \cdot f) \cdot \vec{g}$$
   - Resultante total da barra ($\mathrm{N}$):
     $$\vec{F}_m = \vec{q}_m \cdot L_m$$
   - Centro de aplicação da resultante: ponto médio $\mathbf{P}_{\text{mid}} = \frac{1}{2}(\mathbf{P}'_A + \mathbf{P}'_B)$ (no `spanBasis` ativo).
3. **Invalidação e recálculo:**
   - Como `DerivedMemberSelfWeight` é derivado puramente de `(model.members, model.nodes, model.sections, model.materials, model.loads)` em `structuralQuery`, qualquer alteração em material, $\rho$, seção, área, coordenadas nodais, offsets, $\vec{g}$, fator ou escopo atualiza automaticamente $\vec{q}_m$ e $\vec{F}_m$ sem risco de dessincronização.

---

## 3. Resultantes Estáticas de Cargas (Verificação Independente — Sem Solver)

Para validação física, inspeção no UI e futura checagem de equilíbrio global ($\sum \vec{F} + \sum \vec{R} = \vec{0}$) na `V0.6.0`, a `V0.3.4` calcula a **resultante estática global** $(\vec{F}_{\text{res}}, \vec{M}_{O,\text{res}})$ em torno da origem global $O = [0, 0, 0]$ para cada carga, cada caso de carga e cada combinação linear:

1. **Carga nodal (`point` em nó $\mathbf{P}$):**
   $$\vec{F}_{\text{res}} = \vec{F}_G, \qquad \vec{M}_{O,\text{res}} = \mathbf{P} \times \vec{F}_G + \vec{M}_G$$
2. **Carga pontual em barra (`point` na posição física $s \in [0, L]$):**
   - Ponto de aplicação $\mathbf{P}(s) = \mathbf{P}'_A + s \hat{x}$:
   $$\vec{F}_{\text{res}} = \vec{F}_G, \qquad \vec{M}_{O,\text{res}} = \mathbf{P}(s) \times \vec{F}_G + \vec{M}_G$$
3. **Carga distribuída trapezoidal/triangular/uniforme (`line` no trecho $[s_1, s_2] \subseteq [0, L]$, $\Delta s = s_2 - s_1 > 0$):**
   - Fator métrico $\kappa = 1$ (`true`) ou $\kappa = \kappa_{\text{proj}}$ (`projected`).
   - Vetores globais equivalentes por metro real: $\vec{q}_1 = \kappa \vec{q}_{1,G}$, $\vec{q}_2 = \kappa \vec{q}_{2,G}$, $\vec{m}_1 = \kappa \vec{m}_{1,G}$, $\vec{m}_2 = \kappa \vec{m}_{2,G}$.
   - Força resultante exata (integração analítica do trapézio):
     $$\vec{F}_{\text{res}} = \frac{\vec{q}_1 + \vec{q}_2}{2}\,\Delta s$$
   - Momento resultante exato em torno da origem global $O$ (integrando $\int_{s_1}^{s_2} (\mathbf{P}'_A + s\hat{x}) \times \vec{q}(s)\,ds + \int_{s_1}^{s_2} \vec{m}(s)\,ds$):
     $$\vec{M}_{O,\text{res}} = \mathbf{P}'_A \times \vec{F}_{\text{res}} + \Delta s\,\hat{x} \times \left(\frac{2s_1 + s_2}{6}\vec{q}_1 + \frac{s_1 + 2s_2}{6}\vec{q}_2\right) + \frac{\vec{m}_1 + \vec{m}_2}{2}\,\Delta s$$
   - *Observação de ouro:* Esta fórmula fechada vale para **qualquer vetor 3D trapezoidal com componentes variáveis** (inclusive quando $\vec{q}_1$ e $\vec{q}_2$ têm direções diferentes ou sentidos opostos, caso em que $\vec{F}_{\text{res}}$ pode ser $\vec{0}$ com binário $\vec{M}_{O,\text{res}} \neq \vec{0}$!), sem nunca dividir por $\|\vec{F}_{\text{res}}\|$!
4. **Superposição linear em `LoadCombination`:**
   $$\vec{F}_{\text{comb}} = \sum_k \gamma_k \vec{F}_{\text{case},k}, \qquad \vec{M}_{O,\text{comb}} = \sum_k \gamma_k \vec{M}_{O,\text{case},k}$$
   - Verificação de cancelamento catastrófico / overflow: verificar `Number.isFinite` em todas as somas.

---

## 4. Ações Térmicas: Deformação Livre vs Forças (Sem Solver)

> **Fronteira física obrigatória:** Uma ação térmica é uma **deformação imposta livre**, **não** uma força externa aplicada! Em uma estrutura isostática, $\Delta T$ gera deslocamento livre com **zero** esforço interno e **zero** reação; em uma estrutura hiperestática, gera esforços que dependem das condições de contorno e rigidez global. Portanto, na `V0.3.4` **não se calculam forças térmicas, tensões nem momentos fletores térmicos**!

O que a `V0.3.4` avalia com rigor matemático (exigindo `material.analysis.thermalExpansionPerK` $\alpha_T$ válido e finito):

1. **Deformação axial livre uniforme ($\Delta T_0$ em $\mathrm{K}$):**
   $$\varepsilon_{0,\text{free}} = \alpha_T \cdot \Delta T_0, \qquad \Delta L_{\text{free}} = \varepsilon_{0,\text{free}} \cdot L_{\text{eff}}$$
   - Válida para qualquer material isotrópico com $\alpha_T$ declarado (mesmo sem seção geométrica, pois $\varepsilon_0$ independe de $A$!).
2. **Curvaturas térmicas livres ($\kappa_{y,\text{free}}, \kappa_{z,\text{free}}$ em $\mathrm{rad/m}$):**
   - **Caso A (`gradientBasis: "gradient-k-per-m"`):** O usuário ou IFC declara diretamente o gradiente térmico $g_y = \partial T / \partial y$ e $g_z = \partial T / \partial z$ ($\mathrm{K/m}$):
     $$\kappa_{z,\text{free}} = -\alpha_T g_y, \qquad \kappa_{y,\text{free}} = +\alpha_T g_z$$
     *(Convenção de curvatura dextrógira de Euler-Bernoulli: aquecimento da face $+z$ em relação a $-z$ gera $\varepsilon(z) = \alpha_T g_z z$, logo a barra curva-se em torno de $+y$ com $w''(x) = -\alpha_T g_z$.)*
   - **Caso B (`gradientBasis: "face-delta-k"`):** O usuário declara $\Delta T_y = T(+y) - T(-y)$ e $\Delta T_z = T(+z) - T(-z)$ em $\mathrm{K}$. Exige **dimensões efetivas da seção** $(h_y, h_z)$ projetadas nos eixos locais $(y, z)$ da barra (a partir do contorno transformado por `placement.rotationRad` → reflexão → `sectionRotationRad`):
     $$g_y = \frac{\Delta T_y}{h_y}, \qquad g_z = \frac{\Delta T_z}{h_z} \qquad (h_y > 0,\; h_z > 0)$$
   - **Restrições explícitas (bloqueio honesto):**
     - Materiais não isotrópicos (`linear-orthotropic`, `composite`, `unspecified`) ou sem $\alpha_T$: ação térmica é **armazenada/representada**, mas `freeStrainEvaluation = null` com diagnóstico `warning:thermal-missing-alpha` ou `warning:thermal-unsupported-constitutive-model`.
     - Gradiente em `face-delta-k` sem seção geométrica válida: `freeCurvature = null` com `warning:thermal-missing-section-depth`.
     - A resultante estática de uma ação térmica na tabela de equilíbrio de forças externas é **identicamente $(\vec{0}, \vec{0})$** (jamais somar força térmica fictícia ao equilíbrio externo!).

---

## 5. Detecção de Duplicação de Peso Próprio e Diagnósticos Preventivos

1. **Duplicação intra-caso (`error:duplicate-self-weight-in-case`):** Para cada `LoadCase`, mapear o conjunto de barras cobertas por cada `SelfWeightAction` com `factor !== 0`. Se uma mesma barra $m$ aparecer em $\ge 2$ ações `self-weight` no mesmo `LoadCase`, emitir `error` com a lista das ações conflitantes.
2. **Sobreposição inter-casos em combinação (`warning:duplicate-self-weight-in-combination`):** Para cada `LoadCombination`, para cada barra $m$, calcular a soma ponderada de ações `self-weight`:
   $$W_{\text{sw}}(m) = \sum_{k : \gamma_k \neq 0} \sum_{a \in \text{SW}(k, m)} \gamma_k \cdot f_a$$
   Se mais de um `LoadCase` distinto com $\gamma_k \neq 0$ contribuir com `self-weight` não nulo para a mesma barra $m$, emitir `warning` listando os casos sobrepostos e o multiplicador efetivo acumulado (nunca bloquear automaticamente casos legítimos especiais, mas alertar com total transparência).
3. **Coexistência com carga permanente manual (`dead`):** **Não é erro nem prova de duplicação** (revestimentos, contrapiso, alvenaria e instalações da ABNT NBR 6120:2019 são cargas permanentes legítimas sobrepostas ao peso próprio!). Exibir apenas nota informativa discreta (`info`) no Self-Weight Inspector quando houver peso próprio + carga `dead` no mesmo caso, diferenciando claramente *Peso Próprio Automático* de *Permanente Adicional (SDL)*.
4. **Mecanismo local de liberações (`warning:local-release-mechanism-hint`):**
   - Para cada barra: se `rx` (torção) for liberado (`free`) em **ambas** as extremidades (`start` e `end`), ou `tx` (axial) for liberado em ambas as extremidades → emitir `warning` (giro/deslizamento livre de corpo rígido da barra!).
   - Para cada nó: se **todas** as barras incidentes ($k \ge 1$) liberarem o mesmo DOF rotacional globalmente alinhado (ex.: todas as barras chegam com rótula biaxial `ry, rz` e torção ou sem rigidez rotacional em um eixo) e o nó não tiver apoio rotacional naquela direção → emitir `warning` preventivo (a checagem algébrica completa por rank/rigidez pertence à `V0.4.0`).
