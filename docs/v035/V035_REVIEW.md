# AKS V0.3.5 — Independent Technical Review (Phase C)

- **Produto:** AKS — Architecture, Knowledge & Structures (`aks@0.3.5`)
- **Versão revisada:** `V0.3.5 — Dual View System`
- **Branch / Base:** `feat/dual-view-system` criada sobre a baseline verificada da `V0.3.4` (`feat/loads-supports` · `63892bc948e6d3773959e670f77ffab5fd5310d3`; `main` permanece em `f88320c` aguardando merge humano)
- **Auditor:** Revisão Independente (Phase C — Gemini)
- **Data da revisão:** 10/12/2026
- **Parecer final:** **`Approved with limitations`** (`solverReady: false`)

---

## 1. Resumo Executivo

A implementação da Phase B entregou uma arquitetura de **contexto WebGL único com scissor multi-viewport e cena canônica compartilhada** (`viewport-cameras.ts`, `dual-view-pass.ts`, `dual-view.ts`, `presentation-store.ts`), preservando um único `StructuralProject` (`schemaVersion: 1`), separando o estado visual do histórico estrutural de Undo/Redo e mantendo `solverReady: false`.

A revisão independente (Phase C) auditou o código-fonte, construiu oráculos numéricos independentes em **Python `3.15.2` (`Decimal`, 50 dígitos de precisão)** + probes Node/Three.js, verificou **`FIX-M05`**, o **Load Graphics Cache (LRU)**, **`REV-L07`**, o **Discrepancy Inspector**, o ciclo de vida GPU (inclusive perda e restauração nativa via `WEBGL_lose_context`), os benchmarks em `100 / 1.000 / 10.000` barras e a experiência visual/acessibilidade (PT-BR, EN, FR; claro e escuro; desktop, tablet e celular emulados).

Foram encontrados e corrigidos localmente **4 problemas verificáveis** (`REV-DV01`/`FIX-DV01`, `REV-DV02`/`FIX-DV02`, `REV-DV04`/`FIX-DV04` e `REV-DV05`/`FIX-DV05`), elevando a suíte unitária para **`184/184`** testes aprovados, mantendo **`5/5`** nos dois corpora IFC independentes (`IfcOpenShell 0.8.5` e cargas), builds Next.js normal e estático (`GEOGEN_STATIC_EXPORT=1`) aprovados, e **todas as 11 suítes Playwright + Axe WCAG 2.2 AA aprovadas com 0 erros e 0 violações**.

Permanecem **4 limitações documentadas e não bloqueadoras** (`REV-DV03`, `REV-DV06`, `REV-DV07`, `REV-DV08`), que impedem a aprovação irrestrita (`Approved`) e fundamentam o parecer **`Approved with limitations`**.

---

## 2. Escopo e Baseline Reproduzida

| Verificação | Resultado Phase B (reportado) | Reprodução Phase C pós-correções |
|---|---|---|
| `npm run lint` | Passou | **PASS** (`0` erros, `0` avisos) |
| `npm run typecheck` | Passou | **PASS** (`0` erros) |
| `npm test` | `183/183` | **`184/184` PASS** (+1 regressão `FIX-DV01` em `label-layout.test.mjs`) |
| `npm run test:ifc-reference` | `5/5` | **`5/5` PASS** (`IfcOpenShell 0.8.5`) |
| `npm run test:loads-ifc-reference` | `5/5` | **`5/5` PASS** |
| `npm run build` (Next.js) | Passou | **PASS** |
| `GEOGEN_STATIC_EXPORT=1 npm run build` | Passou | **PASS** |
| `test:dual-view:browser` (Next.js + Static) | Passou | **PASS** (`0` erros, `0` violações Axe) |
| `test:rendering:browser` (Next.js + Static) | Passou | **PASS** (inclui `WEBGL_lose_context` → `restoreContext()`) |
| `test:roadmap:browser` (Next.js + Static) | Passou | **PASS** (19 marcos, `V0.3.5` `implemented`, `V0.7.1`–`V0.7.4` `planned`) |
| Regressões browser (`aks`, `structural`, `modeler`, `sections`, `custom-sections`, `materials`, `loads`, `supports`) | Passaram | **8/8 PASS** (0 erros, 0 violações Axe) |

---

## 3. Auditoria por Área Técnica

### 3.1 Arquitetura Canônica & Isolamento de Estado
- **Fonte única de verdade:** `StructuralProject` (`schemaVersion: 1`) permanece inalterado; nenhuma preferência visual (`dual-view.ts`, `presentation-store.ts`) entra em `*.aks.json` nem no histórico Undo/Redo (`transactions.ts` / `history.ts`).
- **Persistência visual separada:** preferências de layout e câmera são armazenadas exclusivamente no `localStorage` sob chave escopada por projeto (`aks.dual-view.v1.*`), sem contaminar `StructuralModel`.
- **Sem solver prematuro:** o inventário mantém `solverReady: false`; nenhuma matriz de rigidez global, força nodal equivalente, reação ou mecanismo global é declarado.

### 3.2 Renderer Multi-Viewport & Scissor (`viewport-cameras.ts`, `dual-view-pass.ts`, `viewport.tsx`)
- **Contexto único:** confirmado `1` elemento `<canvas>` e `1` `WebGLRenderer` ativo em todos os modos (`Physical`, `Analytical`, `Overlay`, `Split` horizontal e vertical). A alternância de layout e maximização/restauração de pane não desmonta o `Canvas`.
- **Isolamento entre passes:** cada pane possui máscara de `Layers`, `setViewport`/`setScissor`, câmera própria (`PerspectiveCamera` / `OrthographicCamera`), planos de corte por pane e `clearDepth()`.
- **Correção local `FIX-DV02`:** detectada e corrigida condição em `viewport.tsx` onde duas panes físicas/overlay com o mesmo shading, mas visibilidade divergente da camada `selection`, compartilhavam o mesmo `InstancedBufferAttribute` de cor e causavam reescrita de `instanceColor` a cada quadro entre passes.

### 3.3 Câmeras, Picking & Transformações
- Verificado por oráculo Python `3.15.2` (50 dígitos `Decimal`):
  - Enquadramento perspectiva/ortográfica entre panes de razões de aspecto distintas (`rel_err ≤ 1,33e-16`), **drift zero (`0,0`) em 100 iterações** de ida e volta.
  - Picking com DPR e escala CSS 2:1 em canvas deslocado: borda exata do divisor atribuída ao slot direito com `abs_err = 0,0`; coordenadas externas retornam `null`.
  - Seleção Window/Crossing com vértices atrás da câmera respeita frustum sem falsos positivos.
- Ver relatório detalhado em [V035_INDEPENDENT_GEOMETRIC_VERIFICATION.md](V035_INDEPENDENT_GEOMETRIC_VERIFICATION.md).

### 3.4 `FIX-M05` — Atualização Incremental de Prismas
- **Aprovado e encerrado formalmente na V0.3.5.**
- Em edição de cor de material compartilhado (`10.000` barras): **`geometryRebuilds = 0`**, **`matrixWrites = 0`**, mesma instância de `BufferGeometry`, apenas atualização de `instanceColor`.
- Em edição real de seção, comprimento, reflexão ou topologia: reconstrução e invalidação corretas, preservando `det > 0` (`+3,25` em barra com `sectionReflected: true`, `clearLength = 3,25 m`).

### 3.5 Load Graphics Cache (LRU) & `REV-L07` (Label Decluttering)
- **Load Graphics Cache (`load-graphics-cache.ts`):** troca aquecida entre casos em `10.000` barras caiu de `62,70 ms` (reprodução local V0.3.4) / `147,25 ms` (Phase C V0.3.4) para **`1,40 ms` p50** no navegador (**`44,8×`** mais rápido; `0,0024 ms` p50 em CPU), com despejo LRU verificado, invalidação por revisão imutável (mesmo quando IDs são reutilizados) e `bytesAfterDispose === 0`.
- **Limitação documentada (`REV-DV03`):** a primeira ativação fria de gravidade em `10.000` barras (`290.000` segmentos) permanece síncrona na thread principal (`66,30 ms` p50 no navegador vs meta `< 50 ms`).
- **Correção local `FIX-DV01` (`REV-L07`):** em `label-layout.ts`, o modo `"all"` retornava rótulos sem ordenação nem teto (até `10.000` nós DOM em modelos densos). Corrigido para ordenar por prioridade/peso/profundidade e aplicar teto seguro `Math.max(budget, 200)` com teste de regressão em `aks/tests/label-layout.test.mjs`.

### 3.6 Discrepancy Inspector & Selection Bridge
- Seleção cruzada utiliza exclusivamente vínculos explícitos (`physical-analytical` em `StructuralProject`); elementos físicos sem associação não criam vínculos falsos.
- Categorias de evidência preservam distinção rigorosa entre `absence`, `observation`, `proven-divergence` e `not-evaluated`.
- Desvio de eixo medido com `rel_err = 6,67e-16` (`0,30 m` exato) e detecção de `end-offset-present` (`0,75 m`).

### 3.7 Memória GPU, Perda de Contexto & Interface
- Verificados ciclos de abertura/fechamento, troca de modelo, troca de layout e recuperação nativa via `WEBGL_lose_context` → `restoreContext()` com reconstrução visual intacta. Ver [V035_GPU_RESOURCE_REVIEW.md](V035_GPU_RESOURCE_REVIEW.md).
- Corrigidos dois defeitos visuais identificados nas capturas: sobreposição de `.aks-pane-bar` sobre `.akg-selection-bar` com elemento IFC selecionado em Split (`FIX-DV04`) e agrupamento de rótulo/controle em `.aks-dual-fields` no mobile FR (`FIX-DV05`). Ver [V035_UI_REVIEW.md](V035_UI_REVIEW.md).

---

## 4. Parecer Final

| Critério | Situação |
|---|---|
| Bloqueadores `Critical` ou `High` abertos | **0** |
| Correções locais Phase C verificadas | **4/4 fechadas** (`FIX-DV01`, `FIX-DV02`, `FIX-DV04`, `FIX-DV05`) |
| `FIX-M05` (V0.3.3) encerrado | **Sim** (`0` rebuilds de geometria / `0` escritas de matriz em edição de cor) |
| Limitações abertas documentadas | **4** (`REV-DV03` Medium; `REV-DV06`, `REV-DV07`, `REV-DV08` Low) |
| **Veredito oficial V0.3.5** | **`Approved with limitations`** |

> O AKS V0.3.5 **não é validado para análise ou dimensionamento estrutural profissional** (`solverReady: false`). A inspeção visual e o Discrepancy Inspector não substituem validação analítica nem engenharia estrutural.

---

## 5. Referências da Revisão Phase C

- [V035_FINDINGS.md](V035_FINDINGS.md) — Registro detalhado de todos os achados classificados.
- [V035_FIX_LIST.md](V035_FIX_LIST.md) — Correções aplicadas na Phase C e itens diferidos.
- [V035_INDEPENDENT_GEOMETRIC_VERIFICATION.md](V035_INDEPENDENT_GEOMETRIC_VERIFICATION.md) — Oráculos Python 50 dígitos e probes Three.js.
- [V035_GPU_RESOURCE_REVIEW.md](V035_GPU_RESOURCE_REVIEW.md) — Ciclo de vida WebGL, buffers e recuperação de contexto.
- [V035_BENCHMARK_REVIEW.md](V035_BENCHMARK_REVIEW.md) — Análise independente de performance (CPU e navegador).
- [V035_UI_REVIEW.md](V035_UI_REVIEW.md) — Revisão de UI/UX, acessibilidade, i18n e evidências visuais.
- [V035_RELEASE_ASSESSMENT.md](V035_RELEASE_ASSESSMENT.md) — Matriz de prontidão para release.
- [V035_FINAL_HANDOFF.md](V035_FINAL_HANDOFF.md) — Passagem consolidada para a `V0.4.0`.
