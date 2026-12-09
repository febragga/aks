# AKS V0.3.4 — Loads & Supports

A Phase B parte de `f88320c` em `feat/loads-supports`. O commit local `2184181` isola as correções da V0.3.3. FIX-M05 segue para a V0.3.5 e ambos os marcos implementados aguardam revisão independente. [Regressão V0.3.3](../v033/V033_FIX_REGRESSION_REPORT.md)

O modelo nativo armazena as ações em SI e reaproveita o Command Bus, o histórico e o formato de projeto. As consultas avaliam as ações e o renderer consome seus resultados numa camada independente. O contrato mantém `schemaVersion: 1` e mantém `solverReady: false`. [Motor de cargas](../LOAD_ENGINE.md) · [Formato](../STRUCTURAL_PROJECT_FORMAT.md)

## Implementação

| Área | Arquivos |
| --- | --- |
| Cargas, estática e peso próprio | `structural/loads/query.ts`, `resultants.ts`, `span.ts`, `units.ts` |
| Apoios e liberações | `structural/supports/conditions.ts` |
| Autoria e persistência | `structural/model.ts`, `loads/commands.ts`, `commands.ts`, `transactions.ts`, `serialization.ts` |
| Operações geométricas | `loads/poses.ts`, `loads/split.ts`, `commands.ts` |
| Interpretação IFC | `ifc-adapter.ts`, `ifc-geometry.ts`, `loads/ifc-load.ts`, leitor de recursos e atributos IFC |
| Visualizador | `load-workspace.tsx`, `load-copy.ts`, `load-layer.ts`, `viewport.tsx`, explorador e Command Bar |

Move desloca pontos; Rotate acompanha ações locais e bases personalizadas e conserva componentes globais. Mirror transforma vetores polares e axiais de modo distinto. Copy e Array copiam apoios e liberações aplicáveis, com ações explícitas mantidas nos originais. O peso próprio de modelo conserva a política do escopo declarado. Split distribui o intervalo, interpola intensidades e mantém uma ação pontual no corte em uma única barra. Operações que comprometeriam referências ou condições incertas são bloqueadas. [Referenciais](../LOAD_COORDINATE_SYSTEMS.md)

## Exemplos

Os 12 modelos ficam no menu **Exemplos** de **Cargas e apoios**, com a rota `/viewer/?load-example=<id>`. Em `aks/`, `npm run examples:loads` exporta os arquivos para `test-results/v034/examples`. Os arquivos usam o mesmo serializador do botão de salvar projeto.

## Limitações verificáveis

O escopo IFC depende de geometria de referência, unidades e vínculos do modelo. Uma projeção IFC sem direção inequívoca, uma tupla de carga incompleta e uma conexão de excentricidade não resolvida permanecem inspecionáveis com diagnóstico. IFC4.3 segue experimental. A fase usa seis DOFs, barras retas e ações declaradas. As resultantes são de carregamento aplicado, sem cálculo de reações, deslocamentos, esforços, estabilidade global ou dimensionamento. [IFC](../IFC_LOADS_AND_SUPPORTS.md)

## Verificação

| Comandos | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm test` | 167 testes aprovados, lint e tipos concluídos. |
| `npm run test:ifc-reference`, `npm run test:loads-ifc-reference` | 5/5 amostras externas sem divergências no oráculo geral e 5 testes sintéticos de ações e condições. |
| `npm run build` e `GEOGEN_STATIC_EXPORT=1 npm run build` | Ambas as compilações concluídas. |
| `test:aks`, `test:structural:browser`, `test:modeler:browser`, `test:sections:browser`, `test:custom-sections:browser`, `test:materials:browser`, `test:roadmap:browser` | Regressão Next.js aprovada em todas as suítes. Na exportação estática, passaram as seis suítes específicas. |
| `test:loads:browser` e `test:supports:browser` | Next.js e exportação estática. Desktop PT-BR, tablet emulado EN, mobile emulado FR. Zero violações Axe nas áreas avaliadas e zero erros de console, página ou HTTP. |
| `npm run benchmark:loads -- --browser-fixtures` e `AKS_TEST_LARGE=1 npm run test:loads:browser` | 100, 1.000 e 10.000 barras. O maior modelo levou 147,25 ms p50 para trocar o caso no ensaio de navegador. |

Evidências visuais em [prévia de trapézio](evidence/loads-desktop-trapezoid-pt.png), [combinação sobre o prisma](evidence/loads-desktop-physical-pt.png), [apoios em tablet escuro](evidence/supports-tablet-en-dark.png) e [apoios no mobile em francês](evidence/supports-mobile-fr-light.png).

- [Verificação matemática](V034_MATHEMATICAL_VERIFICATION.md)
- [Interpretação IFC](../IFC_LOADS_AND_SUPPORTS.md)
- [Benchmarks](../LOAD_BENCHMARKS.md)
- [Handoff independente](V034_GEMINI_REVIEW_HANDOFF.md)
