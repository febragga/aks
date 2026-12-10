# AKS V0.3.5 — Findings Catalog (Phase C)

- **Escopo:** Auditoria independente da implementação Phase B de `V0.3.5 — Dual View System` (`feat/dual-view-system` sobre `63892bc`).
- **Severidades utilizadas:** `Critical`, `High`, `Medium`, `Low`, `Information`.
- **Resumo:** `0` Critical · `0` High · `4` Medium (`3` fechados localmente, `1` aberto como limitação) · `4` Low (`1` fechado localmente, `3` abertos como limitações) · `1` Information.

---

## Tabela Consolidada

| ID | Severidade | Status | Arquivo / Escopo | Resumo |
|---|---|---|---|---|
| `REV-DV01` | **Medium** | **Closed (`FIX-DV01`)** | `aks/src/features/viewer/scene/label-layout.ts:35` | Modo `"all"` retornava todos os rótulos sem ordenação nem teto (risco de travamento DOM em 10k barras). |
| `REV-DV02` | **Medium** | **Closed (`FIX-DV02`)** | `aks/src/features/viewer/scene/viewport.tsx:263` | `distinctColors` ignorava divergência de `layers.selection` entre panes, causando reescrita de `instanceColor` a cada quadro. |
| `REV-DV03` | **Medium** | **Open (Limitation)** | `load-graphics-cache.ts` / SwiftShader | Carga fria de gravidade em 10k barras (`66,30 ms` p50 vs `< 50 ms`) e orbit Split em SwiftShader (`420,60 ms` intervalo vs 30 FPS). |
| `REV-DV04` | **Medium** | **Closed (`FIX-DV04`)** | `aks/app/globals.css:9618` | `.aks-pane-bar` sobrepunha `.akg-selection-bar` ao selecionar elemento IFC em Split View. |
| `REV-DV05` | **Low** | **Closed (`FIX-DV05`)** | `aks/app/globals.css:9591` | Rótulo e `<select>` em `.aks-dual-fields` colados sem grade/espaçamento em mobile (`375×812` FR). |
| `REV-DV06` | **Low** | **Open (Limitation)** | `aks/src/features/viewer/scene/viewport.tsx:255` | Tampas técnicas de seção (caps/fills) operam apenas quando os planos de corte são compartilhados entre panes. |
| `REV-DV07` | **Low** | **Open (Limitation)** | `aks/src/lib/aks/structural/discrepancies.ts` | Divergência de orientação compara eixo longitudinal declarado; eixos transversais IFC arbitrários permanecem `not-evaluated`. |
| `REV-DV08` | **Low** | **Open (Limitation)** | Ambiente de testes | Validação executada em emulação touch + ANGLE SwiftShader; GPU dedicada física e tablet físico permanecem pendentes. |
| `INFO-DV01` | **Information** | **Documented** | `three@0.187.0` (`WebGLAttributes.js:147`) | Confirmado comportamento interno do Three.js de limpeza automática de `updateRanges` pós-`bufferSubData` e reupload em `webglcontextrestored`. |

---

## Detalhamento dos Achados

### `REV-DV01` — Modo de rótulos `"all"` sem ordenação nem teto de nós DOM
- **Severidade:** `Medium` · **Status:** `Closed (FIX-DV01)`
- **Localização:** `aks/src/features/viewer/scene/label-layout.ts:35`
- **Comportamento observado:** Quando `mode === "all"`, a função retornava `rectangles` diretamente sem ordenar por prioridade/peso/profundidade e sem limitar a quantidade. No probe independente com 500 rótulos sobrepostos, todos os 500 eram devolvidos (`allCountOn500Overlap = 500`), escalando linearmente para 10.000 elementos DOM `<span>` em modelos grandes.
- **Comportamento esperado:** Mesmo no modo `"all"`, os rótulos devem ser ordenados por prioridade (selecionados e hover primeiro) e limitados a um teto seguro para evitar travamento da interface em modelos densos.
- **Correção aplicada:** Ordenação executada antes do desvio de `"all"`, com corte `Math.max(budget, 200)` e teste de regressão adicionado em `aks/tests/label-layout.test.mjs`.

### `REV-DV02` — Reescrita de `instanceColor` por quadro quando `layers.selection` diverge entre panes
- **Severidade:** `Medium` · **Status:** `Closed (FIX-DV02)`
- **Localização:** `aks/src/features/viewer/scene/viewport.tsx:263-264`
- **Comportamento observado:** O sinalizador `distinctColors` que habilita um atributo `instanceColor` secundário por pane verificava apenas divergência de `shading`, ignorando `panes[0].layers.selection !== panes[1].layers.selection`. Quando duas panes físicas/overlay compartilhavam shading, mas apenas uma ocultava seleção, o loop de renderização sobrescrevia o buffer de cor compartilhado entre passes a cada quadro (confirmado pelo probe: `revDv02_same_variant_selection_flip_writes = 2`).
- **Comportamento esperado:** O atributo secundário deve ser alocado sob demanda também quando a visibilidade de seleção diverge entre panes, evitando thrashing de buffer por quadro.
- **Correção aplicada:** `distinctColors` estendido com `|| visual.panes[0].layers.selection !== visual.panes[1].layers.selection`.

### `REV-DV03` — Custo de construção fria em 10.000 barras e FPS sob SwiftShader
- **Severidade:** `Medium` · **Status:** `Open (Limitation)`
- **Localização:** `aks/src/features/viewer/scene/load-graphics-cache.ts` e pipeline de rasterização em software
- **Evidência:** No benchmark do navegador (`docs/v035/evidence/dual-view-cold.json` e `dual-view-performance.json`), a primeira ativação fria de gravidade em `10.000` barras (`290.000` segmentos) registrou `66,30 ms` p50 (`118,80 ms` p95), acima da meta de `< 50 ms`, pois a avaliação de vãos/peso próprio e a montagem de buffers ocorrem sincronamente na thread principal. A troca aquecida registrou **`1,40 ms` p50** (11× abaixo da meta de `< 16 ms`). No Split View com `10.000` barras sob ANGLE SwiftShader, o intervalo de quadro durante orbit foi `420,60 ms` p50 (`7,00 ms` p50 de CPU no passe, `17` draw calls, `13` geometrias, `1` textura).
- **Impacto:** Modelos muito densos apresentam uma única pausa perceptível na primeira exibição de um caso frio e queda de FPS quando executados sem aceleração GPU de hardware.
- **Recomendação futura:** Avaliar worker assíncrono para geração de buffers frios de carga e medir FPS em GPU física dedicada.

### `REV-DV04` — Sobreposição de `.aks-pane-bar` sobre `.akg-selection-bar` em Split View com seleção IFC
- **Severidade:** `Medium` · **Status:** `Closed (FIX-DV04)`
- **Localização:** `aks/app/globals.css:9618`
- **Comportamento observado:** Na evidência visual `desktop-ifc-material-mismatch.png`, ao selecionar um elemento IFC em Split View, a barra flutuante `.akg-selection-bar` na base da viewport colidia visualmente com a barra de controle do painel (`.aks-pane-bar`).
- **Correção aplicada:** Adicionada regra CSS `.gg-viewport:has(.akg-selection-bar) .aks-pane-bar { inset-block-end: 184px; }`, elevando a barra de controle acima da barra de seleção IFC e validada visualmente em nova captura Playwright.

### `REV-DV05` — Layout apertado de rótulo/controle em `.aks-dual-fields` em telas móveis
- **Severidade:** `Low` · **Status:** `Closed (FIX-DV05)`
- **Localização:** `aks/app/globals.css:9591-9593`
- **Comportamento observado:** Na captura `touch-fr-light.png` (`375×812`), o texto `Ombrage` e o `<select>` adjacente ficavam colados na mesma linha sem espaçamento.
- **Correção aplicada:** `.aks-dual-fields > label` atualizado para `display: grid; gap: 4px;` (mantendo `display: flex` para checkboxes), verificado visualmente em nova captura `touch-fr-light.png`.

### `REV-DV06` — Tampas técnicas de corte restritas a planos compartilhados
- **Severidade:** `Low` · **Status:** `Open (Limitation)`
- **Localização:** `aks/src/features/viewer/scene/viewport.tsx:255`
- **Observação:** Planos de corte independentes por pane recortam corretamente geometria, linhas analíticas e picking em cada painel, porém as tampas/preenchimentos técnicos de seção operam apenas quando os planos de corte são compartilhados.

### `REV-DV07` — Comparação angular restrita ao eixo longitudinal declarado
- **Severidade:** `Low` · **Status:** `Open (Limitation)`
- **Localização:** `aks/src/lib/aks/structural/discrepancies.ts`
- **Observação:** A divergência de orientação (`orientation-mismatch`) verifica o eixo longitudinal declarado. Sem evidência inequívoca dos eixos locais transversais IFC, o sistema mantém corretamente o status `not-evaluated` sem fabricar orientações.

### `REV-DV08` — Validação em hardware físico pendente
- **Severidade:** `Low` · **Status:** `Open (Limitation)`
- **Observação:** Todos os testes de toque (`768×1024` e `375×812`) e benchmarks de navegador foram executados em emulação Playwright com ANGLE SwiftShader. A homologação em tablet físico (iPadOS/Android) e GPU dedicada permanece pendente.

### `INFO-DV01` — Ciclo interno de `updateRanges` e restauração WebGL no `three@0.187.0`
- **Severidade:** `Information` · **Status:** `Documented`
- **Evidência:** Auditoria direta em `node_modules/three/src/renderers/webgl/WebGLAttributes.js:147` confirmou que `three@0.187.0` limpa automaticamente `attribute.clearUpdateRanges()` após `gl.bufferSubData` e reenvia atributos registrados em `webglcontextrestored`, corroborando os testes nativos de `WEBGL_lose_context`.
