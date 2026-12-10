# Registro de geometria e atualização de instâncias

O registro tem vida útil por viewport de modelo. A chave do prisma combina escopo, definição, revisão geométrica por conteúdo, tesselação derivada da definição, variante de reflexão, inserção e colocação do perfil e versão do algoritmo. Nome e revisão apenas de metadados ficam fora da chave. A liberação final descarta a geometria. A substituição de um lote pode adquirir o mesmo recurso antes de liberar o lote antigo.

Lotes mapeiam IDs para slots e usam `instanceMatrix` e `instanceColor` dinâmicos. Atualizações cromáticas com a mesma topologia conservam geometria e matriz de instância. Escritas contíguas são agrupadas em faixas de upload. Alterações de transform recalculam caixa e esfera. Mudança de seção ou reflexão realoca somente os lotes envolvidos. A instrumentação cobre escritas e alocações separadamente.

Quando duas panes mostram prismas com esquemas cromáticos diferentes, a segunda variante usa buffer de cores próprio e compartilha geometria e matriz do lote. Um único objeto de cada lote é desenhado por passe. O descarte separa a alocação compartilhada do atributo cromático da variante.
