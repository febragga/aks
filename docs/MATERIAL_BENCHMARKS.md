# Benchmark da Material Engine

Execute `npm run benchmark:materials` em `aks/`. O script executa sete repetições de cada combinação de 100, 1.000 e 10.000 barras com 1 e 50 definições. Mede avaliação fria de definições, leituras em cache, propriedades por ocorrência, atribuição de todas as barras, revisão compartilhada, serialização e leitura. Verifica a alteração das rigidezes por ID.

Medianas no Windows, Node 22.14.0, Intel Core 7 240H. Tempos em milissegundos.

| Barras | Definições | Avaliar barras | Atribuir | Editar definição compartilhada | Salvar | Reabrir |
|---:|---:|---:|---:|---:|---:|---:|
| 100 | 1 | 0,162 | 0,214 | 0,364 | 0,614 | 0,487 |
| 100 | 50 | 0,175 | 0,132 | 0,291 | 0,768 | 0,411 |
| 1.000 | 1 | 0,490 | 0,891 | 1,792 | 3,435 | 2,464 |
| 1.000 | 50 | 0,431 | 0,775 | 1,360 | 3,433 | 2,433 |
| 10.000 | 1 | 5,340 | 9,825 | 13,039 | 30,266 | 21,844 |
| 10.000 | 50 | 5,349 | 9,521 | 15,492 | 32,218 | 21,762 |

O caso de 10.000 barras com 50 definições teve leitura em cache de 0,239 ms, serialização de 4.422.922 bytes e delta de heap de 48,376 MiB. O cenário usa nós e seções compartilhados para medir o custo associado à Material Engine e às transações.

Os valores de heap são a diferença entre a leitura após GC e a leitura ao fim da repetição, com objetos temporários e JSON ainda em memória. O Playwright cobre a cena de prismas, o canvas e a seleção por ID.

[Resultados por cenário e ambiente](v033/evidence/materials-benchmark.json)

## FIX-M05

A atualização incremental dos buffers de prismas para alterações de material ou cor está programada para a V0.3.5. As operações de câmera e seleção mantêm os IDs atuais. A V0.3.4 separa os símbolos de carga dos buffers de prismas e verifica a troca de caso com captura de métricas de cena.
