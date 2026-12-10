# AKS — Roadmap (`Architecture, Knowledge & Structures`)

- **Etapa atual:** `V0.3.5` — Dual View System *(implementada com limitações · `Approved with limitations`)*
- **Próxima etapa:** `V0.4.0` — Structural Validation Engine
- **Responsável:** Fernando Braga
- **Repositório independente:** `https://github.com/febragga/aks`
- **Fonte estruturada sincronizada com o site:** [aks/src/lib/aks/roadmap.ts](aks/src/lib/aks/roadmap.ts) *(consistência verificada automaticamente por `aks/tests/roadmap.test.mjs`)*

> A validação matemática acompanha cada etapa que introduz cálculo. A `V0.9.0` amplia a cobertura e a homologação independente. Nenhuma etapa utiliza datas de lançamento fictícias ou percentuais arbitrários.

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
- Revisão independente pós-correções (`2184181`) concluída com parecer **`Approved with limitations`**: `FIX-M01`–`FIX-M04` e `FIX-M06`–`FIX-M09` verificados independentemente (oráculos Python 50 dígitos); `FIX-M05` formalmente transferido para a `V0.3.5`.
- Extensibilidade planejada para ortotropia, anisotropia, não linearidade e efeitos diferidos sem declarar suporte de solver antes de implementação validada.
- Documentação: [Auditoria V0.3.3](docs/v033/V033_AUDIT.md) · [Relatório técnico](docs/v033/TECHNICAL_REPORT.md) · [Revisão pós-correções](docs/v033/V033_POST_FIX_INDEPENDENT_REVIEW.md) · [Regressão](docs/v033/V033_FIX_REGRESSION_REPORT.md)

### V0.3.4 — Loads & Supports *(implementada com limitações)*

- Apoios com seis graus de liberdade (fixo, livre, mola, orientados), liberações em extremidades de barras, cargas pontuais, distribuídas, momentos, variações térmicas, peso próprio declarativo derivado (exigindo $\rho$ e $A$ válidos), casos e combinações lineares.
- Resultantes mecânicas em torno da origem global (Neumaier), física polar vs axial no espelhamento, cinemática térmica livre e interpretação IFC condicionada à evidência disponível (`solverReady: false`).
- Revisão independente Phase C concluída com parecer **`Approved with limitations`** após correções locais `FIX-L01`–`FIX-L04` (`168/168` testes, oráculos Python 50 dígitos + Gauss-Legendre, 5/5 corpus IFC, Playwright + Axe normal/estático).
- Documentação: [Relatório técnico](docs/v034/TECHNICAL_REPORT.md) · [Revisão independente](docs/v034/V034_REVIEW.md) · [Verificação matemática](docs/v034/V034_INDEPENDENT_MATHEMATICAL_VERIFICATION.md) · [Avaliação de release](docs/v034/V034_RELEASE_ASSESSMENT.md)

### V0.3.5 — Dual View System *(implementada com limitações)*

- Integração completa entre Modelo Físico e Modelo Analítico (`Physical`, `Analytical`, `Overlay`, `Split`), estilos por seção e por material, seleção/câmera/cortes sincronizados, inspeção de discrepâncias físico–analíticas e atualização incremental de buffers WebGL (`InstancedMesh` + `instanceColor`).
- `FIX-M05` encerrado (`0` reconstruções de geometria / `0` escritas de matriz em edição de cor em `10.000` barras), cache LRU de cargas (`1,40 ms` p50 aquecido em `10.000` barras) e escalonamento de rótulos (`REV-L07` + `FIX-DV01`).
- Revisão independente Phase C concluída com parecer **`Approved with limitations`** (`solverReady: false`) após correções locais `FIX-DV01`, `FIX-DV02`, `FIX-DV04` e `FIX-DV05` (`184/184` testes, oráculos Python 50 dígitos, `5/5` + `5/5` IFC, builds normal/estático, `11/11` suítes Playwright + Axe). Limitações registradas: carga fria `10k` (`66,30 ms` p50), FPS Split sob SwiftShader e ausência de teste em GPU dedicada/tablet físico.
- Documentação: [Relatório técnico](docs/v035/TECHNICAL_REPORT.md) · [Revisão independente](docs/v035/V035_REVIEW.md) · [Avaliação de release](docs/v035/V035_RELEASE_ASSESSMENT.md) · [Handoff final](docs/v035/V035_FINAL_HANDOFF.md)

---

## 3. Structural Analysis

### V0.4.0 — Structural Validation Engine *(planejada)*

- Conectividade, componentes isolados, barras duplicadas, completude de seções, materiais e apoios, consistência elástica, investigação de estabilidade cinemática e mecanismos com bloqueio explícito pré-solver.
- Documentação: [Diagnósticos estruturais](docs/STRUCTURAL_DIAGNOSTICS.md) · [Arquitetura preliminar V0.4.0](docs/v040/V040_PRELIMINARY_ARCHITECTURE.md)

### V0.5.0 — Structural Solver *(planejada)*

- Avaliação de arquitetura (WASM local, API Python/PyNite ou híbrida), validação do contrato `SolverInput`/`SolverOutput` e integração inicial de análise elástica linear 3D de reticulados.
- Documentação: [Arquitetura do Solver](docs/AKS_SOLVER_ARCHITECTURE.md)

### V0.6.0 — Structural Results *(planejada)*

- Reações de apoio, deslocamentos nodais, deformada escalada, esforços normais ($N$), cortantes ($V_y, V_z$), momentos fletores ($M_y, M_z$), torção ($T$), diagramas interativos e verificação de equilíbrio global.

### V0.7.0 — Surface & FEM Analysis *(planejada)*

- Discretização por elementos finitos, modelagem e análise de placas, cascas, paredes estruturais e outros elementos de superfície, preparando suporte a materiais ortotrópicos.

---

## 4. Multidisciplinary Coordination

> **Dependências arquiteturais registradas (não implementadas na V0.3.3):** as etapas `V0.7.1`–`V0.7.4` reutilizarão o núcleo geométrico BVH/distâncias já preservado em `aks/src/lib/akg/clash/`, o contrato `StructuralProject` (seções, materiais, resultados e malhas FEM de `V0.3.1`–`V0.7.0`) e o rastreio semântico IFC (`IfcOpeningElement`, `IfcRelVoidsElement`, `GlobalId`).

### V0.7.1 — MEP Federation & Clash Coordination *(planejada)*

- Federação IFC multidisciplinar (estrutura + instalações MEP).
- Coordenadas compartilhadas e validação de alinhamento entre disciplinas.
- Hard Clash e Soft Clash.
- Clearance Analysis.
- Reconhecimento de aberturas existentes (`IfcOpeningElement` / `IfcRelVoidsElement`).
- Revisões e agrupamento de interferências.
- Referência de núcleo preservado: [Clash Detection Engine](docs/CLASH_DETECTION_ENGINE.md)

### V0.7.2 — Structural Openings Engine *(planejada)*

- Propostas paramétricas de aberturas.
- Furos circulares e retangulares.
- Passagens em vigas, lajes e paredes.
- Luvas, shafts e agrupamento de passagens próximas.
- Operações booleanas não destrutivas sobre a geometria derivada.
- Histórico transacional e associação semântica entre elementos MEP, aberturas e elementos estruturais.

### V0.7.3 — Opening Analysis & Structural Verification *(planejada)*

- Verificação estrutural e normativa aplicável.
- Propriedades locais de seções reduzidas na região da abertura.
- Interferência com armaduras e protensão.
- Análise localizada por FEM quando aplicável.
- Comparação quantitativa de resultados antes e depois das aberturas.
- Fluxo de revisão e aprovação explícita por responsável técnico.

### V0.7.4 — Intelligent MEP Resolution *(planejada)*

- Otimização multiobjetivo.
- Propostas alternativas de aberturas.
- Sugestões de desvio de instalações.
- Revisão assistida de soluções estruturais.
- Indicação de necessidade de reforços.
- Comparação estruturada de alternativas.

---

## 5. Interoperability & Release

### V0.8.0 — Structural Interoperability *(planejada)*

- Exportações e intercâmbio analítico estruturado com integrações externas.
- Intercâmbio de solicitações e aberturas IFC (`IfcOpeningElement` / `VoidingFeature`).
- BCF Issues para rastreamento de interferências e decisões de coordenação.
- Relatórios de coordenação e engenharia com rastreabilidade ponta a ponta.

### V0.9.0 — Validation & Benchmarking *(planejada)*

- Homologação ampliada com soluções analíticas fechadas, bibliografia técnica, casos reproduzíveis, solvers independentes e verificação em dispositivos físicos.

### V1.0.0 — Structural Analysis *(planejada)*

- Primeira versão estável, com escopo computacional validado, resultados reproduzíveis, interoperabilidade consolidada e limitações documentadas.
