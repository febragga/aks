# Handoff V0.4.2 para V0.4.3

A branch parte de `6e4ddd7`. A fonte de verdade continua `StructuralProject`. O núcleo usa SI, global Z-up e eixos locais de superfície. Comece pelo [relatório técnico](V042_TECHNICAL_REPORT.md), pelo [contrato geométrico](SURFACE_GEOMETRY_SPEC.md) e pela [conectividade](SURFACE_CONNECTIVITY_SPEC.md).

## Load Transfer Architecture

A V0.4.3 pode acrescentar ações superficiais ao contrato de ações já existente. Modele domínio completo, região, linha ou ponto em coordenadas locais, intensidade em SI, direção e convenção de projeção. Integre o carregamento sobre domínio líquido e registre o caso, a revisão e as hipóteses de distribuição. Para o peso próprio, a densidade vem da Material Engine e a espessura da seção.

Áreas de influência devem usar apoios confirmados e uma hipótese declarada de caminho de carga. A partição precisa respeitar contornos, recortes e aberturas. Calcule o resultante e o momento global na origem comum antes e depois da conversão. Registre um ID da ação de origem nas ações equivalentes. Um caso escolhe o destino dos efeitos, ou avalia a ação superficial ou usa as cargas equivalentes geradas. A superfície e sua projeção ficam rastreáveis, com exclusão mútua na montagem. Em seções mistas, a área/volume dos constituintes também precisa ser contabilizada uma vez. A topologia não determina a proporção de esforço de uma ligação.

## Future Coupled Frame–Surface FEM Architecture

A malha será um artefato versionado derivado de geometria, vínculos, tolerância e critérios de discretização, com `parentSurfaceId`, `parentMemberId`, revisão e mapa de graus de liberdade. Contornos externos, aberturas, linhas de apoio e interfaces confirmadas são restrições geométricas para o gerador. Vértices gráficos não entram nesse contrato.

Transforme coordenadas e graus de liberdade para o referencial global do sistema. Para uma ligação excêntrica, aplique a compatibilidade cinemática u_B = u_A + θ_A × r quando a hipótese do vínculo justificar. A transformação adjunta conserva trabalho virtual e leva forças e momentos à mesma origem. Se o eixo da barra, o plano de referência e o plano físico médio forem distintos, registre o caminho de transformação uma vez. A formulação futura precisa declarar rotação de perfuração, DOFs de placa/membrana, cisalhamento transversal e interface de liberações. A saída deve rastrear cada efeito ao elemento e à ação de origem.

Triagem, transferência e malha devem manter caches e fingerprints próprios. Verificações futuras incluem equilíbrio, testes de corpo rígido, sensibilidade a malha, compatibilidade em apoios pontuais e conexão de bordas não coplanares. `numericalStabilityVerified` e `solverReady` permanecem falsos nesta entrega.
