# AKS V0.3.2 — Custom Section Engine

A Biblioteca de seções importa um desenho DXF como uma definição `StructuralSection` do tipo `custom`. O assistente mantém um rascunho que pode ser descartado até o usuário salvar. A confirmação cria a definição e, quando solicitada, atribui a mesma definição às barras selecionadas em uma única transação. Seções importadas também podem ser escolhidas como a seção ativa para autoria e geradores de barras.

Uma definição persiste contorno exterior, vazios, unidades originais, fator SI, transformação da origem CAD, curvas suportadas de origem, rastreabilidade das entidades e registros de reparo. O SHA-256 aparece quando o navegador disponibiliza SubtleCrypto. O cálculo de propriedades usa `evaluateSection`, e a extrusão usa os adaptadores prismáticos existentes. O centroide é a inserção padrão. A opção pela origem CAD está disponível quando a distância é de até mil vezes a dimensão de referência da seção, para limitar a perda de precisão no renderer.

O editor permite inspecionar as entidades, selecionar camadas e regiões, alternar entre linhas originais, contornos reconstruídos e seção validada. A vista de inspeção oferece zoom, deslocamento, enquadramento, grade, vértices e indicação de gaps e interseções. Uma seção existente de categoria personalizada pode receber outra geometria DXF. O comando verifica a revisão da definição e mantém o ID compartilhado. Undo restaura geometria, proveniência e inserção anteriores.

A Biblioteca pessoal aceita definições paramétricas e personalizadas com geometria válida, até 100 entradas e 2 MiB. Cada incorporação ao projeto gera uma nova identidade. **Exportar seção** produz um `*.aks.json` autocontido com a definição e o projeto vazio de barras. O arquivo abre pela mesma entrada de projetos nativos. [Formato nativo](STRUCTURAL_PROJECT_FORMAT.md)

Área, centroide, momentos, produto de inércia, eixos principais, módulos resistentes elásticos, raios de giração e momento polar são calculados para geometrias compatíveis. Quando o cálculo usa cordas para aproximar curvas, o método aparece como `arc-chords` e a flecha máxima é persistida. J, empenamento, áreas efetivas, centro de cisalhamento e módulos plásticos ficam indisponíveis para DXF. [Convenções e fórmulas](SECTION_ENGINE.md)

## Exemplos educacionais

| Arquivo | Caso |
|---|---|
| [rectangle.dxf](../aks/examples/custom-sections/rectangle.dxf) | Quatro `LINE` independentes |
| [hollow-section.dxf](../aks/examples/custom-sections/hollow-section.dxf) | RHS de 100 × 200 mm com vazio em camada própria |
| [custom-profile.dxf](../aks/examples/custom-sections/custom-profile.dxf) | Perfil aberto assimétrico, definido por polilinha |
| [asymmetric.dxf](../aks/examples/custom-sections/asymmetric.dxf) | Cantoneira com produto de inércia diferente de zero |
| [self-intersection.dxf](../aks/examples/custom-sections/self-intersection.dxf) | Laço com cruzamento, bloqueado na reconstrução |
| [repair-gap.dxf](../aks/examples/custom-sections/repair-gap.dxf) | Descontinuidade de 0,3 mm com proposta de reparo |
| [circular-tube.dxf](../aks/examples/custom-sections/circular-tube.dxf) | Contornos circulares e limite de flecha |
| [spatial-structure.aks.json](../aks/examples/custom-sections/spatial-structure.aks.json) | Estrutura espacial pronta para abrir com três seções obtidas por DXF |

Os exemplos sintéticos reproduzem casos geométricos. Podem ser recriados em `aks/` com `node --experimental-strip-types scripts/generate-dxf-examples.mjs`.

## Preparação para a V0.3.3

O perfil importado entra pelo ID de seção e o material continua associado à ocorrência pelo ID independente. E, G, Poisson, densidade, resistências, dilatação e ramo constitutivo pertencem ao futuro contrato de materiais. EA, EI e GJ dependem de propriedades constitutivas válidas e da correspondência dos eixos locais, incluindo Iyz. O momento polar é uma grandeza disponível mesmo quando J permanece indisponível. [Material Engine no roadmap](../ROADMAP.md#v033--material-engine)
