# AKS V0.4.2 · Analytical Surface Core

## Resultado

**Approved with limitations.** A implementação está em `feat/analytical-surface-core`, com baseline V0.4.1 em `6e4ddd7`. O núcleo usa o mesmo modelo, histórico, Material Engine, grafo e Validation Engine. O roadmap indica revisão pendente para aceite de produto devido ao subconjunto de autoria avançada, IFC e hardware verificado.

| ID | Implementação e limites |
| --- | --- |
| SRF-01 | Superfície planar e subentidades canônicas com proveniência. Tipologia construtiva, comportamento e confirmação independentes. |
| SRF-02 | Contornos retos, côncavos ou convexos, em planos arbitrários. Propriedades líquidas e brutas. Triangulação de apresentação. |
| SRF-03 | Seção homogênea de espessura constante, reutilizável, editável, duplicável e com integridade de exclusão. |
| SRF-04 | Material existente, rigidez teórica, volume, massa e peso superficial informativo. |
| SRF-05 | Eixos locais, rotação de representação e inversão de normal com preservação geométrica. Reorientação com restrições locais exige revisão. |
| SRF-06 | Referência superior, média, inferior e offset personalizado. Excentricidade registrada no vínculo. |
| SRF-07 | Aberturas passantes poligonais com autoria, translação, rotação, duplicação e exclusão. Rebaixos e nichos ficam pendentes. |
| SRF-08 | Relações pontuais e lineares, adjacência mista, condições de contorno fixas/livres, detecção e revisão de candidatos. Interfaces elásticas distribuídas pendentes. |
| SRF-09 | Retângulo, polígono, nós ordenados e ciclo de barras. Seleção na vista e digitação no plano ativo, presets iniciais, translação e rotação física. Edição por alças continua pendente. |
| SRF-10 | Subconjunto IFC de faces e extrusões, associados ao original, com confirmação de inferências. IFC de espessura variável, BRep genérico, conexão linear/área e cobertura sistêmica por versão pendentes. |
| SRF-11 | Oito regras SRF no catálogo existente. O readiness 2D pode ser verdadeiro para casos confirmados e mecanicamente caracterizados. |
| SRF-12 | Superfícies e volumes gráficos vazados, eixos, vínculos, seleção, enquadramento e integração com as quatro vistas. |
| SRF-13 | Extensão do schema v1, leitura de versões anteriores, round-trip, Undo/Redo, fingerprints e testes de referências. |
| SRF-14 | Testes unitários, regressões IFC, benchmark sintético de escala e automação de navegador. |

## Evidência

A [auditoria da baseline](V042_BASELINE_AUDIT.md) registra 203/203 testes em 29 arquivos. A V0.4.2 passou em 217/217 testes, em 30 arquivos, com 14 novos testes. Passaram `npm run lint`, `npm run typecheck`, `npm run build` e `GEOGEN_STATIC_EXPORT=1 npm run build`. Ambos os builds geraram oito páginas. As suítes `test:ifc-reference` e `test:loads-ifc-reference` passaram com 5/5 cada.

O catálogo agora tem 67 regras. Foram acrescentadas `SRF-GEO-001` (contorno), `SRF-REF-001` (referencial/offset), `SRF-OPN-001` (aberturas), `SRF-SEC-001` (seção/espessura), `SRF-MAT-001` (material/constitutivo), `SRF-CON-001` (vínculos), `SRF-BND-001` (condições de borda) e `SRF-IFC-001` (idealização e confirmação). A referência geométrica e constitutiva verifica D = 4.500.000 N·m, massa de 7.200 kg e espessura de 0,12 m, com regressão da abertura em duas vistas. Consulte a [matriz de testes](SURFACE_TEST_MATRIX.md).

Em Chromium, o fluxo de superfície verificou autoria, abertura, quatro modos de vista, Undo/Redo e round-trip. A análise Axe da área verificada retornou zero ocorrências. Passaram também as regressões de vista dupla, conectividade, validação, roadmap e o smoke test geral do AKS. Na exportação estática, tablet e telefone emulados reabriram o projeto e inspecionaram a área líquida por toque. [Playwright em produção](surface-browser-next.json) · [Playwright estático](surface-browser-static.json) · [Roadmap estático](roadmap-browser-static.json)

### Benchmarks de Node.js

| Superfícies | Geometria (ms) | Triangulação (ms) | Candidatos (ms) | Conectividade fria/quente (ms) | Validação (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 3,185 | 4,732 | 19,602 | 18,885 / 1,205 | 60,181 |
| 100 | 9,874 | 46,369 | 22,183 | 86,740 / 12,805 | 87,855 |
| 1.000 | 95,483 | 96,513 | 221,721 | 743,056 / 85,790 | 468,824 |

A maior amostra mista contém 4.000 barras, 2.000 interfaces e 2.000 aberturas. Uma renomeação preservou o cache de conectividade em todas as escalas. O [benchmark IFC](surface-benchmark.json) registrou 1.001 propostas de extrusão em um IFC4 sintético, com 57,638 ms para extração e 46,466 ms para índice e adaptação. Os arquivos IFC2x3, IFC4 e IFC4.3 de referência mantiveram extração física, mas não trazem casos que comprovem conversão de superfícies analíticas em todas as versões.

A amostra linear de 54.144 entidades mediu 2.195,11 ms fria e 218,089 ms quente na V0.4.2, frente a 2.402,02 ms e 163,157 ms na baseline reproduzida. As execuções tiveram comandos concorrentes e são amostras do ambiente, com aumento observado no maior cache quente. Resultados em [baseline linear](connectivity-v041-baseline.json), [regressão linear](connectivity-v042-linear.json) e [escalas mistas/IFC](surface-benchmark.json).

### Pendências de homologação

Faltam amostras independentes por versão IFC para superfícies analíticas e apoios lineares, edição por alças, casos densos de sobreposição/candidatos, medição de longo bloqueio do thread principal, tablet físico e GPU dedicada. O contrato já suporta declarar liberações e vínculos elásticos, com autoria e tradução IFC limitadas no escopo entregue. Consulte as etapas de [transferência e malha](V042_FINAL_HANDOFF_TO_V043.md).

## Fronteiras de análise

`loadTransferReady` é pendente para modelos 2D; `meshReady`, `numericalStabilityVerified` e `solverReady` são falsos. O [handoff para V0.4.3](V042_FINAL_HANDOFF_TO_V043.md) documenta conservação e prevenção de dupla contagem na transferência futura, e a transformação cinemática para a arquitetura acoplada 1D–2D.
