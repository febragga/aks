# AKS V0.3.2 — Relatório técnico

## Estado inicial e decisões

A branch local `feat/custom-sections` parte do commit `534a319`, com a V0.3.1 preservada no working tree. A linha de base executou 99 testes, com o corpus IFC independente disponível localmente. A auditoria, o plano, a matriz DXF, a matriz de aceitação e o handoff do Gemini foram conferidos contra o código e permanecem disponíveis para comparação. [Baseline](BASELINE.md) · [Auditoria](V032_AUDIT.md) · [Plano](V032_IMPLEMENTATION_PLAN.md) · [Matriz DXF](V032_DXF_COMPATIBILITY_MATRIX.md) · [Aceitação](V032_ACCEPTANCE_TESTS.md) · [Handoff recebido](V032_CODEX_HANDOFF.md)

Foi mantido o parser ASCII dedicado, a confirmação obrigatória de unidade, a reconstrução pelo grafo de extremidades, o reparo mediante confirmação, o uso da Section Engine e o cabeçalho de persistência `schemaVersion: 1`. A implementação usa limites de 20.000 registros em `ENTITIES` e 20.000 segmentos tesselados, com teto adicional de 8.192 vértices no conjunto de contornos e orçamento de comparações. A origem computacional local e a transformação WCS persistida permitem manter precisão numérica e rastreabilidade. A flecha ganha um teto relativo a cada raio. O reparo obedece a limites absolutos e relativos à escala, e regiões materiais desconectadas exigem seleção explícita de uma por definição. [Decisões de arquitetura](../../ADR.md)

## Arquitetura e cobertura DXF

O navegador transfere o DXF para um worker local. O parser interpreta cabeçalhos, camadas e registros e emite inventário por entidade. A reconstrução converte apenas as entidades escolhidas, avalia a região selecionada pelo núcleo existente e devolve o rascunho validado. Cancelar encerra o worker e descarta o rascunho. O esbuild existente gera o asset do worker no pré-build, inclusive para exportação estática. Nenhuma dependência nova foi adicionada. [Pipeline e limites](../DXF_IMPORT_PIPELINE.md)

O subconjunto inclui `LINE`, `LWPOLYLINE`, `POLYLINE` 2D com `VERTEX` e `SEQEND`, `ARC`, `CIRCLE` e bulges de ambos os sinais. `SPLINE`, `ELLIPSE`, `INSERT`, `HATCH`, sólidos, malhas e geometrias com espessura ou largura ficam inventariados como incompatíveis. A seleção dos registros define a geometria entregue ao cálculo. Anotações e entidades no espaço de papel têm exclusão indicada no inventário. Os formatos binário e DWG são rejeitados. [Cobertura e referências DXF](../DXF_COMPATIBILITY.md) · [Guia Rhino e AutoCAD](../RHINO_AUTOCAD_TO_AKS.md)

O usuário confirma mm, cm, m, in ou ft. `$INSUNITS` pode pré-selecionar uma unidade e `$MEASUREMENT` tem função informativa. Linhas chegam em WCS e curvas e polilinhas 2D usam OCS. O pipeline aplica os eixos arbitrários do DXF, converte para SI, mede o desvio em relação ao plano e translada a origem para perto do perfil. A definição registra origem e base WCS e preserva as curvas analíticas suportadas na proveniência. O contorno por cordas é a entrada do cálculo e da extrusão.

## Reconstrução, reparo e propriedades

O grafo espacial consolida coincidências numéricas, sinaliza duplicatas e degenerações, verifica graus, contatos, sobreposições e cruzamentos, e percorre componentes fechados de grau dois. O aninhamento dos ciclos distingue material, vazios e ilhas pela paridade da profundidade. A orientação canônica normaliza o exterior e os vazios antes da última validação pelo kernel. Cada definição usa uma região material selecionada e seus vazios imediatos. [Reconstrução topológica](../SECTION_TOPOLOGY_RECONSTRUCTION.md) · [Validação e diagnósticos](../CUSTOM_SECTION_VALIDATION.md)

As extremidades abertas geram propostas somente quando o pareamento é inequívoco dentro do limite. A interface mostra a distância, permite pré-visualizar o movimento ao ponto médio e exige aprovação da geometria resultante. A validação é executada de novo após o movimento. A operação registra as posições anteriores e a final. O usuário pode restaurar a geometria do rascunho ou cancelar a operação. [Fluxo de reparo](../CUSTOM_SECTION_REPAIR.md)

`evaluateSection` calcula área, centroide, momentos e produto de inércia, momentos e eixos principais, módulos resistentes elásticos, raios de giração e momento polar. As propriedades obtidas por contornos com curvas tesseladas carregam o método `arc-chords` e o limite de flecha. J, empenamento, centro de cisalhamento, áreas efetivas e módulos plásticos ficam explicitamente indisponíveis para seções DXF. [Métodos e convenções](../SECTION_ENGINE.md)

## Biblioteca, interface e modelo físico

A Biblioteca de seções oferece o assistente com arquivo, unidade, camadas, entidades, diagnósticos, revisão de propriedades e salvamento. As vistas originais, reconstruídas e validadas permitem enquadrar, ampliar, deslocar, ver grade, selecionar segmentos e vértices, inspecionar coordenadas e localizar descontinuidades. A seção pode ser criada e atribuída a uma ou várias barras em uma transação. Substituir a geometria de uma definição compartilhada mantém seu ID e exige a revisão esperada. Undo/Redo recupera cada versão com sua proveniência e inserção.

A inserção usa o centroide por padrão. A origem do CAD pode ser escolhida dentro do limite da precisão de visualização. A seção segue o mesmo referencial local, rotação por membro, adaptador prismático e instâncias da V0.3.1. Faces, tampas e vazios foram verificados por triangulação, volume orientado e seleção física no navegador. O IFC de origem permanece preservado.

A biblioteca pessoal pode salvar, reabrir e incorporar uma definição independente em outro projeto. A seção pode ser exportada em um projeto nativo contendo só a definição. A persistência armazena a geometria canônica e metadados opcionais de unidade, transformação, fonte, curvas, reparos e método. O projeto reabre sem o DXF original. O formato mantém a leitura dos projetos anteriores. [Bibliotecas e exemplos](../CUSTOM_SECTION_ENGINE.md) · [Contrato persistido](../STRUCTURAL_PROJECT_FORMAT.md)

## Testes, regressões e benchmark

| Verificação em `aks/` | Resultado |
|---|---|
| `npm run lint` e `npm run typecheck` | Aprovados |
| `npm test` | 126/126. Os 99 anteriores e 27 grupos novos |
| `npm run build` e `GEOGEN_STATIC_EXPORT=1 npm run build` | Aprovados |
| `npm run test:aks` | Aprovado em Next.js, incluindo Axe da home e do viewer |
| `npm run test:structural:browser`, `npm run test:modeler:browser` e `npm run test:sections:browser` | Aprovados em Next.js e na exportação estática |
| `npm run test:custom-sections:browser` | Aprovado em Next.js e na exportação estática com `AKS_TEST_STATIC=1` |
| `npm run test:ifc-reference` | Cinco modelos e 85 verificações de limites contra IfcOpenShell 0.8.5 |
| `npm run benchmark:custom-sections` | Seis cenários, com 100, 1.000 e 10.000 segmentos abertos e fechados |

Os testes matemáticos usam referências independentes de área composta, inércias e volume, além da aproximação de círculos, arcos e bulges. Os testes de integração cobrem inclusive arquivo truncado, cancelamento, exclusões, reparo, atribuição múltipla, seleção por prisma, alternância de vistas com câmera e canvas preservados, substituição compartilhada e reutilização em novo projeto. Axe registrou zero violações nas quatro vistas testadas. [Testes unitários](../../aks/tests/dxf-sections.test.mjs) · [Navegador normal](evidence/browser.json) · [Navegador estático](evidence/static-browser.json) · [IFC independente](evidence/ifc-reference.json)

No perfil fechado de 1.000 segmentos, os p50 de reconstrução, propriedades e prisma foram 19,22 ms, 38,21 ms e 10,90 ms. O caso fechado de 10.000 termina no teto de vértices com diagnóstico. O caso aberto de 10.000 termina com diagnóstico de contorno aberto. As medições foram feitas em CPU com entradas sintéticas. [Metodologia e resultados](../CUSTOM_SECTION_BENCHMARKS.md)

## Evidência visual

| Captura | Verificação |
|---|---|
| [Seção vazada validada](evidence/01-dxf-hollow-preview.png) | Unidade, contornos, vazio e propriedades |
| [Modelo físico](evidence/02-dxf-physical-model.png) | Prisma da definição personalizada atribuída a barras |
| [Contorno aberto](evidence/03-dxf-open-gap.png) | Extremidades e distância do gap |
| [Reparo explícito](evidence/04-dxf-explicit-repair.png) | Revisão do perfil após aplicar a proposta |
| [Tablet em francês](evidence/05-dxf-tablet-fr.png) | Tema escuro e layout touch emulado |

## Arquivos criados e modificados

| Grupo | Arquivos criados na V0.3.2 |
|---|---|
| Domínio | `dxf-parser.ts`, `dxf-geometry.ts`, `dxf-topology.ts`, `dxf-import.ts` e `dxf-worker.ts` em `aks/src/lib/aks/structural/sections/` |
| Interface | `section-dxf-import.tsx`, `dxf-preview.tsx` e `dxf-copy.ts` no viewer |
| Execução e verificação | `prepare-dxf-runtime.mjs`, `dxf-fixtures.mjs`, `generate-dxf-examples.mjs`, `verify-dxf-sections.mjs`, `benchmark-dxf-sections.mjs` e `dxf-sections.test.mjs` |
| Exemplos e documentação | Oito exemplos em `aks/examples/custom-sections/`, oito guias técnicos em `docs/` e a baseline, relatório, handoff e evidências novos em `docs/v032/` |

Foram atualizados `sections/geometry.ts`, `sections/engine.ts`, `model.ts`, `commands.ts`, `serialization.ts`, `section-library.tsx`, `section-preview.tsx`, `globals.css`, configuração de versão e scripts, `aks/README.md`, arquitetura, ADR, schema, roadmap, handoff, formato estrutural e documentação da Section Engine. A V0.3.1 já continha outras alterações no working tree. [Handoff de implementação e revisão](V032_GEMINI_REVIEW_HANDOFF.md)

## Limitações e questões de revisão

- A homologação depende de arquivos de fato exportados por Rhino e AutoCAD e de um tablet físico. Os arquivos de verificação são sintéticos e Playwright emulou tela pequena e toque.
- O editor desta etapa oferece inspeção, filtro, reversão das escolhas do rascunho e reparo de gaps. Desenho livre e edição numérica de vértices ficam para uma etapa complementar.
- O controle de desvio de arcos é conservador para suporte fora do plano. A leitura ocidental legada e os limites de escala, densidade e extensão precisam ser confrontados com arquivos CAD reais. Casos próximos dos limites de precisão e reparos múltiplos são focos da revisão independente.

## Preparação para a V0.3.3

A definição geométrica e o material mantêm IDs independentes. O próximo contrato poderá representar E, G, Poisson, densidade, resistências, dilatação e modelos constitutivos. Produtos como EA, EI e GJ exigem as propriedades geométricas e de material correspondentes e convenções de eixos compatíveis. Uma seção DXF tem material definido pelo usuário no fluxo estrutural. [Roadmap da Material Engine](../../ROADMAP.md#v033--material-engine)
