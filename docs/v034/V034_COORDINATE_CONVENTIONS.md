# AKS V0.3.4 — Convenções de Coordenadas, Projeções e Transformações (Polares vs Axiais)

- **Escopo:** Regras matemáticas rigorosas e sem ambiguidade para sistemas de coordenadas, distinção entre eixos locais da barra e eixos da seção, transformação de vetores polares (forças) vs vetores axiais (momentos), reflexão/espelhamento e comprimento projetado.

---

## 1. Hierarquia dos quatro sistemas de coordenadas

O AKS distingue explicitamente **quatro** sistemas de coordenadas ortonormais dextrógiros ($\det Q = +1$):

| Sistema | Definição | Onde se aplica na V0.3.4 |
|---|---|---|
| **1. Global (WCS)** `G = (X, Y, Z)` | Sistema cartesiano Z-up dextrógiro em SI (`+Z` para cima; gravidade padrão $\vec{g}_0 = [0, 0, -9{,}80665]\;\mathrm{m/s^2}$). | Coordenadas nodais, apoios globais, cargas nodais/distribuídas com `frame: "global"`, peso próprio, resultantes globais. |
| **2. Local da barra** `L = (x, y, z)` | Definido exclusivamente por `memberGeometry(start, end, referenceZ, rollRad)` em [`geometry.ts:169-184`](../../aks/src/lib/aks/structural/geometry.ts#L169-L184): $\hat{x} = \frac{\mathbf{P}_{\text{end}} - \mathbf{P}_{\text{start}}}{\|\mathbf{P}_{\text{end}} - \mathbf{P}_{\text{start}}\|}$, $\hat{y}_0 = \widehat{\vec{z}_{\text{ref}} \times \hat{x}}$, rotação por `rollRad` em torno de $\hat{x}$, $\hat{z} = \hat{x} \times \hat{y}$. | **Liberações de extremidade (`MemberRelease`)**, **cargas locais de barra (`frame: "local"`)**, e posição longitudinal $s \in [0, L]$ ao longo do eixo. |
| **3. Eixos efetivos da seção** `S = (x, y_s, z_s)` | Obtido aplicando ao perfil transversal a cadeia `section.placement.rotationRad` → reflexão (`sectionReflected`) → `member.sectionRotationRad` no plano $(y, z)$ local da barra. | Cálculo de rigidezes $(EI_y, EI_z, EI_{yz})$ (`FIX-M01`) e extração das dimensões efetivas $(h_y, h_z)$ do bounding box da seção para gradientes térmicos ($\Delta T_y, \Delta T_z$). |
| **4. Frame customizado** `C = (u, v, w)` | `Frame` ortonormal dextrógiro explícito (`\|u\| = \|v\| = \|w\| = 1`, `u·v = v·w = w·u = 0`, `(u × v)·w = +1`, tolerância $10^{-6}$). | Apoios inclinados (`Support.frame`) e cargas com `frame: Frame`. |

### Regra crítica — Independência entre `L` (barra) e `S` (seção)
**Não utilize automaticamente `sectionRotationRad` ou `section.placement.rotationRad` como rotação do referencial de aplicação das cargas locais ou das liberações de extremidade!**
- Ao reorientar uma seção (`sectionRotationRad`), o usuário altera a orientação geométrica do perfil (e portanto $EI_y, EI_z, EI_{yz}$ e as cotas térmicas $h_y, h_z$ projetadas nos eixos locais $(y, z)$ da barra).
- As liberações (`MemberRelease`) e as cargas com `frame: "local"` permanecem referidas ao **referencial local da barra `L`** (`memberGeometry`), assim como em SAP2000/Robot/RFEM quando o perfil é girado sem alterar o eixo local da barra, evitando rotações silenciosas e inesperadas de carregamentos já aplicados.
- Quando a seção for reorientada sobre uma barra que possua `member-thermal` com gradiente (`face-delta-k`), as dimensões $h_y, h_z$ projetadas em `L` são recalculadas e o Inspector exibe um aviso informativo de reavaliação térmica.

---

## 2. Transformação entre bases (rotações próprias, $\det Q = +1$)

Seja $Q = [\hat{e}_1 \;\; \hat{e}_2 \;\; \hat{e}_3]$ a matriz $3\times 3$ cujas colunas são os vetores unitários do referencial local/customizado expressos em coordenadas globais (`G`). Como toda base válida do AKS é ortonormal dextrógira ($Q^T Q = I$ e $\det Q = +1$):
- **Local/Custom → Global:** $\vec{v}_G = Q \vec{v}_L = v_1 \hat{e}_1 + v_2 \hat{e}_2 + v_3 \hat{e}_3$ (`transformDirection(frame, v)`).
- **Global → Local/Custom:** $\vec{v}_L = Q^T \vec{v}_G = (\vec{v}_G \cdot \hat{e}_1,\; \vec{v}_G \cdot \hat{e}_2,\; \vec{v}_G \cdot \hat{e}_3)$.

Para **rotações próprias** ($\det R_{\text{rot}} = +1$), tanto vetores **polares** (forças $\vec{F}$) quanto vetores **axiais** (momentos $\vec{M}$) transformam-se identicamente:
$$\vec{F}'_G = R_{\text{rot}} \vec{F}_G, \qquad \vec{M}'_G = R_{\text{rot}} \vec{M}_G$$

---

## 3. Reflexão / Espelhamento ($\det R = -1$): Vetores Polares vs Vetores Axiais

> **Restrição física inviolável:** Força ($\vec{F}$) é um **vetor polar**; momento ($\vec{M} = \vec{r} \times \vec{F}$) é um **vetor axial (pseudovetor)**. Sob uma reflexão através de um plano com normal unitária $\hat{n}$, cuja matriz é $R = I - 2\hat{n}\hat{n}^T$ ($\det R = -1$):

1. **Em coordenadas globais (`G`):**
   - **Força (polar):**
     $$\vec{F}'_G = R\vec{F}_G = \vec{F}_G - 2(\vec{F}_G \cdot \hat{n})\hat{n}$$
   - **Momento (axial / pseudovetor):**
     $$\vec{M}'_G = (\det R)\, R\vec{M}_G = -R\vec{M}_G = -\vec{M}_G + 2(\vec{M}_G \cdot \hat{n})\hat{n}$$
   - *Verificação imediata:* Espelhando uma viga ao longo de $X$ através do plano $YZ$ ($\hat{n} = [1, 0, 0]$): uma força vertical $\vec{F} = [0, 0, -10]$ permanece $[0, 0, -10]$, enquanto um momento fletor $\vec{M} = [0, +5, 0]$ (que tende a tracionar a face inferior em $+X$) inverte-se para $[0, -5, 0]$ porque $\vec{r}' \times \vec{F}' = (-r_x \hat{i}) \times (F_z \hat{k}) = +r_x F_z \hat{j} = -(\vec{r} \times \vec{F})$! Aplicar $R\vec{M}$ erroneamente preservaria $[0, +5, 0]$ e inverteria fisicamente o sinal da flexão espelhada!

2. **Em coordenadas locais da barra (`L`) após `mirror-entities`:**
   - Conforme verificado em [`commands.ts:1080-1089`](../../aks/src/lib/aks/structural/commands.ts#L1080-L1089), ao espelhar uma barra preservando base dextrógira:
     $$\hat{x}' = R\hat{x}, \qquad \hat{z}' = R\hat{z}, \qquad \hat{y}' = \hat{z}' \times \hat{x}' = (R\hat{z}) \times (R\hat{x}) = (\det R) R(\hat{z} \times \hat{x}) = -R\hat{y}$$
   - Projetando $\vec{F}'_G = R\vec{F}_G$ e $\vec{M}'_G = -R\vec{M}_G$ na nova base local dextrógira $(\hat{x}', \hat{y}', \hat{z}')$:
     - **Força local:** $(f_x, f_y, f_z) \longmapsto (+f_x,\; -f_y,\; +f_z)$
     - **Momento local:** $(m_x, m_y, m_z) \longmapsto (-m_x,\; +m_y,\; -m_z)$
   - **Liberações locais (`MemberRelease`):** Como a reflexão preserva a correspondência eixo-a-eixo ($|\hat{x}'| = |R\hat{x}|$, $|\hat{y}'| = |-R\hat{y}|$, $|\hat{z}'| = |R\hat{z}|$) e a rigidez de mola depende apenas do módulo (simétrica), os 6 DOFs da liberação (`tx..rz`) em `start`/`end` mantêm-se nos mesmos eixos locais e mesmas extremidades (a menos que a orientação `start`/`end` seja invertida).
   - **Apoio com `frame` customizado (`Support.frame`):** Para manter o referencial do apoio **dextrógiro** após espelhamento, reflete-se a origem e dois eixos ($\hat{x}' = R\hat{x}$, $\hat{z}' = R\hat{z}$) e reconstrói-se $\hat{y}' = \hat{z}' \times \hat{x}' = -R\hat{y}$; como as condições de apoio (`fixed`/`free`/`spring`) são bilaterais/simétricas em cada eixo, `conditions` preservam-se sem perda de handedness.

---

## 4. Separação entre Referencial de Componentes (`frame`) e Comprimento Projetado (`lengthMetric`)

> **Regra fundamental:** `frame` define em qual base os números $(q_1, q_2, q_3)$ do vetor de carga estão expressos. `lengthMetric` define se a intensidade $q$ (em $\mathrm{N/m}$) é integrada por metro de **comprimento real** ($ds$) ou por metro de **comprimento projetado** ($ds_{\text{proj}}$) sobre um plano perpendicular a um **eixo de projeção explícito** $\hat{p}$.

### Proibição de projeção implícita a partir de vetor variável
Em uma carga trapezoidal/vetorial com múltiplos componentes simultâneos (ex.: $\vec{q}_1 = [3, 0, -10]$, $\vec{q}_2 = [5, 2, -10]$), a direção de $\vec{q}(s)$ **varia ao longo da barra**! Portanto:
- **É proibido** inferir a direção de projeção automaticamente a partir de $\vec{q}(s)$!
- Toda carga com `lengthMetric.kind === "projected"` **deve declarar explicitamente `projectionAxis`** (`"global-x" | "global-y" | "global-z" | Vector` unitário em coordenadas globais).

### Formulação matemática da projeção
Seja $\hat{x}$ o vetor unitário axial da barra em coordenadas globais e $\hat{p}$ o vetor unitário de projeção global (normal ao plano de projeção $\Pi_{\hat{p}}$). A componente de $\hat{x}$ contida no plano $\Pi_{\hat{p}}$ tem norma:
$$\kappa_{\text{proj}} = \|\hat{x} - (\hat{x} \cdot \hat{p})\hat{p}\| = \sqrt{\max\big(0,\; 1 - (\hat{x} \cdot \hat{p})^2\big)} = \sin\alpha \in [0, 1]$$
onde $\alpha$ é o ângulo entre o eixo da barra $\hat{x}$ e o eixo de projeção $\hat{p}$.

- **Caso clássico (sobrecarga/neve vertical sobre água de telhado inclinada de $\theta$ em relação à horizontal):**
  - Eixo de projeção $\hat{p} = [0, 0, 1]$ (`"global-z"`), barra inclinada de $\theta$ com o plano horizontal $XY \implies \hat{x} \cdot \hat{p} = \sin\theta \implies \kappa_{\text{proj}} = \cos\theta$.
  - Comprimento projetado do trecho $[s_1, s_2]$: $\Delta s_{\text{proj}} = \kappa_{\text{proj}} (s_2 - s_1)$.
  - Intensidade equivalente por metro de comprimento real da barra:
    $$\vec{q}_{\text{true}}(s) = \kappa_{\text{proj}} \cdot \vec{q}_{\text{proj}}(s)$$
- **Guarda de degenerescência (barra paralela ao eixo de projeção):**
  - Quando $\kappa_{\text{proj}} \le 10^{-8}$ (ex.: carga projetada vertical `"global-z"` aplicada a um pilar vertical!): $\Delta s_{\text{proj}} = 0$, a carga resultante é identicamente nula ($\vec{0}$) e o motor **emite diagnóstico `warning:projected-load-parallel-to-member`** (sem gerar divisão por zero nem NaN!).

---

## 5. Política de transformação de ações, apoios e liberações por comando de modelagem

| Operação (`commands.ts`) | `StructuralSupport` | `MemberRelease` | `StructuralLoad` (nodal / barra / térmico / peso próprio) |
|---|---|---|---|
| **`move-entities`** | Acompanha o nó; `frame` (se houver) translada `origin` preservando eixos. | Acompanha a barra. | Cargas nodais acompanham o nó. Cargas em barra com `positionBasis: "relative"` escalam proporcionalmente; com `"absolute-m"` são revalidadas contra o novo $L_{\text{eff}}$ (erro se exceder!). Peso próprio recalcula automaticamente. |
| **`rotate-entities`** | Apoio acompanha o nó; se tiver `frame`, seus eixos e origem rotacionam por $R_{\text{rot}}$. | Preserva `conditions` no referencial local (que rotaciona com a barra). | `frame: "local"` acompanha a barra; `frame: "global"` mantém direção global (ou rotaciona apenas se especificado explicitamente; política padrão: **global permanece global**, como gravidade/vento em eixo global; `frame: Frame` rotaciona com o objeto!). |
| **`mirror-entities`** | Apoio copiado/espelhado preserva `conditions`; se tiver `frame`, aplica reflexão dextrógira $(\hat{x}'=R\hat{x}, \hat{z}'=R\hat{z}, \hat{y}'=\hat{z}'\times\hat{x}')$. | Preserva `conditions` em `start`/`end` (mesmos eixos locais em módulo). | **Forças** transformam como vetores polares ($R\vec{F}$ global ou $(+f_x, -f_y, +f_z)$ local); **Momentos** transformam como vetores axiais ($-R\vec{M}$ global ou $(-m_x, +m_y, -m_z)$ local); `projectionAxis` customizado reflete como direção polar ($R\hat{p}$). Em `keepOriginal: true`, cria novas cargas espelhadas com IDs novos; para `self-weight` com `scope: "members"`, inclui as barras espelhadas apenas se solicitado (em `"all-members"` inclui automaticamente). |
| **`copy-entities` / `array-entities`** | Política configurável (padrão `copyProperties: false` para apoios para evitar criar fundações flutuantes ao copiar pavimentos superiores; opt-in explícito). | Padrão `true` (copia liberações junto à barra). | Padrão `copyLoads: false` (opt-in explícito para evitar duplicação acidental de cargas em arrays). |
| **`reverse-member`** *(novo ou futuro)* | Inalterado (está no nó). | **Troca `start` ↔ `end`!** | Inverte posições: $s' = 1 - s$ (ou $x' = L_{\text{eff}} - x$), troca `startVector` ↔ `endVector`; componentes locais invertem sinais conforme a inversão do eixo local $\hat{x}' = -\hat{x}$ ($\hat{y}'$ conforme novo frame). |
| **`split-member`** | Permanece nos nós extremos (nó intermediário criado sem apoio). | `start` vai para o 1º sub-trecho; `end` vai para o último sub-trecho; nós internos permanecem contínuos (rígidos). *(Se houver offsets ou cargas não transferíveis, mantém proteção `non-transferable-property` até política explícita de repartição ser aprovada.)* | Na V0.3.4, mantém bloqueio defensivo `non-transferable-property` quando houver cargas de barra ou offsets (com opção futura de particionar cargas uniformes/trapezoidais de forma exata). |
| **`delete-entities`** | Excluir nó remove/bloqueia apoio dependente conforme política protegida (exibindo contagem de apoios/cargas afetados antes de confirmar, reversível no Undo). | Excluir barra remove suas liberações atomicamente na mesma transação (reversível no Undo). | Excluir nó/barra remove suas cargas vinculadas (e atualiza `scope.memberIds` de `self-weight`) atomicamente no mesmo `StructuralChangeSet` (Undo restaura tudo integralmente). |
