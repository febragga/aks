# Camadas estruturais

O estado visual por painel controla referências/CPlane, IFC original, prismas derivados, nós, barras, eixos locais, offsets, apoios, liberações, cargas, identificadores, seleção, prévias e discrepâncias. Cada camada produz objetos só quando existem dados correspondentes. Validação, resultados, FEM e MEP têm slots reservados de contrato e alocação GPU zero.

Rótulos e picking consultam visibilidade do painel. Máscaras atuam sobre camadas estruturais. O IFC continua sujeito aos filtros BIM existentes. Cada painel pode herdar o corte existente ou aplicar um plano com normal CAD arbitrária, distância SI e orientação invertida. O plano atua na visualização e no picking. A leitura de vértices de seção e o arquivo exportado mantêm o modelo canônico.
