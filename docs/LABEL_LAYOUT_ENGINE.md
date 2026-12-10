# Rótulos em espaço de tela

Cada painel projeta as âncoras da geometria com sua câmera. O layout descarta pontos fora do volume visível e aplica o corte e a visibilidade da camada correspondentes. Auto prioriza hover, seleção, diagnóstico e intensidade gráfica, com profundidade como desempate. Uma grade de ocupação rejeita interseções de retângulos em pixels CSS. O limite Auto é 40 por padrão e varia de 10 a 200.

Todos permite sobreposição intencional. Nenhum desliga a apresentação textual, mantendo linhas e símbolos. O host usa elementos HTML reaproveitados e mede texto em contexto 2D fora do documento. Rótulos ficam no retângulo do painel e fora da captura de eventos de ponteiro. A contagem de rótulos é separada dos recursos GPU.
