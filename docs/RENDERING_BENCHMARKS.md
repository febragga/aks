# Benchmarks de renderização · V0.3.5

As medições locais usam Windows 11, Intel Core 7 240H, 16 threads, 16 GiB de RAM, Node 22.14.0 e Edge 158.0.4370.61. Os testes de navegador usam ANGLE SwiftShader, 1440 × 900 e DPR 1. Os contadores de geometrias, texturas e chamadas vêm do `renderer.info`. O cache registra uma estimativa de buffers e IDs em bytes. A memória física de vídeo não foi medida.

## Método

1. Gere as fixtures de 100, 1.000 e 10.000 barras com `npm run benchmark:loads -- --browser-fixtures` em `aks/`.
2. Execute `npm run benchmark:dual-view` para tempo síncrono de preparação, tesselação, lotes, seleção, hover, cor, transformação, material, seção, cargas, rótulos e descarte. São 3 aquecimentos e 15 repetições.
3. Faça o build normal e execute `npm run benchmark:dual-view:browser` para abertura, mudanças de caso, orbit, pan e resize. A troca termina no `MutationObserver` que recebe o novo número de segmentos. Os intervalos de orbit/pan incluem a cadência da automação. O benchmark registra CPU por quadro e contadores de render separadamente.
4. Repita sobre o build `63892bc` com `node scripts/benchmark-dual-view-browser.mjs --baseline`. As duas versões alternam os mesmos casos e verificam o mesmo número de segmentos.
5. Execute `npm run benchmark:dual-view:cold` para repetir a primeira ativação do caso de gravidade em um contexto novo, com 3 aquecimentos e 15 amostras por tamanho.

A Phase C da V0.3.4 mediu 147,25 ms no navegador com a metodologia anterior. A reprodução local de 10 mil barras deu p50 de 62,70 ms e p95 de 96,70 ms pelo observador. O benchmark de CPU anterior gerou os buffers do caso de gravidade em 68,43 ms p50.

| Barras | V0.3.4 troca no navegador p50 | V0.3.5 troca aquecida p50 / p95 | V0.3.5 gravidade fria p50 / p95 | V0.3.5 cor compartilhada CPU p50 | Split orbit intervalo p50 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 4,00 ms | 1,20 / 1,50 ms | 2,70 / 4,10 ms | 0,15 ms | 38,90 ms |
| 1.000 | 9,10 ms | 1,20 / 1,70 ms | 10,50 / 12,70 ms | 0,53 ms | 72,90 ms |
| 10.000 | 62,70 ms | 1,40 / 1,90 ms | 66,30 / 118,80 ms | 6,32 ms | 420,60 ms |

- **FIX-M05** apresentou zero reconstruções de geometria e zero escritas em matrizes nos ensaios de cor. A atualização de cor medida corresponde ao caminho CPU dos lotes.
- **Cache frio** na V0.3.5 levou 20,70 ms p50 para construir o buffer de gravidade já avaliado de 10 mil barras. No navegador, a mediana de 66,30 ms ficou acima da meta de 50 ms. A primeira exibição avalia vãos e peso próprio por barra e gera um buffer de 290 mil segmentos na thread principal. No ensaio de alternância, o caso distribuído menor levou 16,00 ms na primeira visita.
- **Orbit e pan** Split com 10 mil barras registraram, respectivamente, 420,60 e 416,10 ms de intervalo mediano com SwiftShader. O orbit teve 7,00 ms p50 de CPU medida dentro do passe e 17 chamadas de desenho, 13 geometrias e uma textura no último quadro. O caso denso enviou 290 mil segmentos de carga, além dos prismas e eixos. O ambiente de rasterização em software ficou abaixo da referência de 30 FPS. O resultado em GPU física requer medição.
- **Recursos** o cache de dois casos de 10 mil barras estimou 13.384.444 bytes. No ciclo de troca e reabertura de modelo do smoke test, o mesmo modelo retomou a contagem de geometrias observada antes da troca.

Relatórios com mínimos, máximos, percentis e amostras. [CPU V0.3.4](v035/evidence/baseline-load-cpu.json) · [Navegador V0.3.4](v035/evidence/baseline-browser.json) · [CPU V0.3.5](v035/evidence/dual-view-cpu.json) · [Navegador V0.3.5](v035/evidence/dual-view-performance.json) · [Cache frio V0.3.5](v035/evidence/dual-view-cold.json)
