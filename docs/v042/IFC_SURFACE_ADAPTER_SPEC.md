# Adaptador IFC de superfícies

O adaptador usa o índice semântico e os recursos STEP retidos pelo importador local. A prioridade é a entidade analítica explícita e sua associação física. `IfcStructuralSurfaceMember` de contorno reto suporta `IfcFace/IfcPolyLoop` e `IfcFaceSurface` sobre `IfcPlane`. A espessura declarada é convertida para SI se a unidade for conhecida. Um `IfcRelConnectsStructuralMember` pontual, sem propriedades adicionais e geometricamente compatível, é incorporado como contínuo. Suportes lineares/superficiais IFC, conexões excêntricas IFC e condições cuja semântica excede o subconjunto permanecem em registros de origem.

A proposta física deriva de uma única extrusão normal com perfil retangular ou polígono fechado linear, incluindo perfil com vazios. São elegíveis `IfcSlab`, inclusive laje de fundação, `IfcPlate` e parede com projeção prismática suportada e normal adequada. Sapatas `IfcFooting` ficam como geometria física. `IfcSlabType` entra pela atribuição de material efetiva do índice. A geometria proposta usa o plano médio e preserva o GlobalId físico na associação. Ela exige escolha do comportamento e confirmação humana. Um `IfcRelVoidsElement` só vira abertura passante quando seu prisma paralelo atravessa toda a espessura e o loop está contido. Um loop idêntico já no perfil recebe a proveniência do `IfcOpeningElement`, sem duplicação.

Sólidos inclinados obliquamente em relação ao seu perfil, BReps genéricos, tesselação sem perfil, booleanas complexas, rebaixos, paredes extrudadas verticalmente, seções multicamadas e espessura variável seguem o diagnóstico e preservam o original. Para formas multicamadas suportadas geometricamente, a espessura total é evidência geométrica e a seção estrutural fica pendente. O usuário pode confirmar, editar ou rejeitar a proposta.

Referências oficiais consultadas

- [IFC2x3 TC1 IfcStructuralSurfaceMember](https://standards.buildingsmart.org/IFC/RELEASE/IFC2x3/TC1/HTML/ifcstructuralanalysisdomain/lexical/ifcstructuralsurfacemember.htm)
- [IFC4 ADD2 IfcStructuralSurfaceMember](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcstructuralanalysisdomain/lexical/ifcstructuralsurfacemember.htm)
- [IFC4.3.2.0 IfcStructuralSurfaceMember](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcStructuralSurfaceMember.htm)
- [IFC4.3.2.0 IfcRelConnectsStructuralMember](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcRelConnectsStructuralMember.htm)
