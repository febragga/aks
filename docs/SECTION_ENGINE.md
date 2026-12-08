# AKS V0.3.1 — Section Engine

## Contratos e fluxo

`StructuralSection` é uma definição identificada e compartilhada no modelo. `definition` guarda família e parâmetros SI de perfis gerados. `geometry` guarda contornos poligonais explícitos quando a origem fornece esses dados. `properties` conserva propriedades declaradas. `revision` aumenta a cada edição. As entradas de catálogo guardam no projeto uma cópia dos parâmetros e da referência de origem. Um perfil existente do IFC guarda classe, Express ID, dimensões declaradas, atributos e, quando resolvido, a transformação do perfil no plano.

`sections/geometry.ts` produz contornos 2D. `sections/engine.ts` os avalia em precisão dupla e disponibiliza área, centroide, inércias e proveniência. O editor e a representação prismática consomem a mesma avaliação. A triangulação e a criação de buffers são responsabilidade do adaptador Three.js.

| API | Retorno |
|---|---|
| `generateProfile(definition)` | Contornos ou diagnóstico, com metadados para as famílias analíticas |
| `validateContours(geometry)` | Uma região com contorno exterior anti-horário e vazios horários |
| `evaluateSection(section)` | Estado, contornos, centroide, inserção, eixos principais, propriedades calculadas e declaradas |
| `rotateSectionInertia(iy, iz, iyz, angle)` | Componentes centroidais de um perfil rotacionado em seu plano |
| `structuralQuery(model).getSectionMembers(id)` | Ocorrências que referenciam a definição |
| `sectionPrism(section, reflected)` | Prisma unitário com tampas, vazios e indicação de falha por retorno ausente |

Uma avaliação pode ser incompleta, inválida, sem suporte, parcial ou válida. “Parcial” indica uma geometria avaliada com J calculado indisponível. “Válida” indica uma geometria avaliada com método de J disponível. Propriedades de cisalhamento, empenamento e plastificação têm disponibilidade individual. O estado geométrico é independente da aptidão para cálculo.

## Perfis paramétricos

| Família | Parâmetros |
|---|---|
| Retangular, quadrada | Largura, altura ou lado |
| Circular, elíptica | Diâmetro, ou diâmetros horizontal e vertical |
| Triangular isósceles | Base e altura, com ápice em +z |
| I/H, U/C sem enrijecedores | Altura, largura, espessuras de alma e mesa, raio interno opcional |
| L | Duas abas, espessura e raio interno opcional |
| T, Z | Altura, largura e espessuras de alma e mesa |
| RHS, SHS | Dimensões externas, parede, raios externo e interno opcionais |
| CHS | Diâmetro externo e espessura |

A origem geométrica paramétrica fica no centro dos limites do contorno. O perfil L abre para +y e +z, o U para +y e o T tem mesa superior. O contorno Z tem mesas opostas. Dimensões essenciais precisam ser positivas e finitas, raios são não negativos e espessuras devem caber nos limites correspondentes. Raios de tubos definem a geometria de cada canto e a espessura nominal nas faces planas. O validador verifica interseções, segmentos degenerados, reversões, área, contenção e contato de vazios. A API aceita uma região conectada por definição, com vários vazios. Os laços são implicitamente fechados, e um vértice final coincidente com o primeiro é normalizado.

## Convenções e cálculo

O eixo local x aponta do nó inicial ao final. No plano transversal, y é horizontal e z vertical, com orientação dextrógira. A origem do contorno, o centroide e a inserção são grandezas próprias. Em perfis manuais a inserção é o centroide. Na integração IFC usa-se a origem do perfil e aplica-se o `Position` 2D quando disponível. A rotação da ocorrência é positiva de +y para +z e compõe com a orientação do membro e com a posição do perfil. O espelhamento conserva a quiralidade ao refletir a seção em y e inverter sua rotação, com reconstrução dextrógira do referencial do membro. A transformação gráfica deixa intactos os nós e as excentricidades analíticas.

### Integração e eixos principais

Para cada aresta `(y,z) → (u,v)` usa-se `c = y·v − u·z`. A área é `Σc/2`. Os primeiros momentos nas coordenadas y e z são `Σ c(y+u)/6` e `Σ c(z+v)/6`. Na segunda passagem, o cálculo é transladado para o centroide. As contribuições são `c(z²+zv+v²)/12` para Iy, `c(y²+yu+u²)/12` para Iz e `c(2yz+yv+uz+2uv)/24` para Iyz. Contornos de vazios entram com sinal oposto. As somas são compensadas. As inércias na origem são recuperadas pelo teorema dos eixos paralelos.

A matriz sobre direções do plano tem diagonal `Iy, Iz` e termos fora da diagonal `−Iyz`, com `Iyz = ∫ yz dA`. Os momentos principais são os autovalores calculados a partir de `(Iy+Iz)/2 ± hypot((Iy−Iz)/2,Iyz)`. O ângulo da direção de Imax é `atan2(−2Iyz,Iy−Iz)/2`, com a segunda direção a 90°. Para separação relativa de até `10⁻¹⁰` a direção principal é indeterminada.

Os módulos geométricos locais usam Iy dividido pelas distâncias extremas em z e Iz pelas distâncias extremas em y. Cada sentido tem seu próprio valor. Os raios de giração são `√(I/A)`. O momento polar centroidal é `Iy + Iz`. Em seções assimétricas com Iyz diferente de zero, a avaliação de flexão oblíqua precisa considerar o tensor completo.

### Precisão e torção

Retângulos e quadrados usam fórmulas fechadas para área e inércias. Círculos, anéis concêntricos e elipses alinhadas usam fórmulas analíticas. O contorno visual destas curvas usa 128 cordas por volta, incluindo extremos cardinais. Raios de concordância usam 32 cordas por quadrante e integração poligonal, identificada na propriedade por método próprio. A aceitação de escala exige dados finitos e dimensões absolutas de referência entre `10⁻¹⁵` e `10¹⁵` m, sujeitas às verificações de área e inércia. A tolerância paramétrica de comprimento é `10⁻¹⁰` da maior dimensão externa. O limite de 8192 vértices totais protege a validação quadrática de contornos importados.

Para círculos e anéis circulares concêntricos, J coincide com Ip. Para elipses de semieixos a e b, `J = πa³b³/(a²+b²)`. Para retângulos com `B ≥ t > 0`, o método usa os 64 primeiros termos ímpares de `J = Bt³/3 · [1 − (192/π⁵)(t/B)Σ tanh(nπB/2t)/n⁵]`. A cauda da série é limitada pela integral de `n⁻⁵`. São hipóteses de seção prismática homogênea isotrópica com torção uniforme de Saint-Venant. J permanece indisponível para as demais famílias. Áreas efetivas, centro de cisalhamento, empenamento e módulos plásticos calculados permanecem indisponíveis. [Soluções de Saint-Venant para torção](https://mathworld.wolfram.com/TorsionalRigidity.html)

### Proveniência

Os valores têm unidade SI, valor ou `null`, e método individual. Métodos de cálculo presentes incluem fórmula analítica, série de Saint-Venant, integração poligonal e integração de raios por cordas. A tabela também aceita valores declarados no IFC, no catálogo ou pelo usuário. No editor, mm, cm e m alteram apenas a apresentação e aplicam a potência apropriada. O ângulo da tela é mostrado em graus, com rad no contrato.

## Biblioteca e atribuição

Abra **Biblioteca de seções** pelo Explorer ou pelo Inspector de uma barra. A biblioteca pesquisa por nome, origem ou classe, filtra por família e mostra o número de barras associadas. O editor pré-visualiza parâmetros sem alterar a definição e confirma uma atualização compartilhada, ou cria uma variante. A biblioteca pessoal guarda até 100 definições paramétricas no navegador e as incorpora como novas definições locais a cada projeto. Observe as convenções de unidades nos campos.

`create-section`, `update-section`, `duplicate-section`, `delete-section`, `assign-section` e `rotate-section` integram a infraestrutura de `StructuralChangeSet`. Criar e atribuir ocorre em uma transação. Uma exclusão exige uma definição sem usuários ou a substituição explícita das atribuições. Referências que precisam ser preservadas para restauração do IFC impedem a exclusão. As ocorrências mantêm ID, material e orientação durante as operações que as reaproveitam. No Explorer, Ctrl, Shift ou Cmd acrescentam uma barra à seleção. A seção ativa é uma preferência de sessão e aplica-se a barra, polilinha e gerador.

### Catálogo inicial

Inclui IPE 100, IPE 200 e IPE 300, com dimensões nominais e raio de raiz em mm adaptados do conjunto IPE de StructuralCodes da fib, cuja fonte indica Euronorm 19-57. O registro guarda origem, edição declarada, região EU e licença Apache-2.0. O AKS calcula as propriedades da geometria idealizada. Os três registros de origem fornecem dimensões. Catálogos da Gerdau e AISC foram consultados como referência para expansão, com redistribuição ainda a verificar para incorporação. [Dimensões IPE na fib](https://github.com/fib-international/structuralcodes/blob/main/structuralcodes/geometry/profiles/_ipe.py) · [Licença incorporada](../aks/public/licenses/structuralcodes-LICENSE.txt) · [Catálogo Gerdau](https://gsn.gerdau.com/sites/gsn_gerdau/files/downloadable_files/Folder%20Perfis%20Estruturais%20Gerdau%20-%20Segmento%20Industrial.pdf) · [AISC Shapes Database v16.0](https://www.aisc.org/aisc/publications/steel-construction-manual/shapes-database-v160/)

## Geometria física e IFC

Cada perfil avaliado pode ser extrudado como prisma de comprimento unitário. Os vértices são escalados somente no eixo longitudinal. O adaptador usa triangulação com vazios, valida a área triangulada e gera tampas com normais externas e faces laterais. O renderer agrupa instâncias pela definição e pela reflexão, mantendo o ID da barra para seleção. Contornos, propriedades e triangulação usam caches em memória por objeto imutável de definição, com invalidação natural por nova revisão de objeto. São montados novos buffers de instâncias após alterações na camada. A montagem do viewport mantém a mesma câmera ao alternar entre as vistas.

No **Modelo físico**, projetos manuais exibem seus prismas. Barras sem volume disponível aparecem como linhas com indicação na vista. Importações com barras permitem escolher **IFC original**, **Geometria derivada** ou **Sobreposição**. Na sobreposição o picking estrutural tem prioridade para a camada derivada. O IFC armazena sua geometria original em uma cena própria.

O adaptador IFC interpreta perfis paramétricos retangulares, retangulares vazados, circulares, circulares vazados, elípticos e as variantes compatíveis de I/U/L/T. Também interpreta laços fechados poligonais via `IfcPolyline` para `IfcArbitraryClosedProfileDef` e `IfcArbitraryProfileDefWithVoids`. Extrai recursos de `Position` e de contornos em modelos com entidades analíticas. A área declarada via associação reconhecida mantém proveniência e unidade. Inércias sem mapeamento confirmado conservam os atributos de origem. A derivação IFC é prismática no eixo analítico, com a colocação 2D declarada. Posições 3D de varredura, recortes, perfis compostos, perfis derivados, classes assimétricas específicas, polilinhas indexadas, curvas arbitrárias e variantes com detalhes geométricos não reconhecidos ficam como evidência de origem. A coincidência com um perfil comercial exige confirmação própria. [buildingSMART IfcIShapeProfileDef](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcIShapeProfileDef.html) · [buildingSMART IfcExtrudedAreaSolid](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcExtrudedAreaSolid.htm) · [buildingSMART IfcMaterialProfileSetUsage](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcMaterialProfileSetUsage.htm)

## Demonstrações educacionais

Acrescente os parâmetros à rota local `/viewer/`. Em cada modelo, selecione **Modelo físico** para ver os perfis.

| Consulta | Caso |
|---|---|
| `?example=beam&sections=1` | Uma barra retangular para testar rotação e propriedades |
| `?example=portal&sections=1` | Pórtico com perfil I compartilhado nos pilares e outro I na viga |
| `?example=spatial&sections=1` | Pórtico espacial com I, RHS e CHS para testar edição compartilhada |
| `?example=truss&sections=1` | Treliça com três famílias vazadas e diagnósticos de J |
| `?example=disconnected&sections=1` | L e U atribuídos, com T disponível na biblioteca para comparar |
| `?sample=analytical` | IFC educacional com perfis declarados e cena original |

## Custom Sections — V0.3.2

O importador confirma a unidade do DXF, converte as coordenadas para SI e entrega ao kernel uma região material com seus vazios. A seleção explícita permite importar regiões disjuntas e ilhas como definições individuais. `validateContours` e `evaluateSection` aceitam polígonos não convexos, múltiplos vazios e dados assimétricos. A definição registra geometria, proveniência CAD e, quando há curvas, a aproximação por cordas. [Custom Section Engine](CUSTOM_SECTION_ENGINE.md)

## Future Material Engine — V0.3.3

O material mantém seu próprio ID e contrato. As propriedades da seção são geométricas. Uma combinação futura pode calcular EA, EIy, EIz, GJ e massa linear quando os valores constitutivos e geométricos correspondentes estiverem disponíveis. Um solver que use eixos principais deverá transformar também referenciais, cargas, excentricidades e liberações. A integração futura deve conservar Iyz e qualquer informação de origem associada.
