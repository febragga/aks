# AKS V0.3.1 — Relatório técnico da Section Engine

**Data** 08/12/2026  
**Base** `534a319`, AKS V0.3.0  
**Branch** `feat/section-engine`

## Baseline e auditoria

A V0.3.0 já continha projeto estrutural em SI e Z-up, referenciais dextrógiros, IFC, comandos transacionais, histórico, autoria, Explorer, Inspector, duas vistas e persistência nativa. Os relatórios e o checkout foram confrontados com o código. A baseline reproduziu 87/87 testes unitários. O modo físico consumia a cena IFC e a definição de seção guardava sobretudo dados declarados. O corpus e o oráculo IFC estavam ausentes no AKS na baseline. Durante a validação da V0.3.1, foram recuperados do checkout local do AKG. [Matriz da baseline](../SECTION_ENGINE_BASELINE.md) · [Relatório da V0.3.0](../v03/TECHNICAL_REPORT.md)

## Arquitetura e operações

- Treze famílias paramétricas, com contornos, vazios, validação dimensional e topológica, propriedades individuais em SI, posições, eixos locais e principais. O editor pré-visualiza o perfil pela mesma geometria usada na extrusão. [Contrato, métodos e fórmulas](../SECTION_ENGINE.md)
- Integração poligonal, fórmulas analíticas e série de Saint-Venant em famílias verificadas. Raios discretizados possuem método aproximado explícito. O desenho de círculo e elipse é tessellado e as propriedades correspondentes usam fórmulas contínuas. Propriedades avançadas sem método ficam indisponíveis. [Métodos e convenções](../SECTION_ENGINE.md#convenções-e-cálculo)
- Biblioteca de projeto, biblioteca pessoal local, catálogo IPE com três registros, filtro, comparação, cópia, renomeação, exclusão protegida, atribuição e rotação. A edição compartilhada informa a quantidade de ocorrências. [Biblioteca e licença](../SECTION_ENGINE.md#biblioteca-e-atribuição)
- Prisma unitário instanciado a partir da definição, com volume de material, vazios e seleção. O IFC original e o prisma derivado usam fontes visuais próprias no mesmo canvas. A camada analítica tem filtro, nomes opcionais e cores por seção. [Geometria física e IFC](../SECTION_ENGINE.md#geometria-física-e-ifc)
- Seções, atribuições, rotação e revisão integram `StructuralChangeSet`, Undo/Redo e `*.aks.json`. A seção ativa pode ser escolhida para novas barras, polilinhas e geradores. [Persistência e compatibilidade](../STRUCTURAL_PROJECT_FORMAT.md)

## Inventário de arquivos

| Área | Arquivos |
|---|---|
| Núcleo adicionado | `sections/geometry.ts`, `engine.ts`, `catalog.ts`, `ifc-profile.ts` |
| Núcleo atualizado | `model.ts`, `query.ts`, `commands.ts`, `transactions.ts`, `serialization.ts`, `examples.ts`, `ifc-adapter.ts` e `ifc/extract.ts` |
| Visual e interface adicionados | `section-prism.ts`, `physical-sections-layer.ts`, `section-library.tsx`, `section-preview.tsx`, `section-copy.ts` |
| Visual e interface atualizados | `structural-scene.ts`, `structural-layer.ts`, `viewport.tsx`, `viewer.tsx`, `structural-workspace.ts`, `structural-project.tsx`, `structural-copy.ts`, `globals.css` |
| Verificação adicionada | `section-engine.test.mjs`, `verify-sections.mjs`, `benchmark-sections.mjs`, relatórios e capturas |
| Versão e documentação | `package.json`, `package-lock.json`, `product.ts`, `ARCHITECTURE.md`, `DATA_SCHEMA.md`, `ADR.md`, `ROADMAP.md`, `HANDOFF.md`, `STRUCTURAL_PROJECT_FORMAT.md`, aviso e licença StructuralCodes |

As dependências de execução são as da V0.3.0. A triangulação aproveita Three.js e a biblioteca funciona com recursos locais.

## Verificações matemáticas e geométricas

Os testes confrontam áreas e inércias com fórmulas contínuas e decomposições independentes, incluindo os valores de referência do retângulo, I e RHS. Cobrem anéis, elipses, perfis assimétricos, módulos nos dois sentidos, torção, inércia rotacionada, eixos principais degenerados, múltiplos vazios e escalas. A validação cobre dimensões inválidas, contornos degenerados e vazios fora da região.

As verificações 3D cobrem volume, face de tampa sem o vazio, comprimento, orientação vertical e inclinada, rotação e picking das instâncias. Os testes de domínio cobrem atribuição múltipla, alteração compartilhada, exclusão protegida, cópia, array, espelhamento, split, serialização e restauração por transação. [Testes](../../aks/tests/section-engine.test.mjs)

## Execução e critérios de aceite

| Critérios do pedido | Resultado e evidência |
|---|---|
| 1–14 | Núcleo independente, contornos e propriedades validados por fórmulas de referência, casos poligonais e propriedades individuais. Círculos e elipses têm cálculo analítico e desenho discretizado. |
| 15–18 | Biblioteca, IPE 100/200/300 com atribuição e licença, editor e preview vetorial. Navegador verificou criação retangular, perfil I, tubo com vazio e cantoneira. |
| 19–23 | Atribuição individual e múltipla, edição compartilhada, rotação individual e em lote, Undo/Redo e reabertura demonstrados em Playwright e testes de domínio. |
| 24–31 | Extrusão prismática, tampas vazadas, seleção por ID, cores por seção, Explorer e Inspector. Os testes verificaram a mesma câmera e canvas entre vistas, operações de transformação e preservação do IFC original. A derivação IFC vale para a cobertura descrita no contrato. |
| 32–35 | Arquivos anteriores legíveis, round-trip nativo e identidade Vermelho Mineral. Verificação de PT-BR, EN e FR em temas claro e escuro. |
| 36–38 | 99/99 testes, lint, typecheck, builds normal e estático, regressões da fundação, do núcleo e do Modeler. Playwright e Axe passaram para a Section Engine em ambas as distribuições. |
| 39–41 | API poligonal pronta para receber os laços validados de um futuro DXF. Materiais preservam contrato independente. Grandezas avançadas permanecem indisponíveis onde falta método. |

`npm run test:ifc-reference` passou com as cinco amostras buildingSMART da coleção V0.12 e os oráculos IfcOpenShell 0.8.5 existentes no checkout do AKG. Foram verificadas 85 caixas geométricas, além das referências, tipos, contenção e do volume da parede com abertura. O caso IFC4.3 mantém o aviso de compatibilidade experimental. Os cinco hashes SHA-256 coincidem com a comparação do AKG. O teste usou cópias locais em `aks/test-results/`, que o Git ignora. [Resultado independente](evidence/ifc-reference.json) · [Origem do corpus](../v012/TECHNICAL_REPORT.md#k-verificação-e-corpus)

## Benchmarks e evidências

O benchmark verifica 100, 1.000 e 10.000 membros em quatro combinações de compartilhamento. Mede o custo de cálculo, triangulação, alocação/instâncias, edição de definição, atribuição e histórico. Capturas e resultados de navegador são reproduzíveis com `npm run test:sections:browser`. [Método e métricas](../SECTION_BENCHMARKS.md) · [Dados brutos da CPU](evidence/section-benchmark.json)

- Playwright com zero erros e zero violações Axe WCAG 2.2 A/AA nos estados avaliados. Desktop PT-BR, tablet FR emulado e celular EN emulado. [Relatório normal](evidence/browser.json) · [Relatório estático](evidence/static-browser.json)
- Preview e propriedades assimétricas, catálogo nominal, estrutura espacial derivada, inspeção IFC e editor touch. [Cantoneira](evidence/01-editor-cantoneira.png) · [Catálogo IPE](evidence/02-catalogo-ipe.png) · [Modelo físico](evidence/03-modelo-fisico-espacial.png) · [Perfil IFC](evidence/04-perfil-ifc.png) · [Tablet emulado](evidence/05-editor-tablet-fr.png)

## Limitações e questões em aberto

- Geometrias homogêneas com uma região conectada. Curvas importadas complexas e regiões desconectadas permanecem documentadas como sem suporte.
- Catálogo revisto com três IPE e propriedades calculadas a partir das dimensões. Valores tabulados de outras séries, dados brasileiros e correspondência geométrica IFC–catálogo exigem fontes e licenças verificadas.
- A derivação IFC usa o referencial analítico e a colocação 2D conhecida. A correspondência de cardinal point, posicionamento 3D de varredura e recortes deve ser desenvolvida com casos independentes. Perfis originais permanecem no IFC.
- J fica indisponível fora dos grupos com método verificado. Propriedades calculadas de empenamento, cisalhamento, centros de cisalhamento e módulos plásticos permanecem indisponíveis. A próxima escolha é entre métodos especializados por família e avaliação 2D verificável, conforme a futura formulação do solver.
- A reconstrução dos buffers permanece no caminho de atualização da camada. O catálogo pessoal é limitado a definições paramétricas locais. A homologação em tablet físico permanece pendente.

## Próximas etapas do roadmap

A V0.3.2 pode usar a avaliação existente com laços planos reconstruídos a partir de DXF. A V0.3.3 pode adicionar propriedades constitutivas ao contrato de materiais e combinar grandezas geométricas e materiais com unidades SI verificadas. [Future Custom Sections e Future Material Engine](../SECTION_ENGINE.md#future-custom-sections--v032)
