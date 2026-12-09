# Interpretação de materiais IFC

| Esquema | Tratamento |
|---|---|
| IFC2x3 | `IfcMaterialProperties` e subtipos. Extração escalar dos conjuntos mecânico, geral, aço e concreto. `IfcExtendedMaterialProperties.ExtendedProperties` usa o leitor de propriedades. |
| IFC4 | `IfcMaterialProperties.Properties` e associações `IfcRelAssociatesMaterial`. Propriedades mecânicas, físicas, térmicas e de resistência passam por verificação dimensional. |
| IFC4.3 | Caminho do IFC4 com suporte experimental. |

Unidade explícita tem prioridade. O fallback é a unidade do projeto com dimensão conhecida, inclusive pressão para o módulo de elasticidade. Razões IFC são adimensionais. Valores sem unidade confirmada, com dimensão incompatível ou com fatores inválidos permanecem como evidência. Valores incompatíveis de uma mesma propriedade ficam sem promoção para cálculo. O material registra os valores originais e as referências STEP. Estilos de superfície continuam sendo aparência.

Uma associação de ocorrência substitui a do tipo. Ambas ficam acessíveis a partir das referências da barra. Atribuições múltiplas no nível efetivo exigem decisão explícita. Camadas, perfis, listas e constituintes são preservados como composições. Quando um conjunto tem um único material associado ao mesmo perfil resolvido para a barra, a barra recebe esse material homogêneo e o conjunto continua disponível na prateleira IFC. A conversão estrutural restringe o uso direto de propriedades elásticas a definições simples com categoria compatível e evidência mecânica tipada. Para modelos indefinidos, duplique e confirme o modelo. O rótulo do material nunca é fonte de constantes.

[IFC2x3 TC1](https://standards.buildingsmart.org/IFC/RELEASE/IFC2x3/TC1/HTML/alphabeticalorder_entities.htm) · [IfcMaterialProperties IFC4](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/FINAL/HTML/schema/ifcmaterialresource/lexical/ifcmaterialproperties.htm) · [IfcRelAssociatesMaterial](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcRelAssociatesMaterial.html)

O checkpoint reconhece categorias explícitas em PT, EN e FR. Para IFC2x3 genérico, constantes declaradas ficam disponíveis no Inspector e uma idealização requer confirmação na biblioteca. Quando a ocorrência ou o tipo físico vinculado tem material e o membro analítico carece de atribuição, o Inspector mostra a divergência e preserva os dois vínculos. [FIX-M02 e FIX-M08](v033/V033_POST_REVIEW_FIXES.md)
