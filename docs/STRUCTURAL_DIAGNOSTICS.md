# Diagnósticos estruturais

Os códigos persistíveis do importador e os diagnósticos calculados usam categoria, severidade, identidade, evidência e proveniência. A interface traduz a descrição para PT-BR, EN ou FR. O Explorer lista ocorrências e evidencia a entidade quando visualizável. O Inspector mostra os diagnósticos da seleção.

| Categoria | Exemplos | Investigação |
|---|---|---|
| Integridade | Coordenada ou referência inválida | Confira o registro e as referências serializadas. |
| Geometria | Barra curta, nó isolado, coincidência, duplicata, quadro degenerado | Inspecione extremos, IDs e eixos. Se os nós compartilham posição, decida explicitamente sobre sua conexão. |
| Importação | Unidade desconhecida, geometria indisponível, vínculo não resolvido, atribuição ambígua, condição parcial | Examine os registros STEP relacionados e a exportação de origem. |
| Preparação de cálculo | Seções, materiais ou propriedades ausentes | Complete e verifique os dados da idealização antes da análise. |

O estado de prontidão retorna `not-evaluated`. Conectividade e integridade são observações sobre o modelo. Estabilidade, restrições efetivas dos graus de liberdade, equilíbrio e verificações normativas pertencem à análise posterior.
