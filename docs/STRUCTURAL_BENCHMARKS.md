# Benchmarks estruturais V0.2.0

Medições sintéticas em Windows, Intel Core 7 240H, Node.js 22.14.0. Os dados de entrada já estavam em memória. GPU, latência do navegador, projetos reais e execução de solver ficam fora destas medições.

## Comparação do pipeline IFC herdado

O script `node --experimental-strip-types scripts/benchmark-v012.mjs` foi executado antes da edição. Para uma comparação com menor interferência, a mesma revisão base `c38675a` e a versão atual foram executadas em sequência com o mesmo Node, dependências e fixture de paredes IFC. Os tempos incluem extração e normalização da cena. A memória é o heap ativo de uma iteração, sensível a GC.

| Paredes | V0.1 p50 / p95 (ms) | V0.2 p50 / p95 (ms) | Heap ativo V0.1 / V0.2 (MiB) |
|---:|---:|---:|---:|
| 1 | 1,59 / 2,35 | 1,60 / 2,47 | 53,39 / 54,14 |
| 100 | 6,10 / 7,17 | 6,40 / 10,08 | 60,64 / 62,31 |
| 1.000 | 31,84 / 34,81 | 34,23 / 35,79 | 166,93 / 168,11 |
| 10.000 | 348,42 / 378,02 | 357,70 / 379,99 | 281,85 / 281,37 |

As medianas de 1.000 e 10.000 ocorrências subiram 2,39 ms e 9,28 ms nessa execução. A distribuição em 100 ocorrências mostrou a maior diferença relativa no p95. Séries adicionais seriam necessárias para atribuir a diferença a uma etapa específica.

[Baseline coletada antes da implementação](v02/evidence/baseline-ifc.json) · [Baseline pareada](v02/evidence/baseline-ifc-controlled.json) · [V0.2 pareada](v02/evidence/current-ifc.json)

## Novo núcleo estrutural

`npm run benchmark:structural` usa reticulados sintéticos determinísticos, 4 aquecimentos e 20 amostras por escala. Os valores são p50 / p95 em ms. Resolução, incidência e comprimentos medem consultas em lote sobre todos os elementos. A derivação visual mede a preparação de dados para renderização.

| Operação | 100 + 100 | 1.000 + 1.000 | 10.000 + 10.000 |
|---|---:|---:|---:|
| Construir modelo | 0,052 / 0,144 | 0,298 / 0,470 | 2,264 / 2,719 |
| Construir índices e quadros | 0,188 / 0,377 | 0,986 / 1,448 | 15,782 / 16,537 |
| Resolver extremos | 0,010 / 0,013 | 0,075 / 0,169 | 0,756 / 1,043 |
| Consultar incidências | 0,004 / 0,017 | 0,043 / 0,053 | 0,337 / 0,470 |
| Consultar comprimentos | 0,005 / 0,011 | 0,061 / 0,094 | 0,430 / 0,617 |
| Calcular quadros do zero | 0,071 / 0,158 | 0,228 / 0,374 | 5,283 / 5,960 |
| Componentes conexos | 0,031 / 0,058 | 0,138 / 0,229 | 1,625 / 1,874 |
| Diagnósticos | 0,152 / 0,329 | 0,876 / 1,676 | 8,322 / 8,950 |
| Editar um nó e reindexar | 0,137 / 0,243 | 0,655 / 0,859 | 9,766 / 10,343 |
| Derivar a vista analítica | 0,103 / 0,188 | 0,709 / 1,020 | 7,528 / 8,616 |
| Variação de heap p50 (MiB) | 1,05 | 8,50 | 30,87 |

## Importação das amostras de demonstração

| IFC4 sintético | Importação total p50 / p95 (ms) | Adaptador analítico p50 / p95 (ms) |
|---|---:|---:|
| Físico | 2,998 / 7,506 | 0,057 / 0,153 |
| Analítico | 3,456 / 3,874 | 0,302 / 0,467 |

A amostra analítica reteve 32 registros no projeto. As medições de heap do core incluem temporários de todos os passos da iteração. Projetos densos, arquivos IFC de produção, uso de GPU e dispositivo físico exigem ensaios específicos. [Dados brutos](v02/evidence/structural-benchmark.json)


---

# Benchmarks do Structural Modeler V0.3.0

Medições sintéticas via `npm run benchmark:modeler` (Windows, Intel Core 7 240H, Node.js 22.14.0, 3 aquecimentos + 15 amostras por escala, CPU Node sem GPU). Compara a reindexação completa (`structuralQuery`) com a atualização incremental (`IncrementalStructuralIndex.applyChangeSet`), além de OSNAP indexado, Undo/Redo por `StructuralChangeSet`, translação em lote e divisão de barra.

| Operação (p50 / p95 em ms) | 100 + 100 | 1.000 + 1.000 | 10.000 + 10.000 |
|---|---:|---:|---:|
| Reindexação completa ao mover 1 nó (`structuralQuery`) | 0,295 / 0,480 | 1,468 / 2,066 | 19,467 / 21,346 |
| Atualização incremental (`IncrementalStructuralIndex`) | 0,057 / 0,145 | 0,023 / 0,035 | 0,032 / 0,113 |
| OSNAP estrutural indexado (`resolveStructuralPoint`) | 0,063 / 0,106 | 0,171 / 0,280 | 0,672 / 0,748 |
| Undo (`undoStructuralProject`) | 0,008 / 0,027 | 0,012 / 0,026 | 0,092 / 1,237 |
| Redo (`redoStructuralProject`) | 0,007 / 0,037 | 0,010 / 0,061 | 0,091 / 1,266 |
| Mover lote de 50 nós (`move-entities`) | 0,204 / 0,545 | 0,980 / 1,446 | 14,010 / 14,721 |
| Dividir barra no ponto médio (`split-member`) | 0,130 / 0,815 | 0,824 / 1,185 | 10,929 / 11,548 |
| Delta de heap p50 (MiB) | 1,41 | 9,67 | 30,95 |

- **Ganho medido em 10.000 nós/barras:** `incrementalIndexUpdate` opera em **0,032 ms p50** frente a **19,467 ms p50** do rebuild completo (~608× menor latência de índice durante edição interativa).
- **Preview de gerador paramétrico** (`spatial-frame` 5×5×4): **0,079 ms p50 / 0,106 ms p95**.
- **Nota de honestidade:** a atualização de buffers WebGL (`LineSegments2` / `Points`) continua reconstruindo a camada visual ao confirmar um commit, enquanto o hover/rubber-band usa um layer temporário leve separado (`buildPreviewLayer`) sem reconstruir a malha analítica principal. [Dados brutos V0.3.0](v03/evidence/modeler-benchmark.json)
