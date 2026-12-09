# V0.3.4 · Handoff para revisão independente

Reproduzir as fixtures, auditar a base de comprimento, a composição de referenciais, a conservação na divisão e a suficiência de evidência IFC. Comparar a camada de cargas com os prismas enquanto alterna o carregamento. [Relatório](TECHNICAL_REPORT.md) · [Gate V0.3.3](../v033/V033_FIX_REGRESSION_REPORT.md)

Prioridades da revisão incluem IFC de exportadores reais, tablet físico e completude das regras de suporte e offsets. A V0.3.5 recebe FIX-M05 para ampliar a atualização incremental da camada física.

## Reprodução

No diretório `aks/`, rodar `npm test`, `npm run test:loads-ifc-reference` e `npm run test:ifc-reference`. As fixtures STEP da V0.3.4 são sintéticas. O corpus externo verifica a regressão do importador geral com IfcOpenShell 0.8.5.

Rodar `npm run build`, `npm run test:loads:browser` e `npm run test:supports:browser`. Repetir com `GEOGEN_STATIC_EXPORT=1` no build e `AKS_TEST_STATIC=1` nas suítes de navegador. Para os modelos sintéticos maiores, `npm run benchmark:loads -- --browser-fixtures` grava os projetos e `AKS_TEST_LARGE=1` ativa a verificação adicional em `test:loads:browser`.

Revisar especificamente a política de valores omitidos no IFC, a conservação de momentos após espelhamento, a estabilidade da soma em casos quase cancelados, a rotação de perfis de contorno assimétrico para gradientes térmicos e o desempenho da alternância de caso com o modelo físico em cena.
