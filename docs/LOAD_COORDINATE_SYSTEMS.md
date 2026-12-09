# Referenciais e vãos

A base tem colunas x, y e z, com x × y = z e comprimento unitário. Aplicam-se vG = R vL e vL = Rᵀ vG. Uma translação muda os pontos de aplicação. Rotação da barra acompanha componentes locais e bases personalizadas, enquanto componentes globais conservam a direção. Espelhamento físico usa Q para forças e −Q para momentos axiais. Para reconstruir uma base de mão direita após reflexão, a direção y troca de sinal.

`centerline` usa os nós. `clear-span` aceita offsets conhecidos, colineares e voltados para o interior, em coordenadas do projeto. Vão nulo, offsets excêntricos ou de significado indeterminado bloqueiam o vão livre. A posição relativa guarda fração e a absoluta guarda distância. A edição geométrica revalida, sem truncar posições fora do domínio.

`lengthMetric` é independente do referencial. Para uma direção global de projeção d, o motor usa J = ‖t × d̂‖. A intensidade por comprimento projetado é multiplicada por J. Projeção nula gera advertência. A fase aplica um único eixo explícito ao vetor de força. Binários distribuídos usam somente comprimento real. [Convenções da Phase A](v034/V034_COORDINATE_CONVENTIONS.md)
