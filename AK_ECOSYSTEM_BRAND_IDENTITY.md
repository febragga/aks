# AK Ecosystem — Complementary Negative Space Brand Identity (`AKG` & `AKS`)

- **Ecossistema:** `AK` (*Architecture, Knowledge*)
  - **AKG — Architecture, Knowledge & Geometry** · Identidade azul aço (`#24668B` / `#B5DAF2`) · Símbolo oficial **Seção Triádica** (*Triadic Section*, aprovado em 04/12/2026 — **inalterado**).
  - **AKS — Architecture, Knowledge & Structures** · Identidade vermelho mineral (`#9E3B3E` / `#E5B2B3`) · Símbolo provisório recomendado **Triadic Structural Complement (Proposta B1)** para a `V0.1.0`.
- **Responsável pelas decisões:** Fernando Braga
- **Wordmark:** Reservada ao desenvolvedor para desenho autoral futuro (uso temporário da tipografia institucional `Geist`, independente do símbolo).
- **Prancha digital de apresentação:** [ak-ecosystem-identity-board.html](docs/brand/ak-ecosystem-identity-board.html) · [ak-ecosystem-identity-board.png](docs/brand/ak-ecosystem-identity-board.png)

---

## 1. Princípio Conceitual: Espaço Negativo Complementar

O símbolo do AKS não é uma recoloração do símbolo do AKG nem uma marca desenhada isoladamente. Ele nasce diretamente do **espaço negativo externo** formado quando a silhueta triangular ascendente do AKG é inscrita em uma envoltória ortogonal regular:

- **$G$** = silhueta externa da **Seção Triádica** original do AKG (integralmente preservada, sem rotação, escala ou alteração de proporções).
- **$R$** = envoltória ortogonal de referência (retangular $52{,}0 \times 41{,}9\text{ u}$ na Proposta A; quadrada exata $52{,}0 \times 52{,}0\text{ u}$ na Proposta B1).
- **$S = R \setminus G$** (restrito ao exterior de $G$, preservando intactas todas as juntas internas originais do AKG) com uma **junta negativa uniforme de separação $g = 3{,}60\text{ u}$** entre $G$ e $S$.

---

## 2. Recuperação Exata da Geometria Oficial do AKG

Extraída diretamente de [akg-original.svg](brand/reference/akg-original.svg) (`viewBox="0 0 64 64"`) e [AKG_BRAND_IDENTITY.md](AKG_BRAND_IDENTITY.md):

| Elemento | Polígono oficial (`viewBox="0 0 64 64"`) | Área ($u^2$) |
|---|---|---|
| **Plano esquerdo (Architecture)** | `30.2,10.1  6,52  20.2,52  30.2,34.7` | `420.5` |
| **Plano direito (Geometry)** | `33.8,10.1  33.8,34.7  43.8,52  58,52` | `420.5` |
| **Delta central (Knowledge)** | `32,39.2  24.6,52  39.4,52` | `94.7` |
| **Total AKG** | 3 fragmentos · massa visual total | **`935.7`** |

### Parâmetros geométricos reais (não presumidos)

- **Bounding box real dos polígonos:** $x \in [6{,}0;\; 58{,}0]$ ($W = 52{,}00\text{ u}$), $y \in [10{,}1;\; 52{,}0]$ ($H_{\text{AKG}} = 41{,}90\text{ u}$).
- **Relação de aspecto real:** $W / H_{\text{AKG}} = 52{,}0 / 41{,}9 = 1{,}2411$.
- **Inclinação real da face externa esquerda:** de `(6.0, 52.0)` a `(30.2, 10.1)`:
  - $\Delta x = 24{,}20\text{ u}$, $\Delta y = 41{,}90\text{ u}$, comprimento da aresta $L = 48{,}3865\text{ u}$.
  - Ângulo efetivo: $\theta = \arctan(41{,}9 / 24{,}2) = 59{,}9907^\circ$ (ápice virtual em `(32.0, 6.9835)`).
- **Espessura das juntas negativas internas originais:**
  - Junta vertical central entre os planos: $g_v = 33{,}8 - 30{,}2 = \mathbf{3{,}60\text{ u}}$.
  - Junta diagonal entre planos e delta: $g_d = (24{,}6 - 20{,}2)\sin(59{,}97^\circ) = \mathbf{3{,}81\text{ u}}$.

---

## 3. Derivação Paramétrica do Símbolo AKS

Adotou-se **$g = 3{,}60\text{ u}$** (idêntico à junta vertical oficial do AKG) como afastamento perpendicular exato entre as faces externas do AKG e as hipotenusas dos dois triângulos retângulos invertidos do AKS:

$$\Delta x_{\text{horiz}} = \frac{g}{\sin\theta} = \frac{3{,}60}{0{,}86594} = 4{,}1573\text{ u}, \qquad \Delta y_{\text{vert}} = \frac{g}{\cos\theta} = \frac{3{,}60}{0{,}50014} = 7{,}1980\text{ u}$$

Aplicando o deslocamento paralelo exato às bordas $x = 6{,}0$, $x = 58{,}0$ e $y = 10{,}1$ (alinhadas aos limites reais do AKG):

- **Triângulo superior esquerdo ($T_L$):** `(6, 10.1)`, `(26.04, 10.1)`, `(6, 44.8)` — largura `20.04 u`, altura `34.70 u`.
- **Triângulo superior direito ($T_R$):** `(37.96, 10.1)`, `(58, 10.1)`, `(58, 44.8)` — largura `20.04 u`, altura `34.70 u`.
- **Verificação de paralelismo:** inclinação resultante $\theta_{\text{AKS}} = 59{,}9926^\circ$ ($\Delta\theta = 0{,}0019^\circ$); distância perpendicular medida $= 3{,}602\text{ u}$ no topo e $3{,}601\text{ u}$ na base.

---

## 4. Proposta A vs Proposta B e Envoltória Quadrada

### 4.1 Proposta A — Dual Complement

- **Composição:** exclusivamente os dois triângulos retângulos invertidos ($T_L$ e $T_R$).
- **Combinado com AKG:** forma um retângulo exato de $52{,}00 \times 41{,}90\text{ u}$ (`combined-rectangular.svg`), sem necessidade de transladar o AKG no `viewBox="0 0 64 64"`.
- **Avaliação isolada:** extremamente minimalista, porém apresenta massa visual $25{,}7\%$ inferior à do AKG ($695{,}4\text{ u}^2$ contra $935{,}7\text{ u}^2$), apenas dois fragmentos (rompendo a simetria conceitual *3 peças · 3 letras · 3 palavras*) e leitura mais dispersa em `16–24 px`.

### 4.2 Proposta B — Triadic Structural Complement (Recomendada para `V0.1.0`)

Para alcançar uma envoltória quadrada perfeita $W \times W = 52{,}00 \times 52{,}00\text{ u}$ preservando o AKG intocado:

$$\Delta H = W - H_{\text{AKG}} = 52{,}00 - 41{,}90 = 10{,}10\text{ u}$$

Subtraindo a mesma junta negativa horizontal $g = 3{,}60\text{ u}$ que separa o elemento superior dos triângulos laterais (e do topo do AKG):

$$h_{\text{beam}} = \Delta H - g = 10{,}10 - 3{,}60 = \mathbf{6{,}50\text{ u}}$$

- **Terceiro fragmento (viga/lintel estrutural abstrato):** retângulo de largura plena $52{,}00\text{ u}$ e altura $6{,}50\text{ u}$ ($12{,}5\%$ da altura do quadrado — proporção esbelta e arquitetônica, sem barra pesada).
- **Simetria estrutural do ecossistema:**
  - **AKG:** 2 planos neutros (*Architecture* + *Geometry*) + 1 delta azul (*Knowledge*) = **3 peças · 3 letras · 3 palavras** (`935.7 u²`).
  - **AKS:** 2 triângulos laterais neutros (*apoios/contraventamentos abstratos*) + 1 barra horizontal vermelha (*viga estrutural abstrata*) = **3 peças · 3 letras · 3 palavras** (`1033.4 u²`, razão de massa **`1.104×`** em relação ao AKG).
- **Envoltória combinada (`combined-square.svg`):** quadrado exato **`52.00 × 52.00 u`** centralizado em `viewBox="0 0 64 64"` (`x ∈ [6, 58]`, `y ∈ [6, 58]`), com os polígonos originais do AKG preservados literalmente sob translação vertical pura `(0, +6)` — zero escala, zero rotação, zero distorção.
- **Centralização óptica do símbolo isolado (`aks/final/symbol-*.svg`):** a altura isolada do AKS é $6{,}5 + 3{,}6 + 34{,}7 = 44{,}80\text{ u}$ (praticamente idêntica à altura virtual do AKG, $45{,}0\text{ u}$). No `viewBox="0 0 64 64"`, centraliza-se verticalmente em `y ∈ [9.6, 54.4]` (margens exatas `9.6 u` acima/abaixo e `6.0 u` à esquerda/direita).

### 4.3 Refinamento óptico — Variações da Proposta B

| Variante | Viga ($h \times w$) | Junta $g$ | Combinado | Alteração matemática | Parecer |
|---|---|---|---|---|---|
| **B1 (Adotada)** | `6.50 × 52.00 u` | `3.60 u` | `52.00 × 52.00 u` (`1.000`) | **Nenhuma** (quadrado exato) | Equilíbrio ótimo entre precisão geométrica, massa (`1.10×` AKG) e clareza em `24–256 px`. |
| **B2 (Viga óptica)** | `7.60 × 52.00 u` | `3.60 u` | `52.00 × 53.10 u` (`0.979`) | `+1.10 u` na altura da viga | Ganho marginal em `24 px`, mas abandona o quadrado exato sem necessidade real. |
| **B3 (Esbelta)** | `5.40 × 52.00 u` | `3.60 u` | `52.00 × 50.90 u` (`1.022`) | `-1.10 u` na altura da viga | Fica excessivamente fina abaixo de `24 px`. |
| **B4 (Recuada)** | `6.50 × 44.00 u` | `3.60 u` | Quebra cantos superiores | `-4.00 u` em cada lateral | Rompe a leitura de envoltória regular contínua. |
| **B1 Optical 16px** | `2.0 × 13.6 px` (`16×16`) | `1.2 px` | Exclusivo `<= 16 px` | Alarga junta em `0.3 px` (análoga ao `opticalSmall` do AKG) | Garante separação nítida entre viga e triângulos em favicons `16×16 px`. |

---

## 5. Identidade Cromática — Vermelho Mineral do AKS

O ponto de partida foi recuperado diretamente do código do Cubo de Orientação 3D do AKG em `src/features/viewer/scene/spatial-colors.ts` (eixo `X` — *Mineral Red*):
- **Origem no código AKG:** Light `#B54B4D` (contraste `5.06:1` em `#FDFDFB`, luminância `0.154`), Dark `#CE9999` (contraste `7.26:1` em `#17191A`).

Para equiparar o peso perceptual e o contraste WCAG AA/AAA ao azul aço oficial do AKG (`#24668B` com luminância `0.117` e contraste `6.16:1`; `#B5DAF2` com contraste `11.99:1`), calibraram-se os tokens institucionais do AKS no mesmo matiz mineral sóbrio (`~358°`, saturação contida):

| Token | Modo Claro | Contraste (`#FDFDFB` / `#F6F5F1`) | Modo Escuro | Contraste (`#17191A` / `#0C0D0E`) | Papel |
|---|---|---|---|---|---|
| **AKG Accent (preservado)** | `#24668B` | `6.16:1` / `5.75:1` | `#B5DAF2` | `11.99:1` / `13.22:1` | Identidade AKG (azul aço) |
| **AKS Accent (institucional)** | `#9E3B3E` | **`6.55:1`** / **`6.11:1`** | `#E5B2B3` | **`9.54:1`** / **`10.51:1`** | Identidade AKS (vermelho mineral) |
| **AKS Accent Hover** | `#7A292C` | `9.45:1` / `8.82:1` | `#F0C7C8` | `11.52:1` / `12.70:1` | Estados de hover/foco ativo |
| **AKS Surface / Ink** | `#F6F5F1` / `#242627` | Neutro herdado do AKG | `#0C0D0E` / `#F1F1EE` | Neutro herdado do AKG | Fundos neutros técnicos |
| **Semântico — Erro / Instabilidade** | `#C81E1E` | Distinto (alta saturação + ícone) | `#F87171` | Distinto (sinalização) | Erros e instabilidades (não confundir com marca) |
| **Semântico — Aviso / Lacuna** | `#B45309` | Âmbar técnico | `#FBBF24` | Âmbar luminoso | Dados analíticos ausentes / avisos |
| **Semântico — Válido / Verificado** | `#1F7A4C` | Verde mineral | `#4ADE80` | Verde técnico | Conformidade e verificação |

---

## 6. Tipografia

Preservada integralmente do AKG (`Geist` para interface e títulos institucionais; `Geist Mono` com `tabular-nums` para medidas, contagens, seções, `GlobalId` e `Express ID`). Nenhuma wordmark customizada foi desenhada. O componente `AksSymbol` permanece desacoplado do nó textual `AKS` no header e na landing page, pronto para substituição futura pela wordmark autoral de Fernando Braga.

---

## 7. Inventário de Ativos Vetoriais (`brand/` e `aks/public/brand/`)

```text
brand/
├── reference/
│   └── akg-original.svg             # Cópia exata e inalterada do AKG oficial
├── aks/
│   ├── proposal-a/                  # Dual Complement (cor, claro, escuro, mono preto/branco)
│   ├── proposal-b/                  # Triadic Structural Complement (B1, B2, B3, B4, 16px óptico)
│   └── final/                       # Identidade provisória V0.1.0 (B1)
│       ├── symbol-color.svg
│       ├── symbol-light.svg
│       ├── symbol-dark.svg
│       ├── symbol-mono.svg
│       ├── favicon.svg
│       └── android-adaptive.svg
└── ecosystem/
    ├── combined-rectangular.svg     # AKG + AKS Proposta A (52 × 41.9 u)
    ├── combined-square.svg          # AKG + AKS Proposta B1 (52 × 52 u institucional)
    ├── combined-chromatic.svg       # AKG azul + AKS vermelho (52 × 52 u)
    ├── combined-monochrome.svg      # AKG + AKS monocromático
    ├── construction-grid.svg        # Grid paramétrico com cotas e ângulos
    └── side-by-side.svg             # Aplicação lado a lado AKG | AKS
```
