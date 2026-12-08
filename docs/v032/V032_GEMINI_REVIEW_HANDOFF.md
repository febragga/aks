# V0.3.2 — Handoff para revisão independente

A implementação está no working tree de `feat/custom-sections`, com a V0.3.1 e a V0.3.2 sobre `534a319`. Arquivos novos incluem os documentos originais da auditoria e o código das duas versões. A relação de arquivos por versão e a baseline ajudam a delimitar o diff. [Relatório técnico](TECHNICAL_REPORT.md#arquivos-criados-e-modificados) · [Baseline](BASELINE.md)

## Caminho a revisar

| Arquivo | Responsabilidade e perguntas de revisão |
|---|---|
| [dxf-parser.ts](../../aks/src/lib/aks/structural/sections/dxf-parser.ts) | `inspectDxf` valida pares de grupos, seções, sequência POLYLINE e limites. Conferir rejeição de arquivo truncado, flags, coordenadas e encodings. Verificar se os registros incompatíveis permanecem visíveis e se a detecção de espaço de papel corresponde aos exemplos reais. |
| [dxf-geometry.ts](../../aks/src/lib/aks/structural/sections/dxf-geometry.ts) | `arbitraryAxes` mapeia OCS e `projectDxfEntities` resolve plano, origem, tolerâncias e cordas em SI. Conferir normal invertida, bulge negativo, translação em coordenadas distantes e limite de flecha relativo ao raio. |
| [dxf-topology.ts](../../aks/src/lib/aks/structural/sections/dxf-topology.ts) | `reconstructDxfTopology` cria um grafo com hash espacial e union-find, verifica interseções e grau, extrai ciclos e classifica por aninhamento. Revisar clusters transitivos, arestas quase coincidentes, contatos entre contornos, ambiguidade de gaps e custo em entradas densas. |
| [dxf-import.ts](../../aks/src/lib/aks/structural/sections/dxf-import.ts) e [engine.ts](../../aks/src/lib/aks/structural/sections/engine.ts) | `reconstructDxfSection` avalia uma região selecionada no kernel existente. Confirmar momento polar, J indisponível, marca de aproximação, orientação de exterior e vazios e soma de contribuições centrais e excêntricas. |
| [dxf-worker.ts](../../aks/src/lib/aks/structural/sections/dxf-worker.ts) e [assistente](../../aks/src/features/viewer/components/section-dxf-import.tsx) | Verificar cancelamento, respostas obsoletas, desbloqueio somente depois de unidade e confirmação de reparo, e descarte do arquivo bruto. O worker é gerado no pré-build para Next.js e exportação estática. |
| [commands.ts](../../aks/src/lib/aks/structural/commands.ts), [serialization.ts](../../aks/src/lib/aks/structural/serialization.ts) e [Biblioteca](../../aks/src/features/viewer/components/section-library.tsx) | A criação com atribuição é uma transação. A substituição exige a revisão vigente. Conferir Undo/Redo, rollback, a separação entre bibliotecas e a reabertura com `schemaVersion: 1`, inclusive projetos V0.3.1. |
| [section-prism.ts](../../aks/src/features/viewer/scene/section-prism.ts) e [physical-sections-layer.ts](../../aks/src/features/viewer/scene/physical-sections-layer.ts) | Reuso do prisma e do instancing. Conferir orientação, vazios, seleção por ID de membro e inserção por origem CAD longe do centroide. |

## Invariantes e decisões revisadas

- A etapa de cálculo recebe um exterior e seus vazios imediatos, todos em SI. A classificação de regiões usa áreas dos laços para ordenar a contenção. As propriedades são calculadas pela Section Engine. A área calculada, a orientação dos eixos e a transformação WCS são verificáveis de forma independente.
- O teto de registros em `ENTITIES` passou de 100.000 na recomendação da matriz para 20.000, acompanhado de limites para segmentos, vértices e comparações. O ensaio de 10.000 mostra reconstrução e rejeição explícita de uma cadeia fechada acima do teto de vértices.
- Coincidência numérica usa tolerância derivada de escala e precisão de ponto flutuante. O reparo trabalha com a distância solicitada, limitada a 2 mm e 1% da escala do perfil. Só pares mutuamente inequívocos são candidatos. As coordenadas de origem, distância e ponto médio permitem rever o deslocamento.
- A aproximação de arcos usa `θ = 4 atan(bulge)` e flecha limitada também a `10⁻⁴r`. O plano é verificado antes da projeção, usando um limite conservador sobre a circunferência subjacente. Conferir falsos negativos legítimos em arcos curtos e unidades muito pequenas.
- A definição persiste o contorno validado, metadados de origem, curvas suportadas, revisões e reparos. A seleção de uma região com ilha ou região disjunta cria apenas a definição escolhida. J permanece indisponível mesmo com momento polar calculado.

## Reprodução

Execute em `aks/` com Node.js 22.

```text
npm run lint
npm run typecheck
npm test
npm run build
npm run test:custom-sections:browser
npm run test:aks
npm run test:structural:browser
npm run test:modeler:browser
npm run test:sections:browser
npm run test:ifc-reference
npm run benchmark:custom-sections
```

Para rever a exportação estática, rode `npm run build` com `GEOGEN_STATIC_EXPORT=1`. Defina `AKS_TEST_STATIC=1` para os scripts de navegador. Os oráculos de `test:ifc-reference` pertencem ao corpus independente, ignorado pelo Git.

Há 126 testes aprovados, dos quais 27 grupos exercitam DXF. Compare as referências analíticas de perfis, produtos de inércia, anéis e volume com as operações no código. Os testes de navegador verificam o fluxo com arquivos locais em Next.js e no asset estático. [Testes DXF](../../aks/tests/dxf-sections.test.mjs) · [Script de navegador](../../aks/scripts/verify-dxf-sections.mjs) · [Evidências normal](evidence/browser.json) · [Evidências estática](evidence/static-browser.json) · [Benchmark](../CUSTOM_SECTION_BENCHMARKS.md)

## Verificação externa pendente

Testar as mesmas geometrias exportadas de Rhino e AutoCAD em DXF ASCII, incluindo elevação OCS, bulge negativo, um layer misto, papel e anotações. Comparar área, contagem de vazios e coordenadas com as ferramentas CAD. Em tablet físico, verificar rolagem de inventários, zoom e seleção de vértice, reparo com gestos de toque e download de projetos. As fixtures existentes são sintéticas e os testes touch foram executados em emulação. [Guia de exportação](../RHINO_AUTOCAD_TO_AKS.md) · [Exemplos](../CUSTOM_SECTION_ENGINE.md#exemplos-educacionais)
