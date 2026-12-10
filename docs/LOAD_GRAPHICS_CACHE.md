# Cache gráfico de cargas

O cache retém objetos de linha e seus buffers por seleção de caso/combinação, escala gráfica, origem, tamanho do modelo e tema. O objeto canônico imutável `StructuralModel` serve como revisão conservadora. Qualquer edição em nós, barras, materiais, seções, cargas, combinações, gravidade, densidade ou offsets troca o escopo do cache. A visualização continua consumindo ações da Loads & Supports Engine.

`load-display.ts` mantém a escolha do caso em estado visual compartilhado pelo viewport e pelos controles de carga. Explorer, Inspector e domínio estrutural ficam fora da assinatura dessa mudança. A construção usa buffers tipados e o cache aquecido reaproveita as instâncias já avaliadas.

A política LRU usa até 8 entradas e 64 MiB de bytes estimados. Entradas usadas na composição atual ficam protegidas até a próxima composição. Uma entrada individual acima do orçamento pode ser desenhada enquanto ativa. Preview tem vida transitória e fica fora da LRU. A construção é síncrona e a troca aquecida usa os mesmos objetos, portanto inexiste resultado assíncrono concorrendo pela seleção ativa.
