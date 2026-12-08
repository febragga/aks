# AKS V0.2.0 — relatório técnico

07/12/2026 · Unified Structural Analytical Core

## Base, auditoria e arquitetura

A V0.1.0 já tinha o workspace IFC, o worker WASM, a Knowledge Engine, o inventário de entidades analíticas, a inspeção física, a identidade vermelho mineral e PT-BR, EN e FR. A amostra existente era parcial e não declarava topologia de referência. O levantamento e a baseline refeita estão na [auditoria V0.1](../STRUCTURAL_V010_AUDIT.md).

A V0.2.0 introduz o contrato independente `StructuralProject`. Comandos manuais e o adaptador IFC produzem snapshots do mesmo domínio. O modelo armazena SI, mantém Z-up, distingue tipos e proveniência e usa IDs estáveis dentro do projeto. Geometria de barras, adjacência e componentes conexos derivam dos extremos explícitos. Um quadro ortonormal dextrógiro usa o eixo longitudinal, uma referência transversal, fallback determinístico e rotação da seção. [Arquitetura](../../ARCHITECTURE.md) · [ADR](../../ADR.md) · [Contrato](../STRUCTURAL_DATA_MODEL.md) · [Topologia](../STRUCTURAL_TOPOLOGY.md) · [Referenciais](../STRUCTURAL_COORDINATE_SYSTEMS.md)

## Leitura analítica IFC

O adaptador interpreta conexões pontuais, membros retos, posições aninhadas, vínculos de extremos, condições nodais selecionadas e atribuições físicas. Casos e cargas pontuais globais entram quando têm alvo e grandezas interpretáveis. Modelos analíticos declarados ficam em escopos próprios. A amostra IFC4 produz três nós, duas barras de 3,45 m e 6 m, quatro relações membro–nó, um apoio declarado e dois vínculos físicos.

Curvas compostas, excentricidades, grupos de resultados, dados incompletos e condições distribuídas permanecem identificáveis no Explorer. Superfícies preservam referências e contornos compatíveis, com cobertura de interpretação documentada. Os perfis e materiais guardam os dados declarados. As propriedades ausentes produzem diagnósticos. O corpus sintético cobre caminhos de IFC2x3, IFC4 e IFC4.3 experimental. [Cobertura e limites](../IFC_ANALYTICAL_ADAPTER.md)

## Operação, inspeção e persistência

- **Criação manual.** Adicione nós em XYZ, crie membros entre nós existentes, revise coordenadas e exclua entidades livres de dependências.
- **Nós e barras.** Seleção por identidade no canvas e no Explorer. Controles de visibilidade, enquadramento, eixos locais, rótulos, referência de apoio e destaque de diagnóstico.
- **Modelo físico.** O workspace IFC mantém os estilos e ferramentas existentes. Vínculos explícitos permitem navegar nos dois sentidos. Os testes verificam que o canvas e a pose da câmera permanecem durante a alternância.
- **Explorer e Inspector.** Categorias, busca paginada, unidades de apresentação, identidade, coordenadas, incidência, comprimentos, referenciais, seções, materiais, condições, relações IFC e diagnósticos.
- **Persistência.** `*.aks.json` versionado, com validação de referências e precisão dupla. Reabrir um JSON de origem IFC recupera o modelo analítico. A malha física está no IFC original.

[Comandos manuais](../STRUCTURAL_MODELING_FOUNDATION.md) · [Vistas](../DUAL_VIEW_SYSTEM.md) · [Formato](../STRUCTURAL_PROJECT_FORMAT.md) · [Diagnósticos](../STRUCTURAL_DIAGNOSTICS.md)

## Demonstração local

Inicie `npm run dev` em `aks/`.

1. Abra [Criar estrutura](http://localhost:3000/viewer?project=new). Crie A em (0, 0, 0) e B em (4, 0, 0), em metros. Adicione AB. Inspecione o comprimento de 4 m. Edite B para (3, 0, 4) e confira 5 m. Salve e reabra o JSON pelo menu.
2. Abra [IFC analítico](http://localhost:3000/viewer?sample=analytical). Em **Nós e barras**, escolha **Barras** no Explorer e selecione M2. Ative **Eixos locais**. Use **Ver elemento físico** e o vínculo inverso no Inspector físico. Em M2, os diagnósticos indicam propriedades ausentes.
3. Abra [IFC físico](http://localhost:3000/viewer?sample=physical). Alterne para **Nós e barras** e examine o diagnóstico de ausência de modelo analítico.
4. Compare a [estrutura desconectada](http://localhost:3000/viewer?example=disconnected) com o [pórtico espacial](http://localhost:3000/viewer?example=spatial). O primeiro mantém IDs independentes em coordenadas coincidentes.

[Home](evidence/00-home.png) · [Estrutura criada manualmente](evidence/01-manual-inspector.png) · [IFC analítico com eixos](evidence/02-ifc-analytical.png) · [Elemento físico associado](evidence/03-ifc-physical.png) · [IFC apenas físico](evidence/04-physical-only.png) · [Tablet emulado, tema escuro e francês](evidence/05-tablet-fr-dark.png)

## Arquivos e dependências

| Alteração | Arquivos |
|---|---|
| Criados | `aks/src/lib/aks/structural/`, `structural-scene.ts`, `structural-layer.ts`, `structural-project.tsx`, `state/structural-workspace.ts`, `structural-copy.ts`, duas amostras IFC4, duas suítes unitárias, script de navegador, benchmark, documentação estrutural e ADR. |
| Modificados | Importador IFC e montagem de cena, tipos de fonte e de viewport, inventário IFC, workspace, painéis, câmera, Home, CSS, versões do pacote, gerador de amostras, script de regressão, READMEs, arquitetura, contrato, roadmap e handoff. |
| Dependências | Reutilizados Next.js, TypeScript, Three.js/R3F, Zustand, Base UI, web-ifc, Playwright e Axe do pacote existente. O lockfile acompanha a versão do pacote. |

## Verificação e desempenho

| Verificação | Resultado |
|---|---|
| ESLint e TypeScript | Aprovados. |
| `npm test` | 76/76, incluindo os 60 testes da base. Verifica medidas, transformações, identidade, topologia, serialização, condições e conversão IFC. |
| `npm run build` | Produção Next.js e páginas estáticas geradas. |
| `GEOGEN_STATIC_EXPORT=1` + suíte V0.2 | Exportação em `aks/out`. Teste conduzido pelo servidor estático local, incluindo worker, amostras IFC, rotas, JSON e Axe. [Evidência](evidence/static-browser.json). |
| `npm run test:aks` | Regressão da V0.1 aprovada, zero violações Axe e zero overflow mobile na Home. |
| `npm run test:structural:browser` | Criação manual, edição, seleção no canvas, persistência, importação pelo worker, mapeamento, vistas, temas e três idiomas. Axe sem violações nos estados verificados. [Evidência](evidence/browser.json). |
| `npm run test:ifc-reference` | Bloqueado antes das comparações. O oráculo independente `test-results/v012/corpus/oracle/2x3-architecture.json` e o corpus local associado estão ausentes do checkout. |
| Tablet físico | Pendente. A execução registrada usa emulação de viewport e touch. |

Os benchmarks comparam o pipeline IFC herdado sobre as mesmas paredes sintéticas e medem o novo core com 100, 1.000 e 10.000 nós e membros. [Medições e método](../STRUCTURAL_BENCHMARKS.md)

## Limitações e próximas etapas

O modelo autoral usa formulários compactos e mantém operações avançadas de edição, snapping estrutural, transformação e histórico para a V0.3.0. A atualização reaproveita o quadro de membros sem alteração nas extremidades, com reconstrução dos índices e da representação analítica agregada. Projetos grandes com produção real precisam de ensaios adicionais no navegador e um tablet físico.

Na V0.3.0, evoluir o sistema de comandos para transações e Undo/Redo e conectar os planos de construção ao input numérico. As próximas decisões técnicas incluem vincular revisões IFC diferentes à mesma identidade de autoria, testar convenções de exportadores para eixos de seção e condições locais e medir quando a atualização de buffers deve se tornar parcial. [Preparação para a V0.3.0](../STRUCTURAL_CORE.md#future-structural-modeler--v030)

## Critérios de entrega

| Critérios da especificação | Evidência |
|---|---|
| 1–8 · projeto independente, autoria mínima, identidade, SI, topologia e eixos | Contrato, projeto manual, testes de comandos e verificações analíticas de comprimento e quadros. |
| 9–12 · interpretação IFC, retenção, proveniência e domínios separados | Testes de amostras IFC, casos parciais, três schemas e mapeamento declarado. |
| 13–17 · duas vistas, câmera, Inspector e Explorer | Sequências de navegador e capturas, incluindo mapeamento e seleção no canvas. |
| 18–21 · contratos, diagnósticos e serialização | Contrato TypeScript, validação de referências em JSON, testes unitários e ciclo de arquivo pelo browser. |
| 22–27 · localização, marca, verificação, build e preparação | PT-BR, EN e FR, identidade aprovada, benchmarks, builds padrão e estático, roadmap e arquitetura. A interface exibe geometria, dados de origem e diagnósticos de integridade. |
