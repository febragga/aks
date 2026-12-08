# Validação e diagnósticos de seções DXF

| Diagnóstico | Ação possível |
|---|---|
| Arquivo, assinatura, encoding ou par de grupos inválido | Conferir a extensão e exportar o subconjunto em DXF ASCII. |
| Unidade ausente | Selecionar e confirmar mm, cm, m, in ou ft. |
| Entidade incompatível ou coordenada inválida | Identificar o registro no inventário e revisar no CAD, filtrar a camada ou excluir a entidade. |
| Geometria não coplanar | Conferir o desvio exibido e selecionar um conjunto coplanar. |
| Contorno aberto, ramificação ou extremidade ambígua | Inspecionar os pontos destacados e revisar a ligação. Aplicar reparo apenas quando há uma proposta inequívoca. |
| Contato, sobreposição, cruzamento ou área degenerada | Conferir as arestas destacadas e corrigir ou excluir o registro correspondente. |
| Regiões desconectadas ou ilha material | Escolher uma região por definição. |
| Limites de arquivo ou topologia | Exportar menos entidades ou simplificar os contornos no CAD. |
| Cordas, duplicatas, degenerações e coincidências numéricas | Conferir as informações de aproximação e normalização antes de salvar. |

Os erros de inventário, projeção e reconstrução não produzem uma definição guardável. A Section Engine valida a região final antes de calcular. Diagnósticos do importador permanecem no rascunho. A ausência de propriedades mecânicas avançadas usa o estado explícito de disponibilidade da Section Engine.

Os testes independentes usam fórmulas de retângulos, anéis, elipses e áreas compostas. As verificações 3D usam volume orientado por faces, tampas sem material nos vazios e a transformação da seção em relação ao eixo local. A cobertura inclui unidade, deslocamento, OCS inclinado, rejeição de não coplanaridade e comparecimento de regiões. [Testes executáveis](../aks/tests/dxf-sections.test.mjs) · [Matriz de aceitação do Gemini](v032/V032_ACCEPTANCE_TESTS.md)
