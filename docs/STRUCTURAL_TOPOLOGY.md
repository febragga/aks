# Topologia estrutural

`structuralQuery(model, toleranceM)` indexa nós, membros, seções, materiais, entidades, associações de fonte e incidência. `getMemberNodes`, `getIncidentMembers`, `getIsolatedNodes`, `getConnectedComponents`, `getMemberLength`, `getMemberFrame`, `getMemberSection`, `getMemberMaterial`, `getSourceReferences`, `getPhysicalAssociations` e `getAnalyticalAssociations` operam sobre um snapshot tipado e somente leitura.

O grafo usa IDs de extremos. Um vértice topológico IFC partilhado no mesmo quadro pode fornecer identidade comum. Uma relação explícita pode associar um nó ao extremo quando o alvo e a posição concordam de forma inequívoca. Coincidência diagnóstica entre nós com IDs independentes, cruzamento de barras e proximidade de peças físicas preservam as entidades originais. Conexões propostas e conexões declaradas têm estados próprios e permanecem distintas do grafo de incidência.

A adjacência e componentes conexos usam travessia iterativa. A busca de possíveis coincidências consulta células vizinhas da tolerância e guarda um representante de cada célula. É uma triagem e fornece testemunhas, com cobertura parcial em aglomerações densas. Duas barras com o mesmo par de IDs sinalizam duplicata possível, inclusive com orientação invertida.

A revisão de um nó preserva os objetos de membros existentes. Comprimento e eixos em cache são reutilizados quando posições e tolerância permanecem iguais. Os índices são refeitos por snapshot. Verificação de mecanismos e estabilidade exige geometria, propriedades, vínculos mecânicos e definição do elemento e fica no roadmap.
