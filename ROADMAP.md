# AKS — Roadmap (`Architecture, Knowledge & Structures`)

- **Etapa atual:** `V0.3.2` — Custom Sections
- **Responsável:** Fernando Braga
- **Repositório independente:** `https://github.com/febragga/aks`

---

## V0.1.0 — Foundation & Structural Workspace (implementada)

**Objetivo:** estabelecer a base independente do AKS derivada seletivamente do AKG, consolidar a identidade visual complementar em espaço negativo e entregar o Structural Workspace para modelos IFC.

### Critérios de aceite
- [x] Extração seletiva concluída: importação exclusivamente **IFC** (`IFC2x3`, `IFC4`, `IFC4.3` experimental), com remoção de GLB/glTF, 3DM, SKP, GeoGen, Assembly, Explode, Knolling, Catalog, CostGen, Fabrication Analytics, Walk, Presentation e UI de Clash Coordination.
- [x] Infraestrutura core preservada: `web-ifc 0.0.81` Worker/WASM, IFC Knowledge Engine, Semantic Query Engine, núcleo matemático de proximidade/BVH (`clash/engine.ts`, `geometry-distance.ts`, `SpatialQuery`), cortes, precisão OSNAP, medições, cubo de orientação e i18n (`PT-BR`, `EN`, `FR`).
- [x] Identidade complementar AKG & AKS concluída sem redesenhar o AKG: Proposta A (*Dual Complement*), Proposta B (*Triadic Structural Complement*, variações B1–B4), SVGs em `brand/` e `aks/public/brand/`, prancha digital e `AK_ECOSYSTEM_BRAND_IDENTITY.md`.
- [x] Paleta institucional Vermelho Mineral (`#9E3B3E` claro / `#E5B2B3` escuro) derivada do eixo X do Cubo de Orientação do AKG, diferenciada de erros semânticos e calibrada WCAG AA/AAA.
- [x] **Structural Information Explorer** operando sobre evidências declaradas (`LoadBearing`, materiais, perfis `IfcProfileDef`, quantitativos `Qto_*`, pavimento, proveniência).
- [x] **Analytical Data Inventory** classificando modelos (`physical-only`, `partial-analytical`, `structured-analytical`, `unsupported-only`) sem declarar prontidão de cálculo (`solverReady: false`).
- [x] **Geometry Diagnostics** exibindo schema, unidades SI, produtos/renderizados, falhas, GlobalIds e relações incompletas.
- [x] Typecheck, lint, suíte de testes unitários, build padrão e verificação em navegador aprovados.

---

## V0.2.0 — Unified Structural Analytical Core

- Modelo interno independente com identidade, SI, nós, barras, topologia explícita, referenciais locais e proveniência.
- Interpretação IFC pontual e linear com retenção de dados parciais, modelos analíticos distintos e vínculos físico–analíticos declarados.
- Contratos de seções, materiais, superfícies, apoios, liberações e cargas.
- Criação, edição e exclusão mínimas, diagnósticos de integridade e JSON versionado.
- Vistas **Nós e barras** e **Modelo físico**, com Explorer, Inspector e idioma PT-BR, EN e FR.
- Demonstrações sintéticas, regressão IFC, casos matemáticos e benchmarks descritos no [relatório da etapa](docs/v02/TECHNICAL_REPORT.md).

## V0.3.0 — Structural Modeler (implementada)

- Arquitetura central de comandos tipados, transações atômicas com rollback e Undo/Redo reversível por `StructuralChangeSet`.
- Planos de Construção (CPlane) predefinidos e customizados, grid estrutural alinhado, Structural OSNAP (com rejeição de interseções 2D aparentes), política explícita de conectividade, restrições (`Ortho`, `Axis Lock`, `Plane Lock`, `Direction Lock`, `Polar Tracking`) e parser numérico sem `eval()`.
- Criação interativa (`Node`, `Member`, `Polyline`), seleção avançada (filtros, Window vs Crossing, componente conexo, incidentes), engine compartilhada de transformações (`Move`, `Copy`, `Rotate`, `Mirror` dextrógiro, `Array` Linear/Retangular/Espacial/Polar), `Split Member`, `Merge Nodes` e `Delete` com guarda de dependências.
- Edição de entidades derivadas de IFC com rastreio `modified-from-ifc` e restauração segura, grupos estruturais, renumeração sem mutação de IDs internos, geradores paramétricos complementares e Command Bar + Status Bar em PT-BR, EN e FR.
- 87 testes automatizados, benchmarks em 100/1.000/10.000 entidades (índice espacial incremental ~608× mais rápido) e verificação Playwright + Axe WCAG 2.2 AA em builds normal e estático descritos no [relatório técnico V0.3.0](docs/v03/TECHNICAL_REPORT.md).

## V0.3.1 — Section Engine

- Núcleo independente de perfis paramétricos, validação de contornos e vazios, propriedades geométricas com método individual, biblioteca e editor local.
- Atribuição e orientação por ocorrência, edição compartilhada, Undo/Redo, extrusão instanciada e inspeção de perfis IFC compatíveis.
- Catálogo inicial IPE e biblioteca pessoal paramétrica. Limites de interpretação IFC, propriedades indisponíveis e critérios verificados estão no [relatório técnico](docs/v031/TECHNICAL_REPORT.md) e na [Section Engine](docs/SECTION_ENGINE.md).

## V0.3.2 — Custom Sections

- Importação DXF ASCII, unidades explícitas, normalização de planos, contornos, vazios e revisão de gaps.
- Assistente local com inspeção de camadas e entidades, propriedades da Section Engine, biblioteca pessoal, seções atribuíveis e geometria física.
- Compatibilidade, limites, demonstrações e evidências em [Custom Section Engine](docs/CUSTOM_SECTION_ENGINE.md) e [relatório V0.3.2](docs/v032/TECHNICAL_REPORT.md).

## V0.3.3 — Material Engine

Bibliotecas, constituição, propriedades elásticas, resistências, densidade, materiais personalizados e atribuição.

## V0.3.4 — Loads & Supports

Apoios, graus de liberdade, liberações, cargas pontuais e distribuídas, momentos, casos e combinações.

## V0.3.5 — Dual View System

Integração completa de vistas, geometria de seções, estilos, seleção sincronizada, visualização simultânea e inspeção.

## V0.4.0 — Structural Validation Engine

Conectividade, componentes isolados, duplicatas, integridade de propriedades, investigação de estabilidade e mecanismos.

## V0.5.0 — Structural Solver

Avaliar engines, validar o contrato e integrar análise elástica linear 3D inicial de reticulados. [Estratégias de integração](docs/AKS_SOLVER_ARCHITECTURE.md).

## V0.6.0 — Structural Results

Reações, deslocamentos, esforços normais, cortantes, momentos fletores, torção, deformada e diagramas interativos.

## V0.7.0 — Surface & FEM Analysis

Discretização e modelagem de placas, cascas e outros elementos de superfície.

## V0.8.0 — Structural Interoperability

Exportações, relatórios, intercâmbio analítico e integrações externas.

## V0.9.0 — Validation & Benchmarking

Homologação ampliada com soluções analíticas, bibliografia, casos reproduzíveis e solvers independentes.

## V1.0.0 — Structural Analysis

Primeira versão estável, com escopo computacional validado, resultados reproduzíveis e limitações documentadas.

A validação matemática acompanha cada etapa que introduz cálculo. A V0.9.0 amplia a cobertura e a homologação.
