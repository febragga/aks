# AKS — Roadmap (`Architecture, Knowledge & Structures`)

- **Etapa atual:** `V0.4.3` — Load Transfer Engine *(implementada com limitações · `meshReady: false`, `numericalStabilityVerified: false`, `solverReady: false`)*
- **Próxima etapa:** `V0.4.4` — Discretization & Mesh Engine
- **Responsável:** Fernando Braga
- **Repositório independente:** `https://github.com/febragga/aks`
- **Fonte estruturada sincronizada com o site:** [aks/src/lib/aks/roadmap.ts](aks/src/lib/aks/roadmap.ts) *(consistência verificada automaticamente por `aks/tests/roadmap.test.mjs`)*

> A validação matemática acompanha cada etapa que introduz cálculo. A `V0.9.0` amplia a cobertura e a homologação independente. Nenhuma etapa utiliza datas de lançamento fictícias ou percentuais arbitrários. Nenhuma funcionalidade futura é marcada como implementada.

---

## 1. Foundation

### V0.1.0 — Foundation & Structural Workspace *(implementada)*

**Objetivo:** estabelecer a base independente do AKS derivada seletivamente do AKG, consolidar a identidade visual complementar em espaço negativo e entregar o Structural Workspace para modelos IFC.

- [x] Extração seletiva concluída: importação exclusivamente **IFC** (`IFC2x3`, `IFC4`, `IFC4.3` experimental), com remoção de GLB/glTF, 3DM, SKP, GeoGen, Assembly, Explode, Knolling, Catalog, CostGen, Fabrication Analytics, Walk, Presentation e UI de Clash Coordination.
- [x] Infraestrutura core preservada: `web-ifc 0.0.81` Worker/WASM, IFC Knowledge Engine, Semantic Query Engine, núcleo matemático de proximidade/BVH (`clash/engine.ts`, `geometry-distance.ts`, `SpatialQuery`), cortes, precisão OSNAP, medições, cubo de orientação e i18n (`PT-BR`, `EN`, `FR`).
- [x] Identidade complementar AKG & AKS concluída sem redesenhar o AKG: *Triadic Structural Complement* em `brand/` e `aks/public/brand/`, paleta institucional Vermelho Mineral (`#9E3B3E` claro / `#E5B2B3` escuro) diferenciada de erros semânticos.
- [x] **Structural Information Explorer**, **Analytical Data Inventory** (`solverReady: false`) e **Geometry Diagnostics**.
- Documentação: [Arquitetura](ARCHITECTURE.md) · [Auditoria V0.1.0](docs/STRUCTURAL_V010_AUDIT.md)

### V0.2.0 — Unified Structural Analytical Core *(implementada)*

- Modelo interno independente (`StructuralProject`, `schemaVersion: 1`, SI, Z-up) com identidade, nós, barras, topologia explícita, referenciais locais dextrógiros e proveniência.
- Interpretação IFC pontual e linear com retenção de dados parciais, modelos analíticos distintos e vínculos físico–analíticos declarados.
- Contratos de seções, materiais, superfícies, apoios, liberações e cargas; diagnósticos de integridade e persistência `*.aks.json`.
- Vistas **Nós e barras** e **Modelo físico** compartilhando câmera e seleção em PT-BR, EN e FR.
- Documentação: [Núcleo estrutural](docs/STRUCTURAL_CORE.md) · [Relatório técnico V0.2.0](docs/v02/TECHNICAL_REPORT.md)

---

## 2. Structural Authoring

### V0.3.0 — Structural Modeler *(implementada)*

- Arquitetura central de comandos tipados, transações atômicas com rollback, Undo/Redo reversível por `StructuralChangeSet` e índice espacial incremental (`IncrementalStructuralIndex`).
- Planos de Construção (CPlane) predefinidos e customizados, grid estrutural alinhado, Structural OSNAP (rejeitando cruzamentos aparentes em projeção), política explícita de conectividade, restrições (`Ortho`, `Axis Lock`, `Plane Lock`, `Direction Lock`, `Polar Tracking`) e parser numérico sem `eval()`.
- Criação interativa (`Node`, `Member`, `Polyline`), seleção avançada (Window/Crossing, filtros, incidentes, componente conexo), transformações (`Move`, `Copy`, `Rotate`, `Mirror`, `Array`), `Split Member`, `Merge Nodes`, `Delete` protegido, edição rastreada sobre IFC e Command Bar em PT-BR, EN e FR.
- Documentação: [Structural Modeler](docs/STRUCTURAL_MODELER.md) · [Relatório técnico V0.3.0](docs/v03/TECHNICAL_REPORT.md)

### V0.3.1 — Section Engine *(implementada)*

- Núcleo independente de 13 famílias paramétricas, validação de contornos e vazios, integração poligonal compensada, fórmulas analíticas, eixos principais e torção de Saint-Venant nas famílias verificadas.
- Biblioteca de projeto, catálogo inicial IPE, biblioteca pessoal local, editor vetorial 2D, atribuição múltipla, edição compartilhada, rotação por ocorrência, extrusão prismática instanciada e interpretação de `IfcProfileDef`.
- Documentação: [Section Engine](docs/SECTION_ENGINE.md) · [Relatório técnico V0.3.1](docs/v031/TECHNICAL_REPORT.md)

### V0.3.2 — Custom Sections *(implementada)*

- Importação local DXF ASCII em Web Worker (`LINE`, `LWPOLYLINE`, `POLYLINE` 2D, `ARC`, `CIRCLE`, `bulge`), confirmação explícita de unidades, normalização OCS/WCS, reconstrução topológica de contornos/vazios e reparo opt-in de gaps.
- Revisão independente Phase C concluída com correções `REV-01`–`REV-07`, `130/130` testes, `5/5` corpus IFC independente e validação Playwright + Axe em builds normal e estático.
- Documentação: [Custom Section Engine](docs/CUSTOM_SECTION_ENGINE.md) · [Relatório técnico V0.3.2](docs/v032/TECHNICAL_REPORT.md) · [Revisão V0.3.2](docs/v032/V032_REVIEW.md)

### V0.3.3 — Material Engine *(implementada com limitações)*

- Domínio independente de materiais estruturais: categorias iniciais (concreto, aço estrutural, aço de armadura, madeira, alumínio, alvenaria, genéricos e personalizados), propriedades elásticas isotrópicas ($E, G, \nu, K$), massa/peso específico, dilatação térmica, resistências, classe estrutural, modelo constitutivo e proveniência por propriedade.
- Extração IFC (`IFC2x3`, `IFC4`, `IFC4.3` experimental), Material Library, gráfico elástico e visualização por material em barras e prismas derivados.
- Revisão independente pós-correções (`2184181`) concluída com parecer **`Approved with limitations`**: `FIX-M01`–`FIX-M04` e `FIX-M06`–`FIX-M09` verificados independentemente (oráculos Python 50 dígitos); `FIX-M05` encerrado na `V0.3.5`.
- Documentação: [Auditoria V0.3.3](docs/v033/V033_AUDIT.md) · [Relatório técnico](docs/v033/TECHNICAL_REPORT.md) · [Revisão pós-correções](docs/v033/V033_POST_FIX_INDEPENDENT_REVIEW.md) · [Regressão](docs/v033/V033_FIX_REGRESSION_REPORT.md)

### V0.3.4 — Loads & Supports *(implementada com limitações)*

- Apoios com seis graus de liberdade (fixo, livre, mola, orientados), liberações em extremidades de barras, cargas pontuais, distribuídas, momentos, variações térmicas, peso próprio declarativo derivado (exigindo $\rho$ e $A$ válidos), casos e combinações lineares.
- Resultantes mecânicas em torno da origem global (Neumaier), física polar vs axial no espelhamento, cinemática térmica livre e interpretação IFC condicionada à evidência disponível (`solverReady: false`).
- Revisão independente Phase C concluída com parecer **`Approved with limitations`** após correções locais `FIX-L01`–`FIX-L04` (`168/168` testes, oráculos Python 50 dígitos + Gauss-Legendre, `5/5` corpus IFC, Playwright + Axe normal/estático).
- Documentação: [Relatório técnico](docs/v034/TECHNICAL_REPORT.md) · [Revisão independente](docs/v034/V034_REVIEW.md) · [Verificação matemática](docs/v034/V034_INDEPENDENT_MATHEMATICAL_VERIFICATION.md) · [Avaliação de release](docs/v034/V034_RELEASE_ASSESSMENT.md)

### V0.3.5 — Dual View System *(implementada com limitações)*

- Integração completa entre Modelo Físico e Modelo Analítico (`Physical`, `Analytical`, `Overlay`, `Split`), estilos por seção e por material, seleção/câmera/cortes sincronizados, inspeção de discrepâncias físico–analíticas e atualização incremental de buffers WebGL (`InstancedMesh` + `instanceColor`).
- `FIX-M05` encerrado (`0` reconstruções de geometria / `0` escritas de matriz em edição de cor em `10.000` barras), cache LRU de cargas (`1,40 ms` p50 aquecido em `10.000` barras) e escalonamento de rótulos (`REV-L07` + `FIX-DV01`).
- Revisão independente Phase C concluída com parecer **`Approved with limitations`** (`solverReady: false`) após correções locais `FIX-DV01`, `FIX-DV02`, `FIX-DV04` e `FIX-DV05`.
- Documentação: [Relatório técnico](docs/v035/TECHNICAL_REPORT.md) · [Revisão independente](docs/v035/V035_REVIEW.md) · [Avaliação de release](docs/v035/V035_RELEASE_ASSESSMENT.md) · [Handoff final](docs/v035/V035_FINAL_HANDOFF.md)

---

## 3. Structural Validation & Analysis Readiness

### V0.4.0 — Structural Validation Engine *(implementada)*

- Motor centralizado, determinístico e extensível de validação estrutural desacoplado de Three.js e React, operando sobre snapshots consistentes do `StructuralProject` com política centralizada de tolerâncias em SI e preparação arquitetural para entidades 2D (lajes/placas/cascas).
- 49 regras modulares cobrindo integridade referencial (`REF-001`–`REF-008`), geometria (`GEO-001`–`GEO-010`), seções paramétricas/DXF (`SEC-001`–`SEC-006`), materiais e compatibilidade isotrópica (`MAT-001`–`MAT-006`), vínculos e liberações (`BND-001`–`BND-006`), carregamentos/casos/combinações (`LOD-001`–`LOD-008`) e consistência IFC físico–analítica (`IFC-001`–`IFC-005`).
- Painel dedicado de Validação Estrutural (PT-BR, EN, FR) integrado ao Explorer, Inspector e Dual View System com destaque não destrutivo, Issue Inspector, filtros, controle de revisão desatualizada, infraestrutura de correções transacionais reversíveis com prévia explícita e gate formal de prontidão (`modelValid` distinto de `solverReady: false`).
- Documentação: [Auditoria Baseline](docs/v040/V040_BASELINE_AUDIT.md) · [Arquitetura da Engine](docs/v040/VALIDATION_ENGINE_ARCHITECTURE.md) · [Catálogo de Regras](docs/v040/VALIDATION_RULE_CATALOG.md) · [Sub-roadmap V0.4](docs/v040/V04_SUBROADMAP.md) · [Relatório Técnico V0.4.0](docs/v040/V040_TECHNICAL_REPORT.md) · [Handoff para V0.4.1](docs/v040/V040_FINAL_HANDOFF_TO_V041.md)

### V0.4.1 — Connectivity & Stability Engine *(implementada)*

- Grafo de conectividade estrutural derivado (`CON-01`), componentes conexos determinísticos (`CON-02`), união controlada não transitiva de nós com prévia e Undo/Redo (`CON-03`), divisão analítica de barras preservando propriedades, end offsets, liberações externas, associações IFC `1:N` e conservação exata de forças e momentos (`CON-04`) e classificação de interseções 3D separando cruzamentos aparentes em planta XY (`CON-05`).
- Conectividade até apoios (`CON-06`), compatibilidade cinemática de liberações com transformação local–global 3D (`CON-07`), contratos canônicos de `StructuralRigidLink` com cinemática $u_{slave} = u_{master} + \theta_{master} \times r$ (`CON-08`), `endOffsetsM` em referenciais global/local (`CON-09`), triagem preliminar de mecanismos em 4 níveis incluindo posto 6-GDL de corpo rígido (`CON-10`) e **Potential Load Path — Topological Inspection** (`CON-11`).
- Integração com a Validation Engine (`CON-001`–`CON-010`, total de 59 regras modulares), Readiness Gate expandido (`numericalStabilityVerified: false`, `solverReady: false`), Connectivity Workspace em PT-BR/EN/FR (`CON-12`), benchmarks de escala até 54.144 entidades (`CON-13`) e preparação arquitetural para conexões 0D–1D–2D na `V0.4.2`.
- Documentação: [Auditoria Baseline](docs/v041/V041_BASELINE_AUDIT.md) · [Arquitetura de Conectividade](docs/v041/CONNECTIVITY_ENGINE_ARCHITECTURE.md) · [Operações Transacionais](docs/v041/CONNECTIVITY_OPERATIONS_SPEC.md) · [Rigid Links & Offsets](docs/v041/RIGID_LINKS_AND_OFFSETS_SPEC.md) · [Triagem de Mecanismos](docs/v041/MECHANISM_SCREENING_SPEC.md) · [Relatório Técnico V0.4.1](docs/v041/V041_TECHNICAL_REPORT.md) · [Handoff para V0.4.2](docs/v041/V041_FINAL_HANDOFF_TO_V042.md)

### V0.4.2 — Analytical Surface Core *(implementada com limitações)*

- Superfícies planares nativas, seções homogêneas, aberturas passantes, vínculos pontuais e lineares, autoria manual, referência de face IFC e propostas para extrusões suportadas. O visor usa os quatro modos existentes. O schema v1 aceita os arquivos anteriores e tem uma extensão explícita para as novas entidades.
- [Relatório técnico e limites](docs/v042/V042_TECHNICAL_REPORT.md) · [Guia de modelagem](docs/v042/SURFACE_MODELING_USER_GUIDE.md) · [Handoff V0.4.3](docs/v042/V042_FINAL_HANDOFF_TO_V043.md)

### V0.4.3 — Load Transfer Engine *(implementada com limitações)*

- Motor determinístico, auditável e independente de solver (`LTR-01`–`LTR-15`) para cargas superficiais uniformes, regionais, lineares variáveis, em linha, pontuais e peso próprio (homogêneo e multicamada) sobre superfícies planares com aberturas e base de área explícita (`actual-surface` vs `projected-horizontal`).
- Particionamento tributário unidirecional (equilíbrio estático exato por braço de alavanca) e bidirecional aproximado 45° (painéis retangulares com 4 bordas apoiadas), projeção linear conservadora de força e momento em barras (`EquivalentMemberLoad`), descritores FEM independentes de malha (`FemLoadDescriptor` para a `V0.4.4`), proveniência determinística, prevenção de dupla contagem e exclusividade de representação ativa.
- Integração com a Validation Engine (`LTR-001`–`LTR-008`, total de 75 regras modulares), Readiness Gate expandido (`loadTransferReady`, mantendo `meshReady: false` e `solverReady: false`), painel **Transferência** em PT-BR/EN/FR, 8 camadas 3D independentes e inspetores de superfície e de barras derivadas (somente leitura).
- Documentação: [Arquitetura Load Transfer](docs/v043/LOAD_TRANSFER_ENGINE.md) · [Validação Numérica](docs/v043/V043_NUMERICAL_VALIDATION.md) · [Benchmarks](docs/v043/V043_BENCHMARKS.md) · [Relatório Técnico V0.4.3](docs/v043/V043_TECHNICAL_REPORT.md) · [Handoff para V0.4.4](docs/v043/V043_FINAL_HANDOFF_TO_V044.md)

### V0.4.4 — Discretization & Mesh Engine *(planejada)*

- Esquema de malha, discretização de barras, malhas quadrilaterais, triangulares e poligonais, restrições de aberturas, nós compartilhados, refinamento global e local, validação de qualidade de malha, mapeamento de graus de liberdade, condições de contorno e cargas, invalidação e regeneração incremental, visualização do modelo de elementos finitos e benchmarks de discretização.

### V0.4.5 — Solver Interface & Readiness *(planejada)*

- Contratos `AnalysisRequest` e `AnalysisResult`, capacidades do solver, compilador do modelo de análise, registro global de graus de liberdade, compilador de restrições, registro de formulações de elementos, compilador de cargas, interface de adaptadores de solver, avaliação de backends, prontidão formal de análise, fingerprinting do modelo, infraestrutura de Worker de análise, benchmarks do compilador e handoff final para a `V0.5`.

---

## 4. Structural Analysis

### V0.5.0 — Linear Static Solver: 3D Frame *(planejada)*

- Integração do primeiro solver elástico linear estático para pórticos e treliças 3D consumindo o modelo compilado da `V0.4.5`, com verificação explícita de condicionamento e equilíbrio.
- Documentação: [Arquitetura do Solver](docs/AKS_SOLVER_ARCHITECTURE.md)

### V0.5.1 — Solver Benchmarking & Numerical Stability *(planejada)*

- Homologação numérica contra soluções analíticas fechadas e solvers de referência, diagnóstico de condicionamento de matriz, sensibilidade a rigidez contrastante e regressão de precisão.

### V0.5.2 — Multiple Load Cases & Combinations *(planejada)*

- Resolução eficiente para múltiplos casos de carga via reutilização de fatoração, superposição linear auditável e avaliação de combinações de estado limite.

### V0.5.3 — Solver Performance & Sparse Matrices *(planejada)*

- Montagem e solução esparsa de sistemas lineares, reordenação de graus de liberdade, execução em Worker sem bloqueio da UI e benchmarks de escalabilidade.

### V0.5.4 — Experimental Plate Solver *(planejada)*

- Formulação experimental de elementos de placa para lajes discretizadas na `V0.4.4`, com limites de teoria de placa fina/espessa explicitamente declarados e benchmarks de convergência.

### V0.5.5 — Experimental Coupled Frame & Plate Solver *(planejada)*

- Acoplamento experimental entre barras 3D e elementos de placa compartilhando nós e graus de liberdade compatíveis, preservando verificações de equilíbrio global.

### V0.6.0 — Structural Results Core *(planejada)*

- Núcleo de armazenamento, indexação e consulta de resultados estruturais imutáveis associados à revisão do modelo e ao caso/combinação avaliado.

### V0.6.1 — Axial, Shear & Moment Diagrams *(planejada)*

- Diagramas interativos de esforço normal ($N$), cortantes ($V_y, V_z$), momentos fletores ($M_y, M_z$) e torção ($T$) com amostragem exata ao longo das barras e sondagem pontual.

### V0.6.2 — Deformed Shape & Displacements *(planejada)*

- Visualização de deformada escalada, deslocamentos nodais, rotações e reações de apoio com controle de escala e verificação visual de compatibilidade.

### V0.6.3 — Surface Results & Contour Maps *(planejada)*

- Mapas de contorno e isofaixas de deslocamentos, momentos de placa, cortantes e forças de membrana sobre elementos de superfície discretizados.

### V0.6.4 — Load Combination Envelopes *(planejada)*

- Cálculo e visualização de envoltórias máximas e mínimas entre combinações de carga com rastreabilidade do caso determinante por estação ou nó.

### V0.6.5 — Structural Analysis Reports *(planejada)*

- Relatórios técnicos estruturados de análise com resumo do modelo, validações, verificações de equilíbrio global, reações, deslocamentos e esforços extremos.

### V0.7.0 — Advanced Surface & FEM Engine *(planejada)*

- Evolução do motor FEM de superfícies para modelos estruturais gerais de lajes, paredes portantes, acoplamentos complexos e estudos de convergência de malha.

---

## 5. Multidisciplinary Coordination

> **Dependências arquiteturais registradas (não implementadas na V0.4.0):** as etapas `V0.7.1`–`V0.7.4` reutilizarão o núcleo geométrico BVH/distâncias já preservado em `aks/src/lib/akg/clash/`, o contrato `StructuralProject` e o rastreio semântico IFC (`IfcOpeningElement`, `IfcRelVoidsElement`, `GlobalId`).

### V0.7.1 — MEP Federation *(planejada)*

- Federação IFC multidisciplinar (estrutura + instalações MEP), coordenadas compartilhadas, alinhamento entre disciplinas, Hard Clash, Soft Clash, Clearance Analysis, reconhecimento de aberturas existentes (`IfcOpeningElement` / `IfcRelVoidsElement`), revisões e agrupamento de interferências.
- Referência de núcleo preservado: [Clash Detection Engine](docs/CLASH_DETECTION_ENGINE.md)

### V0.7.2 — Structural Openings *(planejada)*

- Propostas paramétricas de aberturas circulares e retangulares em vigas, lajes e paredes, luvas, shafts, agrupamento de passagens próximas, operações booleanas não destrutivas, histórico transacional e associação semântica MEP–abertura–estrutura.

### V0.7.3 — Opening Analysis & Verification *(planejada)*

- Verificação estrutural e normativa aplicável para aberturas, propriedades locais de seções reduzidas, interferência com armaduras/protensão, análise localizada por FEM quando aplicável, comparação quantitativa antes/depois e aprovação explícita por responsável técnico.

### V0.7.4 — Intelligent MEP Resolution *(planejada)*

- Otimização multiobjetivo para propostas alternativas de aberturas, sugestões de desvio de instalações, revisão assistida de soluções estruturais, indicação de reforços e comparação estruturada de alternativas.

---

## 6. Advanced Surfaces, Interoperability & Release

### V0.7.5 — Ribbed & Orthotropic Slabs *(planejada)*

- Modelagem analítica e constitutiva de lajes nervuradas e propriedades ortotrópicas de rigidez à flexão e membrana com integração ao motor de validação e FEM.

### V0.7.6 — Flat Slabs & Variable Thickness *(planejada)*

- Lajes lisas, capitéis, ábacos e regiões de espessura variável com preparação geométrica e analítica para verificações de punção.

### V0.7.7 — Foundation Surfaces & Elastic Supports *(planejada)*

- Superfícies de fundação (radier, sapatas associadas) e apoios elásticos distribuídos sobre solo com parâmetros de mola explícitos e verificáveis.

### V0.7.8 — Curved Shells *(planejada)*

- Formulação e discretização de cascas curvas e geometrias espaciais de superfície com sistemas locais consistentes e verificação de convergência.

### V0.8.0 — IFC & BCF Interoperability *(planejada)*

- Exportações e intercâmbio analítico estruturado, solicitações e aberturas em IFC (`IfcOpeningElement` / `VoidingFeature`), BCF Issues para coordenação e relatórios com rastreabilidade ponta a ponta.

### V0.9.0 — Validation & Benchmarking *(planejada)*

- Homologação ampliada com soluções analíticas fechadas, bibliografia técnica, casos reproduzíveis, solvers independentes e verificação em dispositivos físicos.

### V1.0.0 — First Stable Release *(planejada)*

- Primeira versão estável do AKS, com escopo computacional validado, resultados reproduzíveis, interoperabilidade consolidada e limitações documentadas.

### Long-Term — Structural Design Engine *(planejada)*

- Motor de dimensionamento normativo de longo prazo (pós-V1.0.0): concreto armado, estruturas metálicas, detalhamento e armaduras de lajes, verificação de punção, verificações de estados limites de serviço (SLS) e otimização estrutural assistida, sempre sob responsabilidade explícita do engenheiro estrutural habilitado.
