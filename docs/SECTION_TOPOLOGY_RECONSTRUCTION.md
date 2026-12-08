# Reconstrução da topologia de seções DXF

## Normalização espacial

O pipeline conserva `LINE` em WCS e converte os pontos de curvas e polilinhas 2D do OCS para WCS. A origem computacional é um ponto de referência determinístico dos elementos escolhidos, expresso em SI. A orientação comum usa as normais OCS quando disponíveis. Para linhas em WCS, deriva a normal da maior separação e do desvio transversal das extremidades. O sinal canônico da normal mantém a orientação do desenho independente da ordem das entidades. Os eixos de projeção tornam-se y e z da seção e seus vetores WCS ficam persistidos.

A maior distância ortogonal é verificada antes de autorizar o tratamento planar. Para arcos, o teste usa também o desvio máximo da circunferência subjacente como limite conservador. A tolerância é `max(S·10⁻⁸, 10⁻⁹ m, 8ε·M)`, em que S é a escala do perfil e M a maior magnitude WCS. As coordenadas são transladadas antes da projeção.

A flecha de um arco de raio r com passo angular α é `2r·sin²(α/4)`. O número de cordas é escolhido a partir da flecha menor entre a tolerância solicitada, ou `max(S·10⁻⁴, 0,05 mm)` por padrão, e `r·10⁻⁴`. Círculos completos usam um múltiplo de quatro para incluir extremos cardinais. O bulge define `θ=4·atan(bulge)`. São persistidos centro, raio, direção inicial, normal, varredura e flecha.

## Grafo e componentes

As coordenadas iguais são coalescidas antes da busca de vizinhos. Um índice de células regulares consulta apenas as nove células vizinhas. Union-find propaga coincidências dentro de `max(S·10⁻¹⁰, 10⁻¹² m, 8ε·M)`. A diagonal de cada cluster precisa caber na tolerância, para bloquear merges transitivos de vértices cujas extremidades já se afastaram demais. O representante canônico é o primeiro ponto lexicográfico. Duplicatas por par não orientado são consolidadas e arestas menores que a tolerância são contabilizadas.

Cada aresta pertence a dois vértices. A reconstrução inspeciona grau, interseções e contatos. A varredura ordena limites de arestas no eixo com menor densidade relativa de intervalos e testa o outro eixo antes das orientações geométricas. Um limite de comparações protege casos densos. Componentes fechados exigem grau dois em todos os vértices. A travessia alterna a aresta anterior e a próxima até retornar ao vértice inicial.

## Regiões e vazios

Os ciclos simples são ordenados por área absoluta e o menor contorno que contém cada ciclo é seu pai. O teste combina caixa envolvente e cruzamentos de raio. Profundidades pares definem componentes materiais e profundidades ímpares definem vazios. A orientação externa torna-se anti-horária e a dos vazios horária. Quando houver mais de uma região material, o usuário seleciona uma por definição. Uma ilha dentro de um vazio pode ser selecionada como seção independente. A avaliação final da Section Engine valida a região e os vazios selecionados.

O teste de orientação, a área usada para ordenar os ciclos e a contenção são operações topológicas. As propriedades persistidas ou exibidas são as retornadas pela Section Engine. [Validação](CUSTOM_SECTION_VALIDATION.md) · [Reparo explícito](CUSTOM_SECTION_REPAIR.md)
