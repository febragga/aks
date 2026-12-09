# V0.3.3 · Correções após revisão independente

| Item | Correção |
|---|---|
| FIX-M01 | O tensor centroidal aplica a rotação de implantação, a reflexão e a rotação da ocorrência. As áreas efetivas verificadas seguem a mesma orientação no caso alinhado. |
| FIX-M02 | Categorias IFC reconhecem termos PT, EN e FR. Evidência explícita de categoria e de constantes mecânicas válidas permite a idealização registrada. IFC2x3 genérico preserva constantes e pede confirmação. A Material Library pode gravar uma nova definição confirmada com evidência de origem. |
| FIX-M03 | A viewport e a legenda usam a cor hexadecimal válida do material. |
| FIX-M04 | A simetria de perfis I e tubulares gerados dá $I_{yz}=0$ nos eixos alinhados. A engine usa identidades exatas nos quartos de volta. Contornos arbitrários e pequenos desvios angulares preservam o valor calculado. |
| FIX-M05 | A atualização incremental de buffers da geometria física passa para a V0.3.5. A seleção de caso da V0.3.4 tem camada gráfica independente, com regressão específica. |
| FIX-M06 | Os seis pares elásticos são avaliáveis. E/G usa a diferença dimensional estável perto da incompressibilidade. Divergência bloqueante com severidade de aviso recebe estado `inconsistent`. |
| FIX-M07 | Catálogo v2 com referências ABNT e internacionais, unidades adicionais, agrupamento de campos e referências de resistência no gráfico elástico. |
| FIX-M08 | Vínculo explícito com material apenas na ocorrência física produz diagnóstico informativo. A atribuição analítica depende de evidência própria ou decisão explícita. |
| FIX-M09 | O schema verifica as categorias e modelos constitutivos pelos enums do domínio. |

ASTM A36 usa E e G da prática AISC e resistência do estudo AISC. A massa específica desse item fica disponível para preenchimento com a fonte do projeto. Os registros CA-50 e CA-60 declaram valores de referência para armaduras, com avaliação 3D incompleta até informar um segundo parâmetro elástico. Os concretos de edição 2023 permanecem identificados pela edição selecionada pelo pedido. [AISC 360-16](https://www.aisc.org/globalassets/aisc/publications/standards/a360-16-spec-and-commentary_march-2021.pdf#page=30) · [Catálogo ABNT](https://www.abntcatalogo.com.br/)

As correções de implementação seguem para confirmação pela Phase C.
