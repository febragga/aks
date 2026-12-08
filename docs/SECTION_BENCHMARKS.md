# AKS V0.3.1 — Benchmarks de seções

Execute `npm run benchmark:sections` em `aks/`. O script mede quatro casos sintéticos, com sete amostras após aquecimento, no Node v22.14.0. Cada barra de 0,5 m tem uma atribuição explícita. As definições variam entre retângulo, I, RHS, CHS e L. O caso com uma definição usa retângulo.

| Barras | Definições compartilhadas | Geometrias da camada | Matrizes de instância | Avaliações evitadas por compartilhamento por construção da camada |
|---:|---:|---:|---:|---:|
| 100 | 1 | 1 | 6.400 B | 99 |
| 1.000 | 10 | 10 | 64.000 B | 990 |
| 10.000 | 5 | 5 | 640.000 B | 9.995 |
| 10.000 | 1.000 | 1.000 | 640.000 B | 9.000 |

| Barras / definições | Avaliação a frio p50 | Avaliação em cache p50 | Lotes físicos em CPU p50 | Reconstrução após edição p50 |
|---:|---:|---:|---:|---:|
| 100 / 1 | 0,280 ms | 0,001 ms | 0,679 ms | 0,887 ms |
| 1.000 / 10 | 0,757 ms | 0,002 ms | 3,815 ms | 5,169 ms |
| 10.000 / 5 | 0,513 ms | 0,001 ms | 5,767 ms | 18,450 ms |
| 10.000 / 1.000 | 28,622 ms | 0,093 ms | 85,824 ms | 94,193 ms |

O JSON inclui p50 e p95 para criação de definições, avaliação a frio e em cache, triangulação e geração de buffers a frio e com triangulação reutilizada, preparação de entradas, render batches em CPU, atribuição em lote, edição de seção, edição de uma extremidade, Undo/Redo e reconstrução da camada após edição. Inclui deltas de heap e ArrayBuffer, sem confundi-los com VRAM. [Amostras agregadas](v031/evidence/section-benchmark.json)

O custo da geometria cresce com a quantidade de definições e com a complexidade de cada contorno, e o custo de matrizes cresce com a quantidade de barras. A avaliação em cache reaproveita objetos de definição. A camada física ainda recria matrizes e objetos de lote quando mudam os dados ou opções. Os buffers de linha da V0.3.0 também são remontados nas alterações que mudam a camada analítica. Esses números medem CPU local. O smoke de navegador registra estatísticas de um quadro sintético para confirmar a troca de vista. Upload de buffers à GPU, latência interativa representativa e tablet físico exigem medições próprias.
