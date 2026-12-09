# IFC · Cargas e apoios

O importador conserva entidades STEP, referências, valores e unidades originais. As conversões usam as unidades declaradas no projeto. Uma tupla de força ou momento parcialmente preenchida fica retida com diagnóstico. Uma categoria inteira omitida, por exemplo os três momentos de uma ação com força completa, permanece ausente.

| Origem | Interpretação |
| --- | --- |
| IFC2x3 | `IfcStructuralLoadGroup.LOAD_CASE`, cargas lineares simples, fatores legados explícitos e condições nodais numéricas. `-1` significa restrição rígida em IFC2x3. |
| IFC4 | Casos, peso próprio declarado por coeficientes, grupos de combinação com fatores explícitos, ação pontual, ação linear, configuração de dois pontos, momentos e intervalos térmicos. |
| IFC4.3 | Os mesmos caminhos em caráter experimental. |
| Todos | Suportes parciais, evidência de empenamento e conexões preservadas. A liberação exige uma base local verificável e alinhada. |

Um `PROJECTED_LENGTH` precisa de eixo demonstrado por força global unidirecional. Distribuições sem regra compatível, unidades indisponíveis, grupos ambíguos e ciclos conservam registros e diagnósticos. O importador bloqueia vão livre quando uma relação excêntrica carece de uma interpretação de offset verificável. Coeficientes de gravidade usam os eixos da colocação compartilhada, quando resolvida. [buildingSMART, ações em curvas](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcstructuralanalysisdomain/lexical/ifcstructuralcurveaction.htm) · [buildingSMART, casos e peso próprio](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcstructuralanalysisdomain/lexical/ifcstructuralloadcase.htm) · [buildingSMART, condições de extremidade](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcstructuralanalysisdomain/lexical/ifcrelconnectsstructuralmember.htm)

`test:loads-ifc-reference` executa fixtures sintéticas STEP e verifica o resultado após parsing pelo web-ifc. O corpus externo da V0.2 continua em `test:ifc-reference` e cobre regressão do importador geral. A homologação das novas ações com exportadores comerciais fica para revisão independente.
