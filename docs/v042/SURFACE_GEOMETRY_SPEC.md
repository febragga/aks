# Geometria e convenções de superfície

Cada contorno é uma lista cíclica de pontos locais `[u, v]` em metros, com fechamento implícito. O exterior é anti-horário visto de +Z local e os vazios são horários. Um triedro ortonormal dextrógiro, ancorado na origem do plano de referência, transforma contornos, âncoras e segmentos para o espaço global. A projeção de pontos 3D rejeita desvios de coplanaridade maiores que a tolerância do projeto. O domínio rejeita segmentos degenerados, duplicatas, retrocessos, cruzamentos, contornos de área residual, aberturas em contato com borda e aberturas sobrepostas.

As propriedades derivadas incluem áreas bruta e líquida, perímetros externo e internos, centroide líquido, limites locais e globais, normal, azimute do X local e inclinação de 0° a 90°. A integração poligonal usa origem rebasing por loop e compensa a área assinada dos vazios. A condição de pertença considera os furos. A validação de linhas testa os intervalos entre interseções com o contorno côncavo. O cache geométrico é por identidade imutável e tolerância.

Convenção física

- O contorno analítico vive em P_ref.
- O plano físico médio vale P_ref + δn. Para referência superior, δ = −h/2. Para a inferior, δ = +h/2. No plano médio, δ = 0. Em modo personalizado, δ é o offset assinado declarado.
- As faces são P_mid ± (h/2)n. Inverter a normal troca superior/inferior ou inverte δ. Reorientar os eixos preserva os pontos globais e reprojeta as âncoras, inclusive as de outras superfícies que apontam para o host.
- Os offsets físicos e a excentricidade cinemática têm funções distintas. A excentricidade global de um vínculo leva a âncora analítica ao alvo. Não se soma automaticamente δ à excentricidade nem se altera o eixo de uma barra.

Convenções preliminares para resultados futuros

- Local X e Y orientam Nx, Ny, Nxy e as direções de armadura ou ortotropia. Tração é positiva. Para Nxy positivo, na face positiva X o cisalhamento atua em +Y.
- Mx, My e Mxy são momentos de seção por unidade de comprimento, com sinal preliminar dado por integral da tensão ponderada pela coordenada local z acima do plano de referência. O futuro solver deve declarar se adota momento tensorial ou componente vetorial e mapear os sinais explicitamente. Qx e Qy positivos atuam em +Z local nas faces +X e +Y. Translações positivas seguem o triedro e rotações seguem a mão direita.

A visualização gera triangulações pela implementação de Earcut do Three.js instalado. Contorno, preenchimento gráfico e futuro artefato FEM possuem ciclos de vida distintos. Avaliações são de ponto flutuante com tolerância, com custo quadrático no tamanho de um contorno individual.
