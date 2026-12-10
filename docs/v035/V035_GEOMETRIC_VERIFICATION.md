# Verificação geométrica da V0.3.5

| Evidência | Oráculo |
| --- | --- |
| Seção assimétrica girada e refletida | Para rotação de π/2 e direção longitudinal +X, o teste transforma `(1,2,1)` por uma instância de comprimento 4 com origem `(1,2,3)`, resultando em `(5,1,5)`. Exige determinante positivo. |
| Contornos vazados | `section-engine.test.mjs` verifica área de tampa, volume com sinal e orientação externa. As regressões DXF reconstroem contornos internos a partir da fixture `hollow-section.dxf`. |
| Offset e eixo IFC | `discrepancy-engine.test.mjs` compara uma reta analítica de 3 m com eixo físico explicitamente deslocado, desvio máximo de 0,50 m, offset colinear de 0,25 m e offset transversal de 0,50 m. A remoção da evidência de eixo produz estado não avaliado. |
| Extração IFC real da fixture sintética | O teste abre `material-axis-mismatch.ifc` via WASM web-ifc e verifica a transformação dos extremos para `(0, 0,20, 3,45)` e `(6, 0,20, 3,45)` m. Confirma desvio de 0,20 m e divergência entre o aço e o concreto declarados. |
| Coordenada de tela e picking | `viewport-picking.test.mjs` verifica NDC na fronteira semiaberta, escala CSS 2:1 e deslocamento do Canvas. O caso de Crossing usa segmento que cruza a janela com os dois extremos externos e verifica um segmento que atravessa o plano da câmera em perspectiva. |
| Plano orientado | A metade `x + y ≥ 2` de uma caixa `[-2,2]³` tem limites mínimos `x = 0`, `y = 0`. O teste verifica esses valores e a transformação do plano após mudança de origem. |
| Vão e cargas em coordenadas locais/globais | Os oráculos das suítes de seções e cargas V0.3.4 continuam exercitados. Os símbolos consomem as avaliações existentes e o teste de cache preserva sua geometria entre trocas. |

A inspeção por screenshots verifica composição e ergonomia. Os oráculos numéricos acima verificam transformações e comparações.
