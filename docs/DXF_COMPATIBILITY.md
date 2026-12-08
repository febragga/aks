# Cobertura DXF na V0.3.2

| Registro | Cobertura efetiva |
|---|---|
| `HEADER` e `TABLES/LAYER` | `$ACADVER`, `$INSUNITS`, `$MEASUREMENT` e nomes de camadas. O escopo entra pelo bloco `ENTITIES`. |
| `LINE` | Pontos WCS, inclusive para um plano inclinado. Espessura de extrusão diferente de zero fica incompatível. |
| `LWPOLYLINE` | Vértices em OCS, elevação, flags de fechamento e geração de linetype, segmento final fechado, bulge positivo ou negativo. |
| `POLYLINE`, `VERTEX` e `SEQEND` | Subconjunto 2D em OCS e elevação do cabeçalho da polilinha. Largura, ajuste por spline, polilinhas 3D, polyface e malhas ficam incompatíveis. |
| `ARC` e `CIRCLE` | Curvas em OCS, elevação, ângulos e raios. Representação usada na seção por cordas com flecha controlada. |
| `ELLIPSE`, `SPLINE`, `HATCH`, `INSERT`, `SOLID`, `3DFACE` e outras entidades geométricas | Inventariadas como incompatíveis. A decisão de exclusão fica explícita. |
| `BLOCKS`, papel e anotações | Inventário de definições de bloco. Papel indicado por código `67` e entidades de anotação aparecem como excluídos. |

O parser foi testado com fixtures sintéticas `AC1009` e `AC1021`. O suporte a outros cabeçalhos depende do uso das mesmas entidades e grupos. A homologação com arquivos exportados por Rhino e AutoCAD permanece pendente. O esquema de compatibilidade preparado antes da implementação está preservado para comparação. [Matriz da auditoria](v032/V032_DXF_COMPATIBILITY_MATRIX.md)

Grupos de coordenadas OCS são convertidos para WCS pelo Arbitrary Axis Algorithm. Para `LINE`, os pontos já estão em WCS. O usuário confirma mm, cm, m, in ou ft. `$INSUNITS` sugere uma unidade reconhecida e `$MEASUREMENT` permanece informativo. [Autodesk OCS](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-D99F1509-E4E4-47A3-8691-92EA07DC88F5.htm) · [Autodesk Arbitrary Axis](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-E19E5B42-0CC7-4EBA-B29F-5E1D595149EE.htm) · [Autodesk HEADER](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm)
