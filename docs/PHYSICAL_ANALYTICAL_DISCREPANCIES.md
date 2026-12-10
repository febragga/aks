# Discrepâncias físicas e analíticas

O Inspector lista divergência demonstrada, ausência, dado não avaliado e observação de offset. Cada item carrega ID determinístico, evidência, proveniência IFC onde disponível, método, tolerância e unidade da medição. As ações selecionam, isolam ou enquadram as entidades encontradas.

Material compara propriedades em SI quando fornecidas, classes e categorias conhecidas, além de identidade explícita da definição. Seções paramétricas comparáveis usam família e parâmetros nas unidades do projeto. Contornos idênticos fornecem equivalência direta. Formas de famílias distintas e topologias sem correspondência suficiente permanecem não avaliadas.

O eixo físico considerado é uma curva reta explicitamente declarada em `Axis` ou `Reference`, transformada pela colocação IFC. A comparação usa ângulo sem orientação de ponta e distância transversal dos extremos do eixo físico à reta analítica. Usa-se tolerância angular de 0,001 rad e a tolerância de comprimento do projeto. A malha IFC sem eixo comparável fica como não avaliada. Offset colinear é observação e o offset incompatível com o vão livre requer inspeção. Os diagnósticos são evidência geométrica e de metadados.

Produtos explicitamente associados retêm a posição e os recursos alcançáveis de representações simples, dentro dos limites de extração IFC. A comparação de orientação cobre a direção longitudinal do eixo declarado. Perfis rotacionados ou compostos sem frame físico comparável requerem interpretação adicional.
