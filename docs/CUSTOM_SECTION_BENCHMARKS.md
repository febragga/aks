# Benchmark da V0.3.2 — Custom Sections

Em `aks/`, execute `npm run benchmark:custom-sections`. O script gera DXFs sintéticos com cadeias de 100, 1.000 e 10.000 segmentos, cada uma em versão fechada e aberta. Após aquecimento, registra seis amostras por cenário. O JSON guarda p50 e p95 por etapa e a variação observada de heap. As cadeias são fornecidas em entidades `LWPOLYLINE`.

## Medição de referência

Windows, Node.js v22.14.0, Intel Core 7 240H. Tempos p50 em milissegundos. A reconstrução inclui índice espacial, verificação topológica e classificação dos contornos. A coluna de propriedades inclui a validação final do kernel. O prisma inclui triangulação e geração dos buffers em CPU. [Resultados brutos](v032/evidence/benchmark.json)

| Segmentos | Cadeia | Leitura | Parser | Normalização | Reconstrução | Propriedades | Prisma | Resultado |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 100 | Fechada | 1,83 | 0,44 | 0,43 | 2,73 | 1,38 | 1,90 | Seção válida |
| 100 | Aberta | 1,41 | 1,95 | 0,26 | 1,74 | — | — | `open-contour` |
| 1.000 | Fechada | 7,10 | 4,13 | 4,07 | 19,22 | 38,21 | 10,90 | Seção válida |
| 1.000 | Aberta | 1,90 | 3,24 | 3,03 | 16,76 | — | — | `open-contour` |
| 10.000 | Fechada | 2,06 | 13,50 | 21,14 | 107,14 | — | — | `vertex-limit-exceeded` |
| 10.000 | Aberta | 2,37 | 12,92 | 15,42 | 105,30 | — | — | `open-contour` |

Para a seção fechada de 1.000 segmentos, o p50 da avaliação em cache foi 0,05 ms e o da atribuição a 1.000 barras foi 6,66 ms. A reconstrução dessa seção atingiu p95 de 206,65 ms nesta amostragem. Nas entradas de 10.000 segmentos, a variação mediana de heap foi de 22,15 MiB para a cadeia fechada e 23,19 MiB para a aberta.

A leitura depende do cache do sistema operacional. A variação de heap inclui alocações transitórias e efeitos do coletor de lixo, e seis amostras dão apenas uma indicação da cauda. O ensaio mede cada etapa em CPU. A latência da interface, transferência entre threads, GPU e consumo em tablet físico ficam fora desta medição.
