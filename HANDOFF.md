# HANDOFF — AKS (`Architecture, Knowledge & Structures`)

- **Estado atual** `V0.4.3 — Load Transfer Engine` (`aks@0.4.3`), implementada com limitações na branch `feat/load-transfer-engine` (aguardando revisão humana antes de merge na `main`). Próxima etapa `V0.4.4 — Discretization & Mesh Engine`.
- **Workspace** `C:/Site-AKS`, branch `feat/load-transfer-engine` criada sobre `main` (`61829e1ee66e9d9d0aa104f285aba8496e38d91a`, `V0.4.2`). `main` preservada intacta conforme regra de revisão humana.
- **Documentação V0.4.3** [Auditoria Baseline](docs/v043/V043_BASELINE_AUDIT.md) · [Plano de Implementação](docs/v043/V043_IMPLEMENTATION_PLAN.md) · [Matriz de Aceite](docs/v043/V043_ACCEPTANCE_MATRIX.md) · [Arquitetura Load Transfer](docs/v043/LOAD_TRANSFER_ENGINE.md) · [Validação Numérica](docs/v043/V043_NUMERICAL_VALIDATION.md) · [Benchmarks](docs/v043/V043_BENCHMARKS.md) · [Relatório Técnico V0.4.3](docs/v043/V043_TECHNICAL_REPORT.md) · [Handoff para V0.4.4 — Discretization & Mesh Engine](docs/v043/V043_FINAL_HANDOFF_TO_V044.md)

## V0.4.3 — Load Transfer Engine (17/12/2026)

- **Núcleo puro de transferência (`aks/src/lib/aks/structural/load-transfer/`, 12 módulos sem React/Three.js):**
  - `LTR-01`–`LTR-06`: evolução aditiva de `schemaVersion: 1` (SI, Z-up) suportando cargas superficiais uniformes, regionais (polígonos locais), lineares variáveis, cargas em linha, cargas pontuais e peso próprio homogêneo/multicamada com subtração de aberturas e base de área explícita (`actual-surface` vs `projected-horizontal` em superfícies inclinadas).
  - `LTR-07`–`LTR-10`: resolução de barras de apoio confirmadas (`surface.connections`), partição tributária unidirecional (equilíbrio estático exato por braço de alavanca, incluindo múltiplos vãos) e bidirecional aproximada 45° (painéis retangulares com 4 bordas apoiadas), projeção linear conservadora de momento em barras (`EquivalentMemberLoad`, incluindo barras invertidas e binários de excentricidade $\mathbf{r}_{\text{ecc}} \times \mathbf{f}$).
  - `LTR-11`–`LTR-13`: descritores FEM independentes de malha (`FemLoadDescriptor` + contrato `fe = ∫ Nᵀp dΩ` para a `V0.4.4`), IDs determinísticos (`stableHash`), grafo de dependências, cache incremental por fingerprint granular, cancelamento cooperativo (`AbortSignal`) e verificação vetorial independente de conservação de força, momento 3D, área e sobreposição (sem reescalonamento silencioso).
- **Validação, Readiness Gate e Workspace (`LTR-14`–`LTR-15`):**
  - 8 novas regras na Validation Engine (`LTR-001`–`LTR-008`, total **`75`** regras) cobrindo validade de carga superficial, peso próprio, apoios, conservação, área/sobreposição, prevenção de dupla contagem, exclusividade mútua FEM/barra e descritores FEM. Readiness Gate inclui `loadTransferReady`, preservando `meshReady: false`, `numericalStabilityVerified: false`, `analysisReady: false` e **`solverReady: false`**.
  - Popover **Transferência** (`LoadTransferPopoverButton`), **8 camadas 3D independentes** (`load-transfer-layer.ts`), **Surface Load Transfer Inspector** e **Member Derived Loads Inspector** (derivados somente leitura com links de proveniência) em `PT-BR`, `EN` e `FR`.
- **Verificações executadas:**
  - `npm run lint`: PASS (`0` erros, `0` avisos) · `npm run typecheck`: PASS (`0` erros)
  - `npm test`: PASS (**`230/230`** em `31` arquivos, `0` falhas, `0` pulados) · `test:ifc-reference`: `5/5` PASS · `test:loads-ifc-reference`: `5/5` PASS
  - Oráculo independente Python 50 dígitos (`Decimal`): **`21/21`** métricas PASS (Casos A–F + teto 30°, erro relativo $\le 3.638\times 10^{-16}$, resíduo $\le 5.821\times 10^{-11}\text{ N}\cdot\text{m}$)
  - `npm run benchmark:load-transfer`: `10` superfícies (`12.92 ms` frio / `1.77 ms` edição incremental), `100` (`98.88 ms` / `12.09 ms`), `1.000` (`946.72 ms` / `127.09 ms` com `1.999/2.000` cache hits, `43.61 ms` cancelamento limpo, `100%` conservação verificada)
  - Builds: `npm run build` (Next.js) PASS (`8/8`) · `GEOGEN_STATIC_EXPORT=1 npm run build` PASS (`8/8`)
  - Playwright + Axe WCAG 2.2 AA: `test:load-transfer:browser` (Next.js + estático, desktop PT-BR claro, tablet FR escuro, mobile EN escuro), `test:roadmap:browser` (Next.js + estático), `test:surfaces:browser`, `test:validation:browser`, `test:connectivity:browser`, `test:dual-view:browser` e `test:aks` — todos PASS (`0` erros, `0` violações Axe, `0px` overflow)
- **Limitações registradas:** distribuição bidirecional 45° é aproximação geométrica restrita a painéis retangulares com 4 bordas apoiadas (geometrias irregulares e cargas internas livres seguem para descritores FEM na `V0.4.4+`); ações superficiais IFC sem conversão SI verificada permanecem rejeitadas explicitamente; tablet/mobile validados em emulação Playwright; `meshReady: false`, `numericalStabilityVerified: false`, `analysisReady: false`, `solverReady: false`.
- **Próximo passo:** Revisão humana da branch `feat/load-transfer-engine` e início da **`V0.4.4 — Discretization & Mesh Engine`** conforme [V043_FINAL_HANDOFF_TO_V044.md](docs/v043/V043_FINAL_HANDOFF_TO_V044.md).

## V0.4.2 — Analytical Surface Core (11/12/2026)

- Superfícies planares, seções homogêneas, aberturas passantes, offsets, apoios e conexões 0D–2D, 1D–2D e 2D–2D usam o modelo canônico e o Command Bus. A autoria integra os planos de trabalho, Explorer, Inspector e Dual View. Vínculos confirmados entram no grafo sem criar nós gráficos. A Validation Engine contém 67 regras, incluindo oito SRF.
- A baseline de 203 testes foi reproduzida. A execução final teve 217/217 testes em 30 arquivos, duas suítes IFC com 5/5 cada, lint, typecheck, builds de produção e de exportação estática e verificações Playwright das superfícies, vista dupla, conectividade, validação e roadmap. Tablet e mobile foram emulados.
- Limites relevantes incluem IFC de geometria ou apoio avançado, condições elásticas distribuídas, edição por alças, perfis IFC diversos e validação em hardware físico. `loadTransferReady` é falso quando há superfícies. `meshReady`, `numericalStabilityVerified` e `solverReady` são falsos.
- Leia o [relatório e evidências](docs/v042/V042_TECHNICAL_REPORT.md), o [guia de modelagem](docs/v042/SURFACE_MODELING_USER_GUIDE.md) e o [handoff para transferência e FEM acoplado](docs/v042/V042_FINAL_HANDOFF_TO_V043.md).

## V0.4.1 — Connectivity & Stability Engine (11/12/2026)

- **Connectivity & Stability Core (`aks/src/lib/aks/structural/connectivity/`, 12 módulos):**
  - `CON-01` Grafo topológico derivado $O(V+E)$ independente de UI/Three.js (`graph.ts`) com taxonomia 0D–1D–2D (`0d-0d`, `0d-1d`, `1d-1d`, contratos futuros `0d-2d`/`1d-2d`/`2d-2d`) e preservação de cache em edições puramente visuais.
  - `CON-02` Componentes conectados determinísticos (`components.ts`) diferenciando subestruturas independentes, nós/barras isoladas, nós coincidentes em componentes distintos e componentes carregados sem caminho até apoios.
  - `CON-03` União controlada de nós (`operations.ts`, `commands.ts`) sem agrupamento transitivo indevido (política de diâmetro de clique), prévia geométrica/semântica, verificação de conflitos de apoio/barra degenerada, agregação segura de cargas nodais e Undo/Redo atômico.
  - `CON-04` Divisão analítica de barras (`loads/split.ts`, `commands.ts`, `transactions.ts`) com conservação exata de força ($< 10^{-6}\text{ N}$) e momento ($< 10^{-5}\text{ N}\cdot\text{m}$) inclusive em barras com `endOffsetsM` bilaterais (mapeamento sobre `clear-span`), preservação de releases externos, continuidade interna e evolução `1:1 → 1:N` da associação física IFC reversível via Undo.
  - `CON-05` Classificação real de interseções 3D (`intersections.ts`) distinguindo cruzamentos reais de cruzamentos aparentes em planta XY (`intentional-separation`), com operação atômica `connect-intersection`.
  - `CON-06` / `CON-07` Conectividade até apoios e compatibilidade cinemática de liberações com transformação 3D local→global (`support-release.ts`).
  - `CON-08` / `CON-09` Contratos canônicos `StructuralRigidLink` ($u_s = u_m + \theta_m \times r$, $\theta_s = \theta_m$, detecção de ciclos/cadeias como `inconclusive`, `rigid-links.ts`) e `endOffsetsM` em referenciais `global`/`local` (`end-offsets.ts`), com evolução aditiva validada em `schemaVersion: 1` (`rigidLinks`, `endOffsetsFrame`, `parentMemberId`).
  - `CON-10` / `CON-11` Triagem preliminar de mecanismos em 4 níveis (`mechanism-screening.ts`, incluindo posto de restrições de corpo rígido 6-DOF sem substituir solver) e **Potential Load Path — Topological Inspection** (`load-path.ts`, alcance topológico sem simular fluxo de esforços).
- **Integração na Validation Engine & Readiness Gate (`validation/rules/connectivity.ts`, `readiness.ts`):**
  - 10 novas regras (`CON-001`–`CON-010`, total **59 regras modulares**) e expansão do Readiness Gate (`topologyValid`, `connectivityChecked`, `constraintsChecked`, `supportConnectivityChecked`, `mechanismScreeningCompleted`, `unresolvedMechanismWarnings`, `surfaceModelReady`, `meshReady`, **`numericalStabilityVerified: false`**, **`solverReady: false`**).
- **Connectivity Workspace UI (`connectivity-panel.tsx`, `connectivity-copy.ts`, `viewer.tsx`, `globals.css`):**
  - Painel integrado em `PT-BR`, `EN` e `FR` mantendo identidade Vermelho Mineral, modos de visualização não destrutivos, ações transacionais (merge, split, rigid links, end offsets, load path) e sincronização com Dual View (`Physical`, `Analytical`, `Overlay`, `Split`).
- **Verificações reproduzidas:**
  - `npm run typecheck`: PASS (`0` erros) · `npm run lint`: PASS (`0` erros, `0` avisos)
  - `npm test`: PASS (**`203/203`** em `29` arquivos; `193` V0.4.0 + `10` suítes `22.1`–`22.10`)
  - `npm run test:ifc-reference`: PASS (`5/5` IfcOpenShell `0.8.5`) · `npm run test:loads-ifc-reference`: PASS (`5/5`)
  - `npm run benchmark:connectivity`: `90` entidades (`15.81 ms` frio / `0.518 ms` cache / visual-hit `0.394 ms`), `1.274` (`29.77 ms` / `3.245 ms`), `10.584` (`251.26 ms` / `27.709 ms`), `54.144` (`1,750.06 ms` / `149.908 ms`, `+81.90 MB` heap) + 4 cenários de estresse (`200` componentes, `400` cruzamentos, `120` rigid links, `10` splits sucessivos)
  - Builds: `npm run build` PASS (`8` páginas) · `GEOGEN_STATIC_EXPORT=1 npm run build` PASS (`8` páginas)
  - Playwright + Axe WCAG 2.2 AA: `test:connectivity:browser`, `test:validation:browser`, `test:roadmap:browser`, `test:aks`, `test:dual-view:browser` — todos PASS (`0` erros, `0` violações Axe, `0px` overflow)
- **Limitações registradas:** `numericalStabilityVerified: false`, `solverReady: false`; superfícies/lajes analíticas pertencem à `V0.4.2`; transferência de cargas superficiais à `V0.4.3`; malha FEM à `V0.4.4`; validação em tablet físico e GPU dedicada segue pendente.
- **Próximo passo:** Revisão humana da branch `feat/connectivity-stability-engine` e início da **`V0.4.2 — Analytical Surface Core`** conforme [V041_FINAL_HANDOFF_TO_V042.md](docs/v041/V041_FINAL_HANDOFF_TO_V042.md) (seção *Slab and Surface Connectivity Architecture*).

## V0.4.0 — Structural Validation Engine (11/12/2026)

- **Validation Core desacoplado de UI/Three.js (`aks/src/lib/aks/structural/validation/`):**
  - Política centralizada de tolerâncias em SI (`tolerances.ts`), identidade determinística independente de ordem e sem timestamps (`fingerprint.ts`), contexto com spatial hashing 3D para nós e AABBs de barras (`context.ts`), registro modular com ordenação topológica por dependências (`registry.ts`) e taxonomia 0D/1D/2D (`types.ts`) pronta para lajes/superfícies na `V0.4.2`.
  - **49 regras determinísticas** em 7 categorias: integridade referencial (`REF-001`–`REF-008`), geometria (`GEO-001`–`GEO-010`), seções paramétricas/DXF (`SEC-001`–`SEC-006`), materiais e compatibilidade isotrópica (`MAT-001`–`MAT-006`), vínculos e liberações (`BND-001`–`BND-006`), carregamentos/casos/combinações (`LOD-001`–`LOD-008`) e consistência IFC físico–analítica (`IFC-001`–`IFC-005`).
  - **Correções transacionais seguras (`fixes.ts`):** prévia explícita, verificação estrita de fingerprint/revisão (`stale-revision`), execução via Command Bus com Undo/Redo e revalidação automática.
  - **Readiness Gate (`readiness.ts`):** avaliação formal em 8 eixos separando `modelValid` de **`solverReady: false`** (literal estrito).
- **Validation UI (`validation-panel.tsx`, `validation-copy.ts`, `viewer.tsx`, `globals.css`):**
  - Painel dedicado em `PT-BR`, `EN` e `FR` preservando identidade Vermelho Mineral e contraste WCAG 2.2 AA (tokens `light-dark()` corrigidos após auditoria Axe), integrado ao Explorer, Inspector e Dual View com destaque não destrutivo, 7 filtros, Issue Inspector, aviso de revisão desatualizada e prévia/aplicação de correções seguras.
- **Roadmap oficial sincronizada (`ROADMAP.md`, `aks/src/lib/aks/roadmap.ts`):** 6 macrofases e 39 marcos incorporando `V0.4.0`–`V0.4.5`, evolução `V0.5.0`–`V1.0.0` e `Structural Design Engine` de longo prazo, validada 1:1 por `tests/roadmap.test.mjs` e `scripts/verify-roadmap.mjs`.
- **Verificações reproduzidas:**
  - `npm run typecheck`: PASS (`0` erros) · `npm run lint`: PASS (`0` erros)
  - `npm test`: PASS (**`193/193`**, 184 existentes + 9 suítes novas `18.1`–`18.9`)
  - `npm run test:ifc-reference`: PASS (`5/5` IfcOpenShell `0.8.5`) · `npm run test:loads-ifc-reference`: PASS (`5/5`)
  - `npm run benchmark:validation`: `90` entidades (`19.94 ms` frio / `0.404 ms` cache), `1.274` (`54.56 ms` / `3.031 ms`), `10.584` (`502.07 ms` / `26.776 ms`), `54.144` (`3,813.83 ms` / `162.195 ms`, `163.85 MB` heap delta)
  - Builds: `npm run build` (Next.js) PASS · `GEOGEN_STATIC_EXPORT=1 npm run build` PASS
  - Playwright + Axe WCAG 2.2 AA: `test:validation:browser`, `test:roadmap:browser`, `test:aks`, `test:dual-view:browser` — todos PASS (`0` erros, `0` violações Axe)
- **Limitações registradas:** `solverReady: false`; conectividade topológica completa e mecanismos pertencem à `V0.4.1`; superfícies/lajes nativas à `V0.4.2`; validação em tablet físico e GPU dedicada segue pendente.
- **Próximo passo:** Revisão humana de `feat/structural-validation-engine` e início da **`V0.4.1 — Connectivity & Stability Engine`** conforme [V040_FINAL_HANDOFF_TO_V041.md](docs/v040/V040_FINAL_HANDOFF_TO_V041.md).

## Polimento de UI da Viewport e Menu `...` (11/12/2026)

- **Menu overflow `...` (`viewer-topbar.tsx`, `viewer.tsx`, `globals.css`):** Substituídas classes CSS inexistentes (`gg-menu-positioner`/`gg-menu`/`gg-menu__item`/`gg-menu__sep`) pelos seletores canônicos com `z-index: 80`, superfície opaca elevada, borda/sombra do design system, ícones alinhados, `Menu.RadioGroup` para idiomas e limite de altura sem corte prematuro (`max-block-size: min(680px, ...)`). Garantido `manuallyToggled` no carregamento interativo de exemplos IFC para que todas as 14 subopções funcionem de ponta a ponta.
- **Barra de ferramentas CAD e ViewCube (`structural-modeler-ui.tsx`, `globals.css`):** Corrigida a colisão com o ViewCube (`.aks-modeler-strip` agora reserva `150px` / `144px` em touch / `136px` em `<= 600px` via `:has(.gg-view-cube)`), removido o scroll horizontal substituindo por grupos com quebra limpa (`flex-wrap`) e container queries adaptativas (`@container`), e reposicionado `.gg-v05-tools` (`Vistas`) abaixo do ViewCube quando o modelador analítico está ativo.
- **Polimento geral do workspace (`globals.css`, `structural-project.tsx`):** Definidos tokens ausentes (`--gg-bg-surface`, `--gg-bg-hover` e `--gg-text` → `--gg-text-primary`), compactada a faixa `.aks-view-strip` em linha única no desktop, corrigido o scroll em `.gg-drawer:has(> .aks-project-pane)` e refinados accordions, rótulos, barra de comandos e barra de status.
- **Verificações executadas:** `npm run lint`, `npm run typecheck`, `npm test` (`184/184`), `npm run build`, `npm run test:aks`, `npm run test:modeler:browser`, `npm run test:dual-view:browser` e suíte Playwright dedicada cobrindo todas as subopções do menu `...`, sobreposição zero em `1920×1080`, `1440×900`, `1280×800`, `768×1024` e `375×812` (claro/escuro) e `0` violações Axe WCAG 2.2 AA.

## V0.3.5 — Phase C (Gemini — Verificação Independente, Correções Locais, Preparação V0.4.0 & Release · 10/12/2026)

- **Parecer final:** **`Approved with limitations`** (`solverReady: false`). Zero bloqueadores `Critical` ou `High`.
- **Verificação matemática e geométrica independente:** Oráculos Python `3.15.2` (50 dígitos `Decimal`) + probes Node/Three.js validaram sincronização de câmeras (`rel_err ≤ 1,33e-16`, `0,0` drift em 100 iterações), picking sob escala CSS 2:1 + offset (`0,0` erro NDC na fronteira do divisor), `visualClipping` e Window/Crossing com vértices atrás da câmera, **`FIX-M05`** (`clearLength = 3,25 m`, `det = +3,25`, `0` reconstruções de geometria e `0` escritas de matriz em edição de cor), `LoadGraphicsCache` (LRU, invalidação por revisão imutável, `bytesAfterDispose === 0`) e Discrepancy Inspector (`axis_deviation` `6,67e-16`, sem links falsos).
- **Quatro correções locais verificadas:**
  - `FIX-DV01` (`label-layout.ts` + regressão em `label-layout.test.mjs`): ordenação por prioridade e teto `Math.max(budget, 200)` no modo `"all"` de rótulos.
  - `FIX-DV02` (`viewport.tsx`): extensão de `distinctColors` para considerar divergência de `layers.selection` entre panes.
  - `FIX-DV04` (`aks/app/globals.css`): reposicionamento de `.aks-pane-bar` acima de `.akg-selection-bar` ao selecionar elemento IFC em Split View.
  - `FIX-DV05` (`aks/app/globals.css`): grade vertical com espaçamento em `.aks-dual-fields > label` em telas estreitas (`375×812`).
- **Suítes e evidências:** `lint`, `typecheck`, **`184/184`** testes unitários, `5/5` `test:ifc-reference` (`IfcOpenShell 0.8.5`), `5/5` `test:loads-ifc-reference`, builds Next.js normal e estático (`GEOGEN_STATIC_EXPORT=1`), todas as `11` suítes Playwright + Axe (`0` erros, `0` violações WCAG 2.2 AA), incluindo `WEBGL_lose_context` → `restoreContext()`, e benchmark independente `100 / 1.000 / 10.000` barras (`1,40 ms` p50 aquecido vs `62,70 ms` V0.3.4).
- **Limitações registradas:** `REV-DV03` (primeira ativação fria de gravidade `10k` = `66,30 ms` p50 vs `< 50 ms`; Split orbit `420,60 ms` sob ANGLE SwiftShader com `7,00 ms` CPU), `REV-DV06` (tampas de corte em planos compartilhados), `REV-DV07` (comparação angular longitudinal; eixos transversais `not-evaluated`), `REV-DV08` (validação pendente em GPU física e tablet físico).
- **Documentação entregue:** 9 relatórios Phase C em `docs/v035/` e 7 documentos arquiteturais preliminares da **`V0.4.0 — Structural Validation Engine`** em `docs/v040/`. Roadmap sincronizada (`19` marcos, `V0.3.5` `implemented`, `V0.7.1`–`V0.7.4` `planned`).
- **Próximo passo:** Revisão e merge humano no GitHub (`feat/loads-supports` → `feat/dual-view-system` → `main`), seguido da Phase A da `V0.4.0`. [Handoff final V0.3.5](docs/v035/V035_FINAL_HANDOFF.md)

## V0.3.5 — Phase B (10/12/2026)

- **Branch** `feat/dual-view-system` sobre `63892bc948e6d3773959e670f77ffab5fd5310d3`. A baseline V0.3.4 passou os 168 testes. A Phase A e a linhagem permanecem documentadas abaixo.
- **Implementação** Canvas e renderer únicos, scissor e câmera por painel, overlay e Split, camada e clipping por painel, seleção por vínculos IFC explícitos, prismas incrementais, cache limitado de cargas, rótulos em tela e inspeção de discrepâncias.
- **Estado** V0.3.5 implementada em Phase B e com revisão independente pendente. `StructuralProject.schemaVersion` permanece 1 e o inventário mantém `solverReady: false`.
- **Resultados** 183 testes unitários, lint, typecheck, referências IFC, builds normal e estático e suítes Playwright/Axe da V0.3.5 aprovados. A troca aquecida em 10 mil barras mediu p50 de 1,40 ms no navegador e a mudança de cores dos prismas mediu 6,32 ms em CPU com zero reconstruções. A primeira seleção de gravidade mediu 66,30 ms p50. O Split com caso denso ficou abaixo da meta de 30 FPS no SwiftShader.
- **Verificação e próxima ação** [Relatório técnico](docs/v035/TECHNICAL_REPORT.md), [benchmarks](docs/RENDERING_BENCHMARKS.md) e [handoff de revisão](docs/v035/V035_GEMINI_REVIEW_HANDOFF.md). Reproduzir em GPU física e tablet durante a Phase C. A V0.4.0 consumirá evidências do projeto em uma etapa própria de validação.

## O que mudou na V0.3.5 — Phase A (Gemini — Auditoria, Arquitetura Multi-Viewport & Especificação UI/UX)

- **Baseline reproduzida em `feat/dual-view-system` (`63892bc`):** `npm run typecheck` (`0` erros), `npm test` (`168/168` PASS). Dependências confirmadas: `three@0.187.0`, `@react-three/fiber@9.8.2`, `react-resizable-panels@4.24.3`, `zustand@5.1.0`, `@base-ui/react@1.9.0`, `vaul@1.1.2` (**`@react-three/drei` não instalado — não adicionar**).
- **Auditoria do renderer existente (`V035_AUDIT.md`):** Mapeados `viewport.tsx`, `viewport-cameras.ts`, `viewport-scopes.ts`, `camera-state.ts`, `structural-scene.ts`, `structural-layer.ts`, `physical-sections-layer.ts`, `section-prism.ts`, `load-layer.ts`, `display.ts`, `instancing.ts`, `display-pipeline.ts`, `display-effects.ts`, `display-profiles.ts`, `inspection-scene.ts`, `spatial-colors.ts` e `viewer.tsx`. Identificados seis gargalos objetivos, incluindo `isAnalytical()` global (bloqueando Split misto e clipping em analítico), reconstrução integral de `BufferGeometry`/`InstancedMesh` (`FIX-M05`) com cascata para `analyticalLayer`, fallback unbatched de `InstancedBatchManager` em `opacity < 1`, falta de `syncResolution` por scissor pass e ausência de recuperação em `webglcontextrestored`.
- **Resolução da arquitetura multi-viewport (`V035_RESEARCH.md` §2, `V035_RENDERER_CONTRACT.md`):** Resolvida a divergência dos documentos preliminares em favor da arquitetura híbrida **`B + C*`**: único `WebGLRenderer` + scissor multi-viewport (estendendo `viewport-cameras.ts`) + cena canônica única com `Layers 0..11` (preservando invariante single-parent de `Object3D` para `loaded.model.scene`) + materiais pré-compilados e `InstancedBufferAttribute` por pane + pools explícitos (`SectionPrismGeometryPool` + `LoadGeometryCache` LRU).
- **13 especificações entregues + 6 preliminares atualizados + protótipo visual não destrutivo:** `V035_BASELINE.md`, `V035_AUDIT.md`, `V035_RESEARCH.md`, `V035_IMPLEMENTATION_PLAN.md`, `V035_RENDERER_CONTRACT.md`, `V035_DUAL_VIEW_CONTRACT.md`, `V035_CAMERA_SYNC_SPECIFICATION.md`, `V035_SELECTION_BRIDGE_SPECIFICATION.md`, `V035_CACHE_INVALIDATION_SPECIFICATION.md`, `V035_DISCREPANCY_SPECIFICATION.md`, `V035_UI_SPECIFICATION.md`, `V035_ACCEPTANCE_TESTS.md`, `V035_CODEX_HANDOFF.md` e `docs/v035/mockups/dual-view-wireframes.html` (Desktop/Tablet/Mobile, Vermelho Mineral, temas claro/escuro).
- **Passagem da Phase A para a Phase B** [V035_CODEX_HANDOFF.md](docs/v035/V035_CODEX_HANDOFF.md) registra o contrato original e a base `feat/dual-view-system`. A execução da Phase B está resumida acima.

## O que mudou na V0.3.4 — Phase C (Gemini — Verificação Independente, Correções Locais & Preparação V0.3.5)

- **Revalidação independente da V0.3.3 (`2184181`):** Todos os itens `FIX-M01`–`FIX-M04` e `FIX-M06`–`FIX-M09` confirmados em código e por oráculos Python `3.15.2` (50 dígitos `Decimal` + teorema de Green): `FIX-M01` ($\le 1{,}64\times 10^{-15}$), `FIX-M04` (`Object.is(EIyz, 0)` em $0^\circ$/$90^\circ$, preservado em $0{,}5^\circ$), `FIX-M06` (6 pares elásticos $\le 2{,}92\times 10^{-16}$, `K_rel_err = 1,19e-7` em $\nu = 0{,}5 - 10^{-9}$), `FIX-M02`/`M03`/`M07`/`M08`/`M09` verificados. `FIX-M05` formalmente incorporado ao plano de performance da **V0.3.5**. Parecer: **`Approved with limitations`** ([V033_POST_FIX_INDEPENDENT_REVIEW.md](docs/v033/V033_POST_FIX_INDEPENDENT_REVIEW.md)).
- **Verificação matemática, metamórfica e IFC independente da V0.3.4:** Oráculos Python `3.15.2` (50 dígitos + quadratura Gauss-Legendre de 5 pontos) validaram peso próprio, projeção a $60^\circ$, trapézio oblíquo 3D, binário puro de força nula, cinemática térmica (inclusive perfil L rotacionado/espelhado), offsets, Neumaier e 9 invariantes metamórficas (incluindo forças polares $QF$ vs momentos axiais $-QM$ no espelhamento oblíquo) com erro relativo $\le 6{,}47\times 10^{-16}$. Seis casos STEP IFC2x3/IFC4/IFC4X3_ADD2 auditados.
- **Quatro correções locais verificadas (`FIX-L01`–`FIX-L04`):**
  - `FIX-L01` (`aks/app/globals.css`): substituição de tokens azuis remanescentes do AKG por **AKS Vermelho Mineral** (`#9E3B3E` / `#E5B2B3`) nos controles de cargas.
  - `FIX-L02` (`loads/examples.ts`): correção de `referenceZ` para `[0, 0, 1]` / `[1, 0, 0]` (vigas horizontais dos 12 exemplos agora aprumadas).
  - `FIX-L03` (`load-layer.ts`): pontas de seta 3D ortogonais (`fin2`) e símbolos 3D de apoio (pirâmide/placa cruzada) legíveis em qualquer órbita.
  - `FIX-L04` (`loads/query.ts` + regressão em `loads-engine.test.mjs`): snap de projeção $\le 10^{-8}$ (`load-zero-projection`), suporte a $\rho = 0$ com bloqueio de gravidade nula, e bloqueio de avaliação térmica isotrópica em materiais anisotrópicos/ortotrópicos/compostos (`load-thermal-material`).
- **Suítes e benchmarks reproduzidos:** `lint`, `typecheck`, **`168/168`** testes (`npm test`), `5/5` corpus IFC buildingSMART (`IfcOpenShell 0.8.5`), `5/5` `test:loads-ifc-reference`, builds normal e estático, todas as suítes Playwright + Axe (0 erros, 0 violações) e benchmark independente `100 → 10.000` barras ($O(N)$ linear confirmado).
- **Documentação entregue:** 11 relatórios de revisão (`docs/v033/V033_POST_FIX_INDEPENDENT_REVIEW.md` + 10 arquivos em `docs/v034/`) e 6 documentos arquiteturais preliminares da **V0.3.5 — Dual View System** em `docs/v035/`. Roadmap sincronizada (19 marcos, `V0.3.3` e `V0.3.4` em `implemented`).
- **Limitações mantidas:** `solverReady: false`; `REV-L05` (política conservadora para atributos `$` omitidos em IFC), `FIX-M05`, `REV-L06`–`REV-L09`; sem homologação comercial BIM nem tablet físico.
- **Próximo passo:** Revisão humana e merge de `feat/loads-supports` na `main`, seguido do início da **V0.3.5 — Dual View System** ([V034_FINAL_HANDOFF.md](docs/v034/V034_FINAL_HANDOFF.md)).

## O que mudou na V0.3.4 — Phase B

- O checkpoint `2184181` cobre FIX-M01–M04 e M06–M09. FIX-M05 segue para a V0.3.5. [Correções](docs/v033/V033_POST_REVIEW_FIXES.md) · [Regressão](docs/v033/V033_FIX_REGRESSION_REPORT.md)
- Apoios, liberações, ações, casos e combinações usam as coleções nativas e o histórico. O renderer usa uma camada própria para os símbolos. O importador guarda as declarações IFC que exigem verificação ou ficam indisponíveis. `solverReady: false`. [Relatório e testes](docs/v034/TECHNICAL_REPORT.md)
- Validação local com 167 testes, lint, tipos, dois builds e regressões de navegador. O corpus IFC externo passou em 5/5 amostras. As novas suítes passaram em Next.js e na exportação estática. O ensaio com 10.000 barras inclui troca de caso, filtro, seleção e abertura e save nativos. [Benchmarks](docs/LOAD_BENCHMARKS.md)
- A próxima etapa de aceitação é a revisão independente. Ensaios em tablet físico, corpus de carregamentos de exportadores comerciais e ampliação da atualização incremental de prismas continuam registrados como dependências. [Handoff para revisão](docs/v034/V034_GEMINI_REVIEW_HANDOFF.md)

## O que mudou na V0.3.4 — Phase A (Gemini — Auditoria, Pesquisa, Arquitetura & Especificação)

- **Baseline reproduzida em `f88320c` (`feat/loads-supports`):** `npm run lint` (0 erros), `npm run typecheck` (0 erros), `npm test` (`146/146`, 0 falhas), roadmap de 19 marcos intacto (`tests/roadmap.test.mjs`).
- **12 documentos consolidados em `docs/v034/`:** `V034_BASELINE.md`, `V034_AUDIT.md`, `V034_V033_CORRECTION_GATE.md`, `V034_RESEARCH.md`, `V034_IMPLEMENTATION_PLAN.md`, `V034_LOADS_DATA_CONTRACT.md`, `V034_MATHEMATICAL_SPECIFICATION.md`, `V034_COORDINATE_CONVENTIONS.md`, `V034_IFC_COMPATIBILITY_MATRIX.md`, `V034_UI_SPECIFICATION.md`, `V034_ACCEPTANCE_TESTS.md` e `V034_CODEX_HANDOFF.md` (com cross-links nos 3 rascunhos preliminares preservados).
- **Decisões críticas consolidadas para a Phase B (Codex):**
  - Gate V0.3.3 obrigatório (`FIX-M01`–`FIX-M04`, `FIX-M06`–`FIX-M09`; `FIX-M05` formalmente adiado p/ `V0.3.5`), com **política de 3 níveis para `FIX-M02`** proibindo inferência silenciosa de isotropia em materiais IFC2x3 sem `Category`.
  - Retrocompatibilidade estrita de `schemaVersion: 1` (`tx..rz` e `{ type: "unknown" }` preservados; extensão de `StructuralChangeSet` em `transactions.ts`).
  - Separação rigorosa de `Support` (6 DOFs), `MemberRelease` (eixos locais da barra `L`, independente de `sectionRotationRad`) e `KinematicConstraint` (reservado).
  - Lei física de espelhamento: vetores polares (forças: $R\vec{F}$) vs axiais (momentos: $-R\vec{M}$); desacoplamento `frame` vs `lengthMetric` (`projected` com `projectionAxis` explícito); bloqueio de `endOffsetsM` excêntricos não colineares; `convertInterval` para $\Delta T$ em `DEGREE_CELSIUS` sem offset $+273{,}15$; peso próprio declarativo com proteção intra-caso/combinação; sem solver ou forças nodais equivalentes.
- **Plano de execução usado na Phase B** [Handoff da Phase A](docs/v034/V034_CODEX_HANDOFF.md)

## O que mudou na V0.3.3 — Phase C (Gemini — Auditoria Independente & Preparação V0.3.4)

- **Reprodução independente da baseline Phase B:** `npm run lint` (0 erros), `npm run typecheck` (0 erros), `npm test` (`146/146`, 0 falhas), `npm run test:ifc-reference` (`5/5` amostras buildingSMART com oráculo IfcOpenShell 0.8.5), builds normal e estático (`GEOGEN_STATIC_EXPORT=1`) e todas as suítes Playwright + Axe (`test:materials:browser`, `test:roadmap:browser`, `test:aks`, `test:sections:browser`, `test:custom-sections:browser`, mais testes estáticos de materiais e roadmap) passaram com `0` erros de console/página e `0` violações Axe.
- **Auditoria matemática, corpus IFC de 13 casos e benchmarks:** Produzidos [V033_REVIEW.md](docs/v033/V033_REVIEW.md), [V033_MATHEMATICAL_VERIFICATION.md](docs/v033/V033_MATHEMATICAL_VERIFICATION.md) (oráculos independentes + 13 cenários STEP IFC2x3/IFC4/IFC4X3_ADD2) e [V033_FIX_LIST.md](docs/v033/V033_FIX_LIST.md) (com plano verificado de expansão do catálogo brasileiro/internacional).
- **Parecer Phase C: `Requires corrections` (V0.3.3 mantida em `pending-review`, não aprovada):**
  - `REV-M01` (**High**): `evaluateMemberStiffness` (`member.ts:5-14`) ignora `section.placement?.rotationRad` (perfis IFC rotacionados via `IfcParameterizedProfileDef.Position`), trocando silenciosamente $EI_y \leftrightarrow EI_z$ em divergência com a extrusão 3D.
  - `REV-M02` (**High**): `interpretIfcMaterial` (`ifc-material.ts:71-85`) bloqueia 100% dos materiais IFC2x3 com `IfcMechanicalMaterialProperties` (pois IFC2x3 não tem `IfcMaterial.Category`) e categorias descritivas/localizadas IFC4 (`"Structural Steel"`, `"Concreto"`, etc.) como `constitutiveModel: "unspecified"` / `analysis.ePa = undefined`.
  - `REV-M03`–`REV-M07` (**Medium**): `material.appearance.colorHex` ignorado na viewport (`physical-sections-layer.ts:30-35`); ruído numérico `EIyz = -3,64e-9 N·m²` exibido em perfil `I` simétrico; rebuild integral de buffers WebGL de prismas em edições apenas de material/cor (`viewport.tsx:862-869`); pares `(E, K)` e `(K, ν)` ausentes + status `"incomplete"` em aviso de inconsistência (`0,5% < δ ≤ 5%`); catálogo limitado a 3 materiais (zero normas brasileiras) e melhorias de UX no editor e gráfico linear.
- **Preparação arquitetônica preliminar da V0.3.4 — Loads & Supports:** Criados [V034_PRELIMINARY_ARCHITECTURE.md](docs/v034/V034_PRELIMINARY_ARCHITECTURE.md), [V034_LOADS_DATA_CONTRACT_DRAFT.md](docs/v034/V034_LOADS_DATA_CONTRACT_DRAFT.md) e [V034_DEPENDENCY_MATRIX.md](docs/v034/V034_DEPENDENCY_MATRIX.md) (nenhum código de produção da V0.3.4 implementado).
- **Próximo passo:** Codex aplicar [`docs/v033/V033_FIX_LIST.md`](docs/v033/V033_FIX_LIST.md) (`FIX-M01`–`FIX-M07`) e revalidar para aprovar a `V0.3.3` antes de iniciar a `V0.3.4`.

## O que mudou na V0.3.3 — Phase B

- A Material Engine avalia elasticidade isotrópica e calcula propriedades de barras prismáticas com as seções existentes. Materiais têm definições compartilhadas, revisão, histórico e evidência IFC. O arquivo de projeto permanece no schema 1, e a biblioteca portátil tem formato próprio.
- IFC2x3 e IFC4 preservam unidade e valor de origem, associações e composições. IFC4.3 permanece experimental. A biblioteca em PT-BR, EN e FR inclui editor, comparação, gráfico elástico, atribuição múltipla e persistência local. A vista por material cobre linhas analíticas e prismas derivados.
- O oráculo sintético correto de rigidez axial é `4e9 N`. O benchmark cobre 100, 1.000 e 10.000 membros. [Matemática](docs/v033/V033_MATHEMATICAL_VERIFICATION.md) · [Benchmark](docs/MATERIAL_BENCHMARKS.md)
- Lint, TypeScript, 146 testes unitários, builds normal e estático e cinco referências IFC passaram. A verificação em navegador cobriu AKS, núcleo estrutural, modelador, seções, DXF, materiais e Roadmap. [Comandos e resultados](docs/v033/TECHNICAL_REPORT.md#verificações)
- A Phase C deve revisar limites numéricos, casos IFC e comportamento em tablet físico. A V0.3.4 pode consumir massa e peso de barra para gerar cargas explícitas, com uma política de gravidade, offsets e identidade de cargas. [Handoff](docs/v033/V033_GEMINI_REVIEW_HANDOFF.md)

## O que mudou na V0.3.3 — Phase A (Gemini)

- **Auditoria, pesquisa e especificação completa (9 documentos em `docs/v033/`):** `V033_AUDIT.md`, `V033_RESEARCH.md`, `V033_IMPLEMENTATION_PLAN.md`, `V033_MATERIAL_DATA_CONTRACT.md`, `V033_MATHEMATICAL_SPECIFICATION.md`, `V033_IFC_COMPATIBILITY_MATRIX.md`, `V033_UI_SPECIFICATION.md`, `V033_ACCEPTANCE_TESTS.md` e `V033_CODEX_HANDOFF.md`. Núcleo matemático da Material Engine não foi implementado nesta fase (responsabilidade do Codex na Phase B).
- **Roadmap oficial atualizada e Roadmap UI no site:** [ROADMAP.md](ROADMAP.md) e [aks/src/lib/aks/roadmap.ts](aks/src/lib/aks/roadmap.ts) unificados com verificação automática 1:1 ([aks/tests/roadmap.test.mjs](aks/tests/roadmap.test.mjs)), incorporando as 5 macrofases e 19 etapas (incluindo `V0.7.1`–`V0.7.4` coordenação MEP/aberturas e `V0.8.0` intercâmbio IFC/BCF). Modal nativo `<dialog>` acessível (`RoadmapDialog`) acionado pela navegação e por acesso direto `/#roadmap`, traduzido em PT-BR/EN/FR, temas claro/escuro e responsivo.
- A especificação original da Phase A permanece em [V033_CODEX_HANDOFF.md](docs/v033/V033_CODEX_HANDOFF.md).

## O que mudou na V0.3.2

- Importação DXF ASCII em worker, com unidade confirmada, transformação OCS/WCS, tesselação por flecha, seleção de camadas e entidades, diagnóstico topológico e reparo explícito de gaps.
- Seções personalizadas com proveniência, biblioteca pessoal, substituição transacional de geometria, atribuição, extrusão e persistência. [Fluxo e exemplos](docs/CUSTOM_SECTION_ENGINE.md)
- Revisão independente Phase C e correções `REV-01`–`REV-07`: tolerâncias baseadas estritamente em pontos sobre o contorno com retificação de `bulge` raso, preservação de orientação no plano XZ/vista Frontal, propriedades `yc`/`zc`/`I*,O` e marcador de preview referenciados à origem CAD (`referenceOriginM`), preservação de `VERTEX` Z em `POLYLINE` R12, tesselação adaptativa para placas multifuradas e compatibilidade DXF ampliada (`ansi_1252` case-insensitive, grupos `-5..-1`, `LWPOLYLINE` sem `90`, vértice de fechamento duplicado com `bulge`, `ARC 0°→360°`). Veredito pós-correção: **Approved with limitations**.
- A próxima etapa é V0.3.3 — Material Engine. A homologação com exportações reais de aplicações CAD e em tablet físico permanece aberta. [Revisão Phase C](docs/v032/V032_REVIEW.md) · [Fix list](docs/v032/V032_FIX_LIST.md)

### Verificações executadas na V0.3.2

- Lint, TypeScript e **130/130** testes aprovados (incluindo regressões `REV-01`–`REV-07` e probes matemáticos adversariais independentes). Builds Next.js normal e estático passaram.
- As regressões `test:aks`, `test:structural:browser`, `test:modeler:browser` e `test:sections:browser` passaram em Next.js. Os testes Structural, Modeler, Section Engine e Custom Sections passaram também no site estático. O fluxo DXF verificou seleção física e preservação de câmera e canvas, com zero violações de Axe em quatro estados. [Navegador normal](docs/v032/evidence/browser.json) · [Navegador estático](docs/v032/evidence/static-browser.json)
- As cinco comparações de IFC passaram, com 85 verificações de limites contra os oráculos IfcOpenShell 0.8.5 preservados localmente. O benchmark DXF mediu seis cenários, incluindo rejeição explícita acima do teto de vértices. [IFC independente](docs/v032/evidence/ifc-reference.json) · [Benchmark DXF](docs/CUSTOM_SECTION_BENCHMARKS.md)

## O que mudou na V0.3.1

- Núcleo TypeScript de seções com 13 famílias, subtração de vazios, integração poligonal, fórmulas analíticas, eixos principais, torção verificada por família e método individual por propriedade.
- Biblioteca, catálogo IPE, editor vetorial, atribuição múltipla, revisão compartilhada, rotação e biblioteca pessoal, integrados ao Explorer, Inspector e Undo/Redo.
- Prisma derivado no viewport com instâncias por definição. Preservação do modelo físico IFC original e exploração de perfis geométricos declarados.
- Testes unitários e fixtures independentes, Playwright com Axe e benchmark de quatro cenários. [Contratos e exemplos](docs/SECTION_ENGINE.md) · [Benchmark](docs/SECTION_BENCHMARKS.md)

### Verificações executadas na V0.3.1

- `npm run lint` e `npm run typecheck` passaram. `npm test` aprovou 99/99 testes.
- Builds Next.js normal e estático aprovados. Regressões `test:aks`, `test:structural:browser`, `test:modeler:browser` e integração `test:sections:browser` aprovadas. Modeler e Section Engine também testados com a exportação estática. [Navegador normal](docs/v031/evidence/browser.json) · [Navegador estático](docs/v031/evidence/static-browser.json)
- `npm run test:ifc-reference` comparou cinco modelos buildingSMART com os oráculos IfcOpenShell 0.8.5 recuperados do checkout local do AKG. Os hashes coincidem com os registrados na comparação original. O corpus e os oráculos estão no diretório ignorado `aks/test-results/v012/corpus/`. [Resultado da verificação independente](docs/v031/evidence/ifc-reference.json)

### Pendências da Section Engine

- A homologação em tablet físico continua aberta. Os ensaios de tablet e celular rodaram em emulação touch.
- Perfis IFC sem interpretação compatível conservam a evidência. Catálogo brasileiro, perfis compostos e métodos avançados de torção/cisalhamento precisam de fontes e validação próprias. Alterações da camada ainda recriam os buffers de instâncias.

## O que mudou na V0.3.0

1. **Núcleo puro de modelagem (`aks/src/lib/aks/structural/`):**
   - `transactions.ts` e `history.ts`: `StructuralChangeSet` reversível, aplicação forward/inverse, transações atômicas com rollback e pilha Undo/Redo de sessão.
   - `cplane.ts`: CPlanes predefinidos (`World XY/XZ/YZ`, faces padrão) e customizados (3 pontos não colineares, offset normal, alinhamento a nó/barra), guarda de paralelismo na interseção raio–CPlane e grid estrutural dinâmico.
   - `numeric-input.ts`: parser numérico determinístico sem `eval()` (`;`, vírgula decimal, `@`, `c:`, `mm`/`cm`/`m`, `deg`/`rad`).
   - `spatial-index.ts`: `IncrementalStructuralIndex` com atualização $O(k)$ por `StructuralChangeSet`.
   - `snap.ts`: Structural OSNAP (`node`, `endpoint`, `midpoint`, `intersection` 3D real com rejeição de cruzamento aparente, `perpendicular`, `nearest`, `grid`, `origin`), restrições (`Ortho`, `Axis Lock`, `Plane Lock`, `Direction Lock`, `Polar Tracking`) e política explícita de conectividade (`connect-existing`, `independent-node`, `split-and-connect`).
   - `selection.ts`: filtros, Window (E→D) vs Crossing (D→E), incidentes, componente conexo, grupos e inversão.
   - `generators.ts`: geradores paramétricos complementares (`portal-frame`, `spatial-frame`, `truss-simple`, `truss-warren`) com preview não mutante e sem fabricação de apoios/seções/materiais.
   - `commands.ts`: Command Bus unificado (`create-polyline`, `move-entities`, `copy-entities`, `rotate-entities`, `mirror-entities`, `array-entities`, `split-member`, `merge-nodes`, `delete-entities`, `rename-entity`, `renumber-entities`, grupos, `restore-ifc-entity`, `generate-structure`) mantendo `applyStructuralCommand` retrocompatível.
   - `command-bar.ts` e `interaction.ts`: aliases estáveis, autocomplete multilíngue, máquina de estados formal e preview dinâmico não mutante.
   - `model.ts`, `query.ts` e `serialization.ts`: extensão retrocompatível de `schemaVersion: 1` com `groups`, `modifications` (edição controlada sobre IFC) e `modeling` (`cplane`, `grid`, `polarIncrementDeg`).
2. **Viewport e interface (`aks/src/features/viewer/`):**
   - `structural-workspace.ts`: integração completa de histórico, multi-seleção, CPlane, grid, OSNAP, máquina de estados, Command Bar e índice incremental.
   - `structural-scene.ts`, `structural-layer.ts`, `viewport.tsx`: inversa exata `modelPosition`/`modelDirection`, grid de CPlane, preview/rubber-band temporário, multi-seleção destacada e raycast de autoria sem alterar dimensões do canvas na troca de vistas.
   - `structural-modeler-ui.tsx`, `structural-project.tsx`, `viewer.tsx`, `structural-copy.ts`, `globals.css`: Toolbar de autoria, Command Bar, painel contextual, Status Bar, gestão de grupos, renumeração, badge e restauração de edições sobre IFC, 100% paridade PT-BR/EN/FR.
3. **Verificação, benchmarks e documentação:**
   - `tests/structural-modeler.test.mjs`, `scripts/benchmark-modeler.mjs`, `scripts/verify-modeler.mjs`.
   - `docs/STRUCTURAL_MODELER.md` (inclui `Future Section Engine — V0.3.1`), `docs/STRUCTURAL_COMMANDS.md`, `docs/STRUCTURAL_PRECISION_AND_SNAPPING.md`, `docs/STRUCTURAL_TRANSFORMATIONS.md`, `docs/STRUCTURAL_BENCHMARKS.md`, `docs/v03/TECHNICAL_REPORT.md`, `ARCHITECTURE.md`, `DATA_SCHEMA.md`, `ROADMAP.md`, `ADR.md`.

## Verificações históricas da V0.3.0

- `npm run typecheck`: aprovado (0 erros).
- `npm run lint`: aprovado (0 erros, 0 avisos).
- `npm test`: **87/87** aprovados (76 V0.1/V0.2 + 11 suítes cobrindo todos os 28 casos obrigatórios da V0.3.0).
- `npm run benchmark:modeler`: aprovado (`docs/v03/evidence/modeler-benchmark.json`); índice incremental `0,032 ms` p50 vs `19,467 ms` rebuild completo em 10.000 nós/barras (~608× mais rápido).
- `npm run build` e `GEOGEN_STATIC_EXPORT=1 npm run build`: ambos aprovados.
- `npm run test:aks`, `npm run test:structural:browser`, `npm run test:modeler:browser` e `AKS_TEST_STATIC=1 node scripts/verify-modeler.mjs`: todos aprovados com 0 erros de console/página e 0 violações Axe WCAG 2.2 AA.

## Limitações registradas na V0.3.0

- `npm run test:ifc-reference`: bloqueado antes das comparações porque o oráculo externo `test-results/v012/corpus/oracle/2x3-architecture.json` e o corpus associado não existem no checkout (não fabricado).
- Validação em tablet físico segue pendente (verificado via emulação touch 768×1024 no Playwright).
- A camada WebGL principal (`LineSegments2`/`Points`) ainda reconstrói buffers ao confirmar um commit; o preview em tempo real utiliza camada temporária dedicada.
