# Revisão e reparo de descontinuidades

Termine a inspeção de unidades e camadas antes de propor reparo. Um contorno aberto mostra suas extremidades e, quando há pares inequívocos próximos, lista suas distâncias e posições. O campo de distância aceita mm e números com unidade explícita. O teto efetivo é o menor entre 2 mm e 1% da escala da geometria.

**Pré-visualizar reparo** associa somente extremidades de grau um, cada uma com uma única candidata, e leva ambas ao ponto médio. A operação descarta propostas que criam degeneração, duplicação ou um novo contato. Contatos em T e sobreposições exigem revisão das entidades, mesmo quando as distâncias são pequenas.

Revise os deslocamentos e confirme-os antes de gravar. **Desfazer reparo** recupera a reconstrução a partir do arquivo carregado. **Restaurar entidades e reparos** também limpa exclusões individuais, conservando a seleção atual de camadas. O arquivo de origem permanece imutável. Após confirmação no projeto, Undo restaura o estado anterior.

Os pares, distâncias e pontos médios são persistidos em SI. A geometria aberta não fornece uma área de referência anterior ao reparo. O registro também guarda contagens de segmentos duplicados e degenerados e o maior deslocamento de coincidência numérica. [Exemplo educacional](../aks/examples/custom-sections/repair-gap.dxf)
