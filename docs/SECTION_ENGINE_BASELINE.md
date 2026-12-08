# AKS V0.3.1 — Baseline da V0.3.0

Baseline registrada no checkout limpo `main` em `534a319`, com `aks@0.3.0`.

| Requisitos do pedido | Estado inicial confirmado |
|---|---|
| 1–3, 28, 34, 41–44, 49, 51–52 | Implementados para o Modeler conforme aplicabilidade. SI, Z-up, seleção múltipla, comandos e transações, histórico, propriedades IFC declaradas, persistência, três idiomas, temas e visualização física IFC. A atribuição de seções pelo usuário, a apresentação de propriedades calculadas e a restauração de alterações de seção IFC ainda não existem. |
| 4–10, 13, 19, 31, 36 | Parciais. `StructuralSection` guarda dimensões, atributos, propriedades declaradas e laços poligonais opcionais. Membros referenciam IDs e possuem roll do referencial. O adaptador IFC localiza associações de materiais/perfis. Faltam avaliação por definição, validação topológica, posicionamento de seção e nova rotação de ocorrência. |
| 11–18, 20–27, 29–33, 35, 37, 43, 45, 47–50 | Não implementados para seções, ou requerem extensão de transações, consulta, serialização e viewport. Não há biblioteca, editor, avaliação matemática nem geração física analítica. O modo físico depende de malhas IFC. |
| 38–40 | Preparação parcial. Materiais já têm contrato próprio e ainda não existe solver. A geometria poligonal existente precisa de avaliação e validação reutilizáveis pelo futuro DXF. |
| 46, 53–57 | Parciais. Há diagnósticos de referência e ausência de propriedades, exemplos, testes de regressão e benchmarks da V0.3.0. Os casos específicos de seção ainda não existem. Os buffers analíticos são reconstruídos quando variam os dados ou opções da camada. |
| 58–62 | Entregáveis específicos da nova etapa. Geometria composta, DXF completo, engine de materiais, solver e verificações normativas ficam fora da etapa. |

`npm test` executado na baseline com 87/87 aprovados. `npm run test:ifc-reference` termina com `ENOENT` para `aks/test-results/v012/corpus/oracle/2x3-architecture.json`. A busca pelos arquivos e no histórico Git local não encontrou uma cópia. O relatório anterior registra builds, Playwright e Axe aprovados, e tablet físico pendente.
