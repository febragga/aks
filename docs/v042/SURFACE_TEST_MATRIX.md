# Matriz de verificação de superfícies

| Contrato | Testes e evidência |
| --- | --- |
| Geometria, SI, massa e rigidez | `tests/surface-engine.test.mjs`, referência 6 × 4 × 0,12 m e abertura 1 × 2 m |
| Côncavo, inclinado, vertical, tradução, rotação e winding | `tests/surface-engine.test.mjs` |
| Duplicatas, segmentos degenerados, área, loops inválidos, posições não finitas e aberturas em conflito | `tests/surface-engine.test.mjs` |
| Transações, histórico, integridade de material/seção, offsets e contorno fechado | `tests/surface-engine.test.mjs` |
| Grafo 0D/1D/2D, detecção de candidatos, continuidade, condições de contorno e geometria sem triangulação canônica | `tests/surface-engine.test.mjs` |
| Geometria vazada em duas representações | Raycasting no renderer real em `tests/surface-engine.test.mjs` |
| IFC4 referência analítica e extrusão física | `tests/structural-ifc.test.mjs` e `tests/surface-engine.test.mjs` |
| IFC2x3, IFC4, IFC4.3 e cargas anteriores | `npm run test:ifc-reference` e `npm run test:loads-ifc-reference` |
| Desktop e emulação de tablet/mobile | `npm run test:surfaces:browser`, `npm run test:dual-view:browser`, `npm run test:connectivity:browser` |
| Escala e extração IFC | `npm run benchmark:surfaces -- ../docs/v042/surface-benchmark.json --ifc` |

Casos em aberto incluem cobertura tridimensional de IFC não retangular do mundo real, apoios e conexões IFC lineares, IFC ambíguo nas diferentes versões, tablet físico, atraso no thread principal e teste dedicado de GPU.
