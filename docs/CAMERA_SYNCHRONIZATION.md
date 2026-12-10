# Sincronização de câmeras

O rig possui OrbitControls e câmeras perspectiva e ortográfica por slot. A pose contém posição, alvo, vetor vertical, projeção, FOV e altura enquadrada. A projeção ortográfica usa altura e aspect próprios por painel.

Ao vincular, o painel ativo determina a pose absoluta do par. A transformação conserva `altura × min(aspect, 1)`, com compensação da distância em perspectiva usando seu FOV. Posições e projeções são aplicadas sob guarda de reentrada. Orbit e pan atualizam as câmeras imperativamente e invalidam o frame. O estado React é informado quando mudam controles discretos, como a projeção. Desvincular mantém as poses atuais. O cubo controla o painel ativo.

Picking usa o retângulo CSS real e NDC local. A divisão é semiaberta, com a borda entre regiões pertencendo ao segundo painel geométrico. O divisor HTML captura seu próprio gesto. O carregamento local do viewport mantém os mesmos controles de mouse, toque e caneta.
