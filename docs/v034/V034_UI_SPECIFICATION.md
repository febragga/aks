# AKS V0.3.4 — Especificação de Interface, Visualização 3D e UX

- **Identidade preservada:** AKS Vermelho Mineral (`#9E3B3E` claro / `#E5B2B3` escuro), fundos neutros, primitivos `@base-ui/react` + CSS puro com `light-dark()`, ícones `lucide-react`, 100% paridade `PT-BR`, `EN` e `FR`, WCAG 2.2 AA (`0` violações Axe), desktop, tablet (`768×1024`) e mobile (`375×812`).
- **Referências conceituais (sem cópia literal):** Objetividade de atribuição do Ftool/Robot, organização de casos/combinações do RFEM/SAP2000, clareza simbólica do SCIA Engineer.

---

## 1. Paleta Semântica de Ações e Apoios (Sem Colisão com Vermelho Mineral nem Solver)

> **Regra visual obrigatória:** As setas de carga **jamais** podem ser confundidas com o Vermelho Mineral institucional do AKS (`#9E3B3E`/`#E5B2B3`), com alertas de erro, com os eixos locais RGB ou com futuros vetores de deslocamento/resultados da `V0.6.0`.

| Elemento 3D | Tema claro | Tema escuro | Simbologia 3D (Three.js, escalável) |
|---|---|---|---|
| **Apoio fixo / articulado / móvel / elástico** | `#795516` *(âmbar técnico já usado em `structural-layer.ts:109`)* | `#E8C482` | **Fixo (engaste):** cubo/base hachurada + placa; **Articulado (pinned):** pirâmide/cone apontando para o nó; **Móvel (roller):** cone + rodízios no plano livre / barra de restrição nos eixos restritos; **Elástico (spring):** hélice/zigue-zague nos DOFs elásticos; **Orientado:** mini-tríade do `Support.frame`. |
| **Liberação de extremidade (`MemberRelease`)** | `#5A3E85` *(violeta técnico)* | `#C9B2F0` | Pequeno círculo/anel (rótula) deslocado `~6%` do comprimento da barra a partir do nó `start`/`end` (preenchido parcial para mola semirrígida; rótulo discreto dos DOFs liberados `My/Mz`). |
| **Forças aplicadas (nodais / pontuais / distribuídas)** | `#1F6E8C` *(azul-petróleo / ciano técnico)* | `#72CBE8` | Setas direcionais apontando **para** o ponto/barra de aplicação, conectadas por polígono semi-transparente no caso distribuído (uniforme = retângulo; trapezoidal/triangular = trapézio/triângulo real). |
| **Momentos aplicados (nodais / barra)** | `#2C7A5B` *(verde-esmeralda técnico)* | `#7AD6AE` | **Dupla ponta de seta** (convenção da regra da mão direita) ou arco circular orientado em torno do eixo do momento. |
| **Peso próprio derivado (`SelfWeight`)** | `#4A6670` *(ardósia sutil, tracejado/suave)* | `#99BCC7` | Setas verticais/gravitacionais sutis por barra (visíveis quando o caso de peso próprio está ativo ou no Self-Weight Inspector). |
| **Ações térmicas (`Temperature`)** | `#B85D19` *(ocre/laranja térmico)* | `#F2A663` | Indicador paralelo à barra com etiqueta `ΔT₀` e indicação visual discreta de face quente/fria para `ΔTy`/`ΔTz` (nunca setas de força!). |
| **Preview pendente (antes de confirmar)** | Mesma cor com opacidade `0.55` e contorno tracejado | Mesma cor com opacidade `0.55` | Desenhado em camada temporária sem mutar o `StructuralProject` até confirmação. |

---

## 2. Componentes de Interface (Integrados ao Workspace Atual)

Sem criar um segundo workspace paralelo — todos os controles integram-se à barra de autoria, Command Bar, Project Explorer, Inspector e diálogos modais existentes (mesmo padrão da `SectionLibrary` e `MaterialLibrary`):

1. **Supports Toolbar & Panel (Apoios):**
   - Presets de 1 clique: `Engaste (Fixed)`, `Articulado 3D (Pinned)`, `Móvel Z (Roller Z)`, `Móvel X`, `Móvel Y`, `Mola (Elastic)`, `Orientado (Oriented)`, `Personalizado`.
   - Matriz interativa de 6 DOFs (`Ux, Uy, Uz, Rx, Ry, Rz`) com seletor `Livre | Fixo | Mola` + campo numérico de rigidez (`kN/m`, `N/m` ou `kN·m/rad`, `N·m/rad`), com conversão para SI.
   - Seletor de referencial (`Global Z-up` ou `CPlane ativo` / `Frame personalizado`), exibição clara de condições IFC `unknown` sem ocultá-las, e **atribuição em lote** sobre nós selecionados com preview antes de confirmar.
2. **Member Releases Panel (Liberações):**
   - Presets: `Rótula biaxial (Ry, Rz)`, `Rótula Ry`, `Rótula Rz`, `Deslizante axial (Tx)`, `Torção livre (Rx)`, `Semirrígida (Mola)`, `Personalizado`.
   - Controles independentes para extremidade **Início (`start`)** e **Fim (`end`)** nos 6 DOFs locais da barra (`Fx, Fy, Fz, Mx, My, Mz`), com toggle rápido `Exibir eixos locais da barra` e aviso imediato para mecanismos óbvios (`Rx` livre nas duas pontas).
3. **Loads Toolbar & Editor (Cargas):**
   - Criação com preview ao vivo: `Força/Momento Nodal`, `Força/Momento Pontual em Barra`, `Carga Distribuída em Barra` (uniforme / triangular / trapezoidal / parcial), `Ação Térmica`, `Peso Próprio`.
   - Seletores explícitos e separados para: **Caso de Carga** (`caseId`), **Referencial (`Global` | `Local` | `Custom`)**, **Métrica de comprimento (`Comprimento real` | `Projetado X/Y/Z`)**, **Base de posição (`Relativa 0..1` | `Absoluta m`)**, **Base de vão (`Vão livre` | `Eixo-a-eixo`)** e **Unidade de entrada** (`N`/`kN`, `N·m`/`kN·m`, `N/m`/`kN/m`, `K`/`°C`).
   - **Edição em lote:** selecionar múltiplas barras/nós e aplicar carga ou editar caso/valor em transação única reversível por Undo.
4. **Load Case Manager (Diálogo / Drawer dedicado):**
   - Lista de casos com categoria (`Self-weight`, `Dead`, `Live`, `Wind`, `Snow`, `Thermal`, `Seismic`, `Other`), contagem de ações, resultante estática global $(\sum F_X, \sum F_Y, \sum F_Z)$ em `kN` e indicador de caso ativo na viewport.
   - Criar, renomear, editar categoria e exclusão protegida (impede excluir caso com cargas/combinações sem confirmação explícita).
5. **Load Combination Manager (Diálogo / Drawer dedicado):**
   - Lista de combinações lineares (`ULS`, `SLS`, `Custom` — com nota explícita *"Rótulo organizacional; não constitui verificação normativa automática"*).
   - Editor tabular de fatores ($\gamma_k$ positivo, negativo ou zero), validação contra casos inexistentes/duplicados, alerta de sobreposição de peso próprio entre casos combinados (`warning:duplicate-self-weight-in-combination`), e **visualização das ações ponderadas** + resultante estática combinada na viewport.
6. **Self-Weight Inspector:**
   - Exibe vetor gravidade $\vec{g}$ (`[0, 0, -9.80665] m/s²`), fator multiplicador, `spanBasis`, escopo (`Todas as barras` ou lista), tabela resumida por barra (`q` em `kN/m`, peso total em `kN`, fonte `ρ × A`), total global de peso próprio da estrutura, lista de barras bloqueadas (`incomplete-self-weight` — faltando seção, $\rho$ ou com offset excêntrico) e nota informativa caso coexistam cargas manuais `dead`.
7. **Load Properties Inspector & Project Explorer:**
   - Explorer ganha nós expansíveis `Apoios`, `Liberações`, `Casos de Carga`, `Cargas` e `Combinações` com busca e seleção sincronizada com o canvas 3D.
   - Barra de visualização de cargas na viewport: seletor de **Caso / Combinação ativa**, filtros por **tipo de ação** (forças, momentos, peso próprio, térmico, apoios, liberações), **slider de escala de símbolos** (`0.25×`–`3.0×`), toggle **Exibir valores e unidades**, e toggle **Exibir referenciais locais**.
8. **Command Bar (PT-BR, EN e FR):**
   - Novos comandos com aliases estáveis: `support` / `apoio` / `appui`, `release` / `liberacao` / `relachement`, `load` / `carga` / `charge`, `loadcase` / `caso`, `combination` / `combinacao`, `selfweight` / `pesoproprio`.

---

## 3. Responsividade e Acessibilidade

- **Desktop (`≥ 1280 px`):** Painéis de Apoios/Liberações/Cargas no dock lateral / inspector sem sobrepor o canvas; Load Case Manager e Combination Manager em `<dialog>` nativo acessível (mesmo padrão de `MaterialLibrary` e `RoadmapDialog`).
- **Tablet (`768×1024`) & Mobile (`375×812`):** Drawer/dialog full-width adaptável com alvos touch `≥ 44×44 px`, `0 px` de overflow horizontal, navegação completa por teclado (`Tab`, `Enter`, `Escape` cancela preview e fecha modal devolvendo foco ao botão acionador).
- **Performance WebGL (`FIX-M05` isolation):** A camada 3D de cargas, apoios e liberações (`loads-supports-layer.ts`) deve viver em um `useMemo` **totalmente independente** de `physicalLayer` (`buildPhysicalSectionsLayer`), de modo que alternar caso de carga, combinação, filtros ou escala de símbolos **nunca** dispare reconstrução das geometrias prismáticas das seções!
