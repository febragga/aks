# Benchmarks · Cargas e apoios

`npm run benchmark:loads` mede 100, 1.000 e 10.000 barras em cadeia, com uma seção e um material compartilhados, cinco casos, cinco combinações, peso próprio e uma carga distribuída por barra. Foram feitas três iterações de aquecimento e 15 medições por tamanho e operação. p95 usa o método de posto mais próximo. Ambiente local Windows 11 Home Single Language, Node 22.14.0, Intel Core 7 240H, 16 threads lógicas e 16 GiB. Three.js monta os buffers de linhas na CPU nesta medição. O script grava o relatório bruto em `aks/test-results/v034/benchmark-loads.json`. [Medições registradas](v034/evidence/benchmark-loads.json)

| Operação · milissegundos p50 / p95 | 100 | 1.000 | 10.000 |
| --- | ---: | ---: | ---: |
| Validar e registrar apoios em lote | 0,32 / 0,61 | 2,11 / 5,22 | 31,47 / 55,66 |
| Expandir peso próprio | 0,38 / 0,65 | 3,51 / 10,79 | 37,37 / 66,25 |
| Avaliar e somar cinco casos com consulta fria | 0,85 / 1,53 | 5,49 / 9,10 | 66,15 / 94,93 |
| Cinco combinações com ações em cache | 0,33 / 1,61 | 1,53 / 8,41 | 40,20 / 86,98 |
| Consultar caso já calculado | 0,0003 / 0,0075 | 0,0002 / 0,0003 | 0,0002 / 0,0004 |
| Atualizar buffers de símbolos | 0,59 / 1,14 | 6,60 / 24,40 | 44,82 / 78,57 |
| Editar material compartilhado e reavaliar peso | 0,41 / 0,69 | 4,62 / 6,12 | 37,29 / 52,28 |
| Serializar e validar JSON | 1,16 / 1,75 | 18,68 / 30,98 | 101,32 / 124,11 |
| Ler e validar JSON | 0,75 / 1,02 | 11,87 / 15,71 | 79,18 / 110,93 |

Os arquivos têm 141.349, 1.357.019 e 13.603.689 bytes. Tempos de acesso ao cache estão próximos da resolução do relógio e servem apenas para diferenciar o custo da consulta do custo da renderização. Os tempos de serialização e leitura abrangem JSON e validação em memória. Montagem de buffers não inclui upload à GPU, composição do navegador ou tablets reais. A geometria regular e as definições compartilhadas limitam a generalização.

`npm run benchmark:loads -- --browser-fixtures` também exporta os três modelos usados pelo ensaio opcional `AKS_TEST_LARGE=1 npm run test:loads:browser`.

## Troca de caso no navegador

Chrome em Playwright com SwiftShader, desktop 1440 × 900. São 15 trocas por tamanho entre o caso global de gravidade e um caso distribuído de um quarto das barras. A medição inclui Playwright, a interação local e a espera pela confirmação do número de segmentos no DOM. Não é cronometração isolada de GPU.

| Barras | p50 (ms) | p95 (ms) |
| ---: | ---: | ---: |
| 100 | 42,17 | 87,75 |
| 1.000 | 51,91 | 97,85 |
| 10.000 | 147,25 | 163,26 |

O ensaio carregou os três arquivos, alternou os casos, filtrou e selecionou uma barra e verificou o JSON salvo. Em um modelo físico de uma barra, 15 mudanças entre casos e combinações preservaram a identidade do grupo de prismas, a pose da câmera e as dimensões do canvas. [Relatório do navegador](v034/evidence/next-loads.json)
