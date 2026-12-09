# Handoff para revisão independente da Phase C

Trabalhe sobre `feat/material-engine` a partir de `d7b4826b8642d43c427d45fc22336dc5e868b271`. Leia explicitamente o [AGENTS.md](../../AGENTS.md), [HANDOFF.md](../../HANDOFF.md) e os contratos citados no [relatório técnico](TECHNICAL_REPORT.md). As alterações da Phase A, incluindo a Roadmap, vieram da árvore de trabalho.

1. Reconstrua os oráculos com aritmética independente. Examine as combinações superdeterminadas, `ν = −1` e `ν = 0,5`, o condicionamento próximo desses pontos e a coerência dimensional. Reavalie a fórmula de Lamé sob limites de ponto flutuante.
2. Compare o sinal de $I_{yz}$, a rotação e a reflexão com uma transformação geométrica independente. Verifique a diferença entre momentos centroidais e os relativos à origem CAD. Exija evidência de $J$ e de áreas efetivas antes de usar $GJ$ e $GA$.
3. Exercite IFC com propriedades explícitas e herdadas, conflitos e múltiplos níveis de associação. Revise a distinção entre um material homogêneo e um conjunto IFC. Valide um corpus de exportadores reais por schema antes de ampliar a classificação automática.
4. Exercite revisão concorrente, restauração de material IFC, exclusão de material em uso, undo/redo e importação de biblioteca. Compare os JSONs e confirme que as evidências preservam origem, índice STEP e unidade.
5. Reexecute os scripts descritos no relatório e valide em tablet físico. Confira contraste, zoom, navegação por teclado e foco ao fechar o diálogo, SVG linear, seleção na vista física derivada e troca de modo sem recriar o canvas.
6. Registre os achados com severidade, reprodução e critério de correção. Preserve o estado de revisão pendente até concluir a fase. Para a V0.3.4, decida a gravidade por projeto, o comprimento com offsets e o identificador de cargas geradas para impedir duplicação.

Escopo desta revisão inclui propriedades de materiais e barras. A prontidão global, a criação de cargas, as combinações normativas, FEM e a coordenação MEP são etapas posteriores.
