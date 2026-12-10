# AKS V0.3.5 · Relatório técnico da Phase B

**Branch** `feat/dual-view-system`  
**Commit-base** `63892bc948e6d3773959e670f77ffab5fd5310d3`  
**Situação** implementada em Phase B, revisão independente pendente.

A branch nasceu da V0.3.4 (`feat/loads-supports`). O `main` local estava em `f88320c`. A baseline recompilou e passou os 168 testes. `StructuralProject` continua canônico, schema 1. O inventário estrutural mantém `solverReady: false`. A V0.4.0 poderá consumir as evidências somente como entradas de revisão, com suas próprias verificações independentes.

O renderer compartilha uma cena, um Canvas e um contexto WebGL. A câmera, o frustum, o recorte, o filtro de camadas e o picking pertencem ao painel. A ponte física-analítica consome associações documentadas. Os prismas e gráficos de cargas são derivados visuais descartáveis. O rótulo em tela é independente do buffer de uma carga.

| Entrega | Arquivos principais |
| --- | --- |
| Workspace, toolbar, divisor, modos e estado | `viewer.tsx`, `dual-view-controls.tsx`, `dual-view.ts`, `presentation-store.ts`, `load-display.ts`, `globals.css` |
| Renderização, câmera, clipping e picking | `viewport.tsx`, `viewport-cameras.ts`, `camera-state.ts`, `dual-view-pass.ts`, `inspection-scene.ts`, `display.ts` |
| Instâncias, cargas e textos | `structural-scene.ts`, `structural-layer.ts`, `physical-sections-layer.ts`, `geometry-resource-cache.ts`, `load-layer.ts`, `load-graphics-cache.ts`, `label-layout.ts` |
| Seleção e discrepâncias | `selection-bridge.ts`, `discrepancies.ts`, `ifc-discrepancy-input.ts`, `ifc/extract.ts` |

**FIX-M05** verificado por identidade de geometria, contadores de reconstrução e testes de atualização de cor, matriz e compactação. **REV-L07** verificado por oráculos de prioridade, interseção de retângulos e clipping, e por troca de modo no navegador com contagem de segmentos preservada.

A renderização de IFC translúcido usa ordenação de objetos do Three.js. Cortes orientados independentes recortam a geometria e o picking. Contornos e preenchimentos técnicos continuam no fluxo de cortes globais existente. Desktop e tablet usam popovers. O telefone tem alternância de painel e uma folha inferior com abas de camadas, discrepâncias e Inspector. Os controles foram exercitados com emulação touch. A revisão em tablet físico e GPU dedicada permanece pendente.

As preferências visuais persistem no armazenamento local por ID do projeto, com sanitização do schema versionado. A seleção retém IDs explícitos do modelo e suas associações. O enquadramento usa seus correspondentes nos dois domínios quando as câmeras estão vinculadas. A seleção por janela usa o volume projetado em coordenadas homogêneas para tratar segmentos que cruzam o plano da câmera.

## Limites da implementação

- A paleta por seção e por tipo de membro usa as definições dos prismas. O IFC original conserva seus materiais de origem e os estilos e filtros semânticos do visualizador IFC.
- O corte orientado tem recorte geométrico e picking por painel. A geração de contornos e preenchimentos técnicos para esses planos orientados está pendente.
- A inspeção de diferenças angulares usa o eixo longitudinal declarado. A comparação transversal de frames IFC arbitrários requer evidência adicional. Quando a fonte não declara eixo comparável, o Inspector mostra a comparação como não avaliada.
- O ciclo de cargas frias ainda é síncrono. Para 10 mil barras, a avaliação e a montagem dos 290 mil segmentos de gravidade levam a 66,30 ms p50 no navegador. A meta de 30 FPS em Split também ficou acima do desempenho observado no SwiftShader. [Benchmarks](../RENDERING_BENCHMARKS.md)

## Verificação

`npm test` passou 183 testes. Lint, typecheck, referência geométrica IFC, cinco casos de referência IFC de cargas e builds normal e estático passaram. As suítes Playwright cobrem a regressão de importação, autoria, seções, DXF, materiais, roadmap, cargas e apoios. As suítes novas exercitam câmeras vinculadas e independentes, persistência por projeto, encaixe de viewport, discrepância IFC, mudança de modelo e restauração após perda de contexto.

O teste de carga grande localiza os casos por ID e verifica 29 segmentos por barra no caso de gravidade. O número vem de cinco setas de cinco segmentos e quatro ligações entre as caudas. A ordem das opções da lista pode variar com a serialização do projeto.

## Evidências visuais

- [Split no desktop, PT-BR claro](evidence/desktop-split-pt-light.png).
- [Sobreposição no desktop com apoios e cargas](evidence/desktop-overlay-pt-light.png).
- [Discrepância de material IFC e destaque vinculado](evidence/desktop-ifc-material-mismatch.png).
- [Tablet emulado, inglês escuro](evidence/touch-en-dark.png) e [telefone emulado, francês claro](evidence/touch-fr-light.png).
- [Playwright e Axe no Next.js](evidence/dual-view-browser.json) e [ciclo de recursos WebGL](evidence/rendering-browser.json).
- [Playwright e Axe na exportação estática](evidence/dual-view-static-browser.json) e [ciclo de recursos no export estático](evidence/rendering-static-browser.json).

Consulte [arquitetura](../../ARCHITECTURE.md), [ADR](../../ADR.md), [benchmarks](../RENDERING_BENCHMARKS.md), [verificação geométrica](V035_GEOMETRIC_VERIFICATION.md), [reprodução dos modelos](../../aks/examples/dual-view/README.md) e [handoff para revisão](V035_GEMINI_REVIEW_HANDOFF.md).
