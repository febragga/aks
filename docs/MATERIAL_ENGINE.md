# Material Engine · AKS V0.3.3

O avaliador trabalha sobre `StructuralMaterial`. `evaluateMaterial` retorna `declared`, `analysis`, `lambdaPa`, diagnósticos e disponibilidade por uso. `structuralQuery.getMemberStiffness` acopla a definição de material e a avaliação de seção à ocorrência da barra. Os resultados são somente leitura e reconstruídos após carregamento ou revisão.

Para uma barra prismática homogênea, a engine usa $EA$, $EI_y$, $EI_z$, $EI_{yz}$ e $GJ$ com propriedades centroidais. Reusa a rotação ativa da Section Engine sobre o tensor de inércia e aplica o sinal da reflexão antes da rotação. As propriedades de origem CAD têm utilidade de inspeção. $J$ vem da Section Engine. Se estiver indisponível, inclusive em DXF, $GJ$ retorna `null`. O cisalhamento usa somente áreas efetivas positivas com procedência de catálogo, nos eixos alinhados ou trocados por 90°. Uma rotação geral exige o tensor de cisalhamento.

A massa linear é $\rho A$, o peso linear é $\gamma A$ e os totais multiplicam essas grandezas pelo comprimento de referência. A engine omite totais quando há offsets de extremidade que exigiriam uma decisão de comprimento. Cabos, molas e vínculos rígidos ficam fora desse avaliador prismático. A próxima versão pode consumir os valores e configurar a aceleração de projeto ao gerar cargas explícitas.

Abra `/viewer/?example=portal&materials=1` ou importe [o exemplo nativo](../aks/examples/materials/reference.aks.json). Atribua materiais no Explorer e inspecione as propriedades mecânicas de uma barra. [Modelos constitutivos](MATERIAL_CONSTITUTIVE_MODELS.md) · [Validação](MATERIAL_VALIDATION.md) · [Biblioteca](MATERIAL_LIBRARY.md)
