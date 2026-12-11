# Conectividade mista

Uma conexão tem host implícito, destino tipado, domínio pontual ou linear, continuidade, confirmação e proveniência. Linha na barra usa intervalo paramétrico normalizado no eixo de nó a nó, inclusive ordem inversa. Interfaces de duas superfícies usam um domínio local em cada lado. A excentricidade é um vetor global de host a alvo. As duas extremidades de uma conexão linear são comparadas com o mesmo vetor. Offsets de barra continuam pertencendo ao vão livre e não são adicionados a essa convenção.

O índice AABB encontra candidatos nó–superfície, barra–superfície e superfície–superfície. A fase estreita compara domínios e planos, calcula intervalos cobertos e detecta bordas comuns e interseções lineares. Sobreposição coplanar ambígua e cruzamento pontual de barra no seu interior exigem revisão. A autoria é explícita. Relações propostas, contato simples e superfícies propostas não criam adjacência confirmada. Contextos densos e múltiplos intervalos exigem revisão manual.

Condições locais permitem apoio pontual, apoio linear, restrição de borda e borda livre. Para placa, a interface local admite tz/rx/ry e para membrana, tx/ty. A V0.4.2 trata restrições fixas e livres nesse domínio. O contrato retém intenção de liberação e elasticidade. A interface de autoria oferece continuidade rígida e contato, e as interfaces IFC complexas permanecem como evidência.

O grafo mantém nós 0D genuínos e liga IDs 2D por relações 0D–2D, 1D–2D e 2D–2D. O BFS de componentes inclui as superfícies e os seus apoios. A inspeção de caminho de carga percorre a adjacência confirmada como informação topológica. Os casos de nós e barras continuam com as checagens lineares existentes. A triagem de mecanismos em modelos com superfícies confirmadas é inconclusiva. Clusters de coincidência visual não alteram conectividade.

No futuro, relações híbridas precisam de compatibilidade de deslocamentos e rotações com o braço de alavanca de cada âncora, liberação no referencial declarado e conservação do trabalho virtual. Vínculos rígidos 0D já existentes continuam independentes.
