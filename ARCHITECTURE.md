# AKS — Arquitetura

- **Produto:** `AKS — Architecture, Knowledge & Structures`
- **Versão:** `0.4.3` (Load Transfer Engine — aprovada com limitações; `meshReady: false`, `numericalStabilityVerified: false`, `solverReady: false`)
- **Origem da extração seletiva:** cópia independente de `AKG` (`V0.15.1` · base local IFC Knowledge Engine + Clash Detection Engine 2.0 sobre o commit `d349805`), localizada exclusivamente em `C:/Site-AKS` e desacoplada do repositório original, de `.vercel`, de links simbólicos e de formatos não-IFC.

---

## 1. Princípios Arquiteturais

1. **Independência do AKG:** pacote `aks@0.4.3`, dependências e repositório próprios. A marca utiliza o símbolo complementar em espaço negativo.
2. **Processamento local:** IFC externo usa Web Worker e `web-ifc 0.0.81` WASM. Projetos autorais iniciam no workspace e usam o formato JSON nativo. IFC2x3, IFC4 e IFC4.3 experimental seguem o pipeline existente.
3. **Separação estrita de camadas:**
   - `aks/src/lib/geogen/importers/ifc/`: extração STEP/WASM, propriedades, unidades, perfis (`IfcProfileDef`), entidades `IfcStructural*` e montagem da cena 3D.
   - `aks/src/lib/akg/`: núcleo semântico (`ifc-knowledge.ts`, `ifc-query.ts`, `model.ts`), núcleo matemático geométrico preservado (`clash/contracts.ts`, `clash/engine.ts`, `clash/mesh.ts`, `clash/narrow.ts`, `geometry-distance.ts`, `geometry-metrics.ts`, `interaction/spatial-query.ts`, `interaction/precision.ts`) e i18n compartilhado (`pt-BR`, `en`, `fr`).
   - `aks/src/lib/aks/`: inspeção e inventário IFC. `structural/` contém modelo computacional, comandos, geometria, consultas, formato de projeto e adaptador IFC.
   - `aks/src/features/`: interface WebGL/R3F e **Structural Workspace** (`viewer.tsx`, `structural-workspace.tsx`, `ifc-panels.tsx`, `ifc-knowledge-workspace.tsx`, `home-launchpad.tsx`).
4. **Honestidade estrutural:** conectividade decorre de IDs e evidência topológica. Geometria física, verificação de integridade, propriedades e prontidão de cálculo têm contratos separados.

## Decisões da V0.2

O adaptador lê os registros IFC e o índice existentes. A extração retém os recursos topológicos referenciados; o domínio converte apenas o subconjunto suportado. A alternativa de obter nós e barras da tesselação ou de bounding boxes foi descartada por perder identidade e produzir conectividade sem declaração.

Projetos manuais e analíticos IFC usam o mesmo contrato. A cena analítica deriva do projeto e compartilha canvas e câmeras com a cena física. Um renderer separado duplicaria estado de câmera, interação e recursos. O JSON guarda dados e proveniência, com a geometria física permanecendo na fonte IFC.

[ADR](ADR.md) · [Núcleo estrutural](docs/STRUCTURAL_CORE.md) · [Adaptador IFC](docs/IFC_ANALYTICAL_ADAPTER.md) · [Structural Modeler V0.3.0](docs/STRUCTURAL_MODELER.md)

### Seções transversais

`sections/` é domínio puro TypeScript. Uma definição imutável alimenta propriedades, preview vetorial e geometria física prismática. O adaptador Three.js triangula os contornos da avaliação e cria instâncias unitárias agrupadas pela definição. `StructuralChangeSet` inclui as definições editadas e as referências afetadas. O IFC original usa a cena existente e a reprodução analítica usa uma camada derivada no mesmo viewport. [Section Engine](docs/SECTION_ENGINE.md)

A V0.3.2 interpreta DXF ASCII em um worker local e normaliza os contornos antes de enviá-los à Section Engine. Um pipeline TypeScript isolado faz inventário, conversão OCS/WCS, tesselação, validação planar, reconstrução e classificação. O domínio recebe a definição somente após confirmação na biblioteca. [Pipeline DXF](docs/DXF_IMPORT_PIPELINE.md)

### Materiais estruturais

`StructuralMaterial` permanece no modelo canônico, com revisão e proveniência por campo. A engine em `structural/materials/` resolve constantes elásticas e deriva propriedades físicas de forma independente da UI. As propriedades de barra usam a Section Engine e o referencial da ocorrência. O cache `WeakMap` usa a identidade da definição imutável e a gravidade padrão. Uma revisão troca o objeto uma vez e os leitores reavaliam as barras vinculadas conforme necessário.

Persistir cópias por barra tornaria ambíguas as revisões compartilhadas. Persistir resultados derivados exigiria invalidação e migração quando as fórmulas mudassem. O arquivo nativo conserva as entradas, os IDs e as evidências. O histórico existente trata as mudanças de definição e de associação na mesma transação.

O extrator IFC normaliza unidades e estruturas STEP no worker. O adaptador estrutural resolve a associação efetiva, conserva a evidência dos tipos e das ocorrências e mantém as composições para inspeção. A camada de visualização usa a associação já resolvida, com coloração opcional para linhas e prismas derivados. [Material Engine](docs/MATERIAL_ENGINE.md) · [Interpretação IFC](docs/IFC_MATERIAL_INTERPRETATION.md)

## Decisões da V0.3.0

A V0.3.0 adiciona uma camada interativa completa de autoria estrutural sobre o contrato `StructuralProject`, mantendo o domínio puro (`aks/src/lib/aks/structural/`) livre de React e Three.js:

- **Comandos transacionais e Undo/Redo por `StructuralChangeSet`:** evita clonar o projeto inteiro em movimentos de cursor e garante rollback atômico em operações compostas (como polilinhas).
- **Índice espacial incremental (`IncrementalStructuralIndex`):** atualiza apenas nós afetados, barras incidentes, frames locais e células espaciais em $O(k)$ (~608× mais rápido que rebuild completo em 10.000 elementos).
- **Precisão unificada:** CPlane ortonormal dextrógiro, guarda de paralelismo em interseção raio–CPlane, OSNAP estrutural com rejeição de cruzamento 2D aparente entre barras reversas e política explícita de conectividade (snapping nunca equivale a conectividade automática).
- **Controles flutuantes na viewport analítica:** mantém as dimensões do canvas e a pose da câmera invariantes durante a alternância entre `Modelo físico` e `Nós e barras`.
- **Edição controlada de entidades derivadas de IFC:** preserva o arquivo IFC imutável, registra snapshot original em `model.modifications`, impede cópia de `GlobalId` para entidades duplicadas e permite restauração segura.

---

## Decisões da V0.3.4

As entidades de apoio, liberação, carga, caso e combinação continuam em `StructuralModel`. O Command Bus registra mudanças de coleção e ordem no mesmo histórico de geometria. A opção de criar um modelo paralelo de carregamento foi descartada para preservar identidade, dependências e Undo/Redo.

`loads/` avalia geometria de aplicação, forças, momentos, peso próprio e cinemática térmica. `supports/` mantém condições e presets. A consulta usa a identidade imutável do projeto para reutilizar resultados. Persistir cargas derivadas criaria dois estados da mesma ação, por isso peso próprio e resultantes são reconstruídos em memória com a revisão ativa.

O viewport tem uma camada gráfica própria para ações e condições (`load-layer.ts`, simbologia 3D ortogonal pós-`FIX-L03`). O carregamento ativo, escala e rótulos são estado de visualização e não participam das dependências da malha prismática. A interpretação IFC retém registros de origem que não podem ser avaliados. A revisão independente Phase C (`Approved with limitations`, `solverReady: false`) formalizou `FIX-M05` e a arquitetura de renderizador único com scissor/multi-viewport na especificação preliminar da **V0.3.5**. [Relatório](docs/v034/TECHNICAL_REPORT.md) · [Revisão Phase C](docs/v034/V034_REVIEW.md) · [ADR](ADR.md#adr-008--ações-declarativas-e-visualização-independente) · [Arquitetura preliminar V0.3.5](docs/v035/V035_PRELIMINARY_ARCHITECTURE.md)

## Decisões da V0.3.5

`viewport-cameras.ts` é o host de uma cena R3F e um `WebGLRenderer`, com viewport, scissor, pose e picking por painel. Estado visual em `dual-view.ts` e `presentation-store.ts` fica fora da serialização e do histórico do `StructuralProject`. `section-prism.ts` mantém tesselação e winding, `GeometryResourceRegistry` controla a vida das geometrias, e lotes ajustam transformações e cores em buffers independentes. A cache gráfica consome avaliações da engine de cargas e é limitada por entradas e bytes estimados.

`selection-bridge.ts` resolve identidades explícitas e `discrepancies.ts` registra evidência geométrica e disponibilidade. A revisão independente Phase C (`Approved with limitations`, `solverReady: false`) encerrou `FIX-M05`, aplicou correções locais (`FIX-DV01`, `FIX-DV02`, `FIX-DV04`, `FIX-DV05`), verificou `WEBGL_lose_context` → `restoreContext()` e preparou a arquitetura preliminar da **V0.4.0 — Structural Validation Engine** (`docs/v040/`). [Renderer](docs/MULTI_VIEWPORT_RENDERER.md) · [ADR](ADR.md) · [Relatório](docs/v035/TECHNICAL_REPORT.md) · [Revisão Phase C](docs/v035/V035_REVIEW.md) · [Arquitetura preliminar V0.4.0](docs/v040/V040_PRELIMINARY_ARCHITECTURE.md)

## Decisão da V0.4.2

O AKS usa superfícies planares nativas em `StructuralProject`. O contorno em coordenadas locais e o triedro formam a única geometria canônica. Seções superficiais referenciam materiais existentes. Aberturas, vínculos e condições de contorno mantêm IDs e proveniência. Conexões 0D–2D, 1D–2D e 2D–2D entram no grafo compartilhado após validação e confirmação. A triangulação de apresentação fica no renderer sem criar entidades mecânicas.

Foram avaliados um núcleo 2D separado e o reaproveitamento das seções de barras. O núcleo compartilhado preserva a topologia, o histórico e a inspeção física–analítica, enquanto seções homogêneas 2D fornecem apenas os parâmetros superficiais. A extensão v1 conserva as variantes históricas. O [contrato de arquitetura](docs/v042/ANALYTICAL_SURFACE_ARCHITECTURE.md) detalha as fronteiras da implementação.

## Decisão da V0.4.3

A Load Transfer Engine (`aks/src/lib/aks/structural/load-transfer/`) opera como domínio puro TypeScript sem dependência de React ou Three.js sobre o `StructuralProject` canônico. Cargas equivalentes em barras (`EquivalentMemberLoad`) e descritores FEM independentes de malha (`FemLoadDescriptor`) são sempre artefatos derivados imutáveis (nunca gravados sobre `model.loads`), garantindo exclusividade mútua de representação ativa e impedindo dupla contagem. A verificação de conservação de força vetorial e momento 3D executa de maneira independente sem normalização silenciosa, e o cache incremental por fingerprint granular de `(superfície, carga)` suporta cancelamento cooperativo via `AbortSignal`. [Arquitetura Load Transfer](docs/v043/LOAD_TRANSFER_ENGINE.md) · [Handoff V0.4.4](docs/v043/V043_FINAL_HANDOFF_TO_V044.md)

## 2. Mapa de Extração Seletiva (AKG → AKS)

| Camada / Módulo | Decisão | Justificativa |
|---|---|---|
| **IFC Core** (`web-ifc 0.0.81`, Worker, `extract.ts`, `properties.ts`, `index.ts`, `scene.ts`) | **Reutilizado + Adaptado** | Base de ingestão IFC; ampliado com `IFCPROFILEDEF` para leitura de seções transversais declaradas. |
| **Knowledge Core** (`ifc-knowledge.ts`, `ifc-query.ts`, `model.ts`) | **Reutilizado** | Base de consultas semânticas, proveniência, identidade escopada e relações bidirecionais. |
| **Clash Math & Geometry Core** (`clash/{contracts,engine,mesh,narrow,rules,worker}.ts`, `geometry-distance.ts`, `spatial-query.ts`, `geometry-metrics.ts`) | **Reutilizado (sem UI de coordenação BIM)** | Preservado para futura detecção de nós próximos, barras duplicadas e validação topológica na `V0.2`. |
| **Application Core** (`viewport.tsx`, `navigation-cube.tsx`, `precision-panel.tsx`, `section-options.tsx`, `i18n`, temas claro/escuro) | **Adaptado** | Reorganizado para o **Structural Workspace** com paleta Vermelho Mineral (`#9E3B3E` / `#E5B2B3`) e símbolo AKS. |
| **Structural Domain (`src/lib/aks/`)** | **Novo na V0.1.0** | `Structural Information Explorer`, `Analytical Data Inventory`, `Geometry Diagnostics` e contratos das 3 representações. |
| **Importadores GLB/glTF, Rhino 3DM, SketchUp SKP, Manifestos GeoGen, `GeoGenExporter`** | **Removido** | Fora do escopo exclusivamente IFC do AKS; dependências `rhino3dm`, `openskp`, `earcut`, `ajv` removidas do `package.json`. |
| **Assembly, Explode, Knolling, Catalog, Fabrication Analytics, CostGen, Walk, Presentation, UI de Clash, Revision Comparison UI, Modos Dither/Clay** | **Removido** | Especialidades de fabricação digital, apresentação arquitetônica ou coordenação BIM que não pertencem ao AKS V0.1.0. |

---

## 3. Pipeline Estrutural Futuro e Estratégia de Solver

Documentado em detalhes em [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md), incluindo as fronteiras entre `IFC Source → Physical Model → Analytical Model → Structural Properties → Boundary Conditions & Loads → Validation → Solver Input → Solver → Solver Output → Results Visualization` e a análise comparativa de arquiteturas de execução (tendo **PyNite** como candidato inicial, sem decisão fechada).
