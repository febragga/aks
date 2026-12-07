# AKS — Roadmap (`Architecture, Knowledge & Structures`)

- **Versão atual:** `V0.1.0` — Foundation & Structural Workspace
- **Responsável:** Fernando Braga
- **Repositório independente:** `https://github.com/febragga/aks`

---

## V0.1.0 — Foundation, Selective Extraction & Complementary Brand Identity (Atual)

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

## V0.2.0 — Analytical Model Interpretation & Topology Validation (Planejada)

- Interpretação geométrica e topológica de entidades `IfcStructural*` (visualização 3D de nós, eixos de barras, superfícies médias, eixos locais e apoios).
- Detecção assistida de nós próximos, membros desconectados, barras duplicadas e desalinhamentos usando o núcleo matemático BVH/proximidade preservado (sem converter colisões físicas em conexões automaticamente).
- Edição controlada de propriedades estruturais (materiais mecânicos $E, \nu, \rho$, seções transversais, apoios e liberações) com rastreamento explícito de proveniência (`IFC` vs `Autoral AKS`).
- Relatório de validação pré-cálculo (conectividade, mecanismos cinemáticos, unidades).

---

## V0.3.0 — Solver Contract, Integration & Results Model (Planejada)

- Contrato versionado `SolverInput` / `SolverOutput` independente de engine.
- Prototipação e benchmark do candidato inicial **PyNite** (comparando API Python isolada vs Pyodide/WASM vs estratégia híbrida, conforme [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md)).
- Visualização da representação **Results Model**: reações de apoio, deslocamentos, deformada escalada e diagramas de esforços ($N, V_y, V_z, M_y, M_z, T$).

---

## V0.4.0 — Load Combinations, Revision Diff & Engineering Reports (Planejada)

- Casos e combinações de carregamento (ELU / ELS).
- Comparação estrutural entre revisões IFC (reaproveitando correspondência por `GlobalId` e tolerâncias geométricas).
- Exportação de memoriais técnicos reproduzíveis (JSON / CSV / pranchas técnicas).
