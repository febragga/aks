# AKS V0.3.4 — Matriz de Dependências Arquitetônicas

> [!NOTE]
> **Consolidado na Phase A da V0.3.4:** Consulte também [`V034_AUDIT.md`](V034_AUDIT.md), [`V034_V033_CORRECTION_GATE.md`](V034_V033_CORRECTION_GATE.md), [`V034_IMPLEMENTATION_PLAN.md`](V034_IMPLEMENTATION_PLAN.md) e [`V034_CODEX_HANDOFF.md`](V034_CODEX_HANDOFF.md) para o detalhamento executável das dependências de código e do Gate da V0.3.3.

Esta matriz mapeia precisamente o que a `V0.3.4 — Loads & Supports` **consome** das versões anteriores (`V0.2.0`–`V0.3.3`) e o que **fornece** para as versões subsequentes (`V0.3.5`–`V0.8.0`), garantindo acoplamento mínimo e independência do futuro solver.

---

## 1. Dependências Upstream (o que a V0.3.4 consome)

| Módulo / Versão | Arquivos existentes | APIs / Contratos consumidos | Riscos / Pré-requisitos |
|---|---|---|---|
| **V0.2.0 — Core & Frames** | `structural/model.ts`, `structural/frame.ts`, `structural/query.ts`, `structural/serialization.ts` | `StructuralModel` (`supports`, `releases`, `loadCases`, `loads`, `combinations`), referenciais locais ortonormais dextrógiros das barras, `endOffsetsM`, `schemaVersion: 1`. | Evoluir `supports`/`releases`/`loads` de forma estritamente aditiva para não quebrar arquivos `*.aks.json` das versões `V0.2.0`–`V0.3.3`. |
| **V0.3.0 — Modeler & Transactions** | `structural/commands.ts`, `structural/transactions.ts`, `structural/history.ts`, `structural/selection.ts` | Command Bus tipado, `StructuralChangeSet` reversível (`supportsUpdated`, `loadsUpdated`, `releasesUpdated` já previstos!), multi-seleção de nós e barras, exclusão protegida de nós/barras com apoios ou cargas dependentes. | Ao mover nós (`move-entities`), revalidar cargas com `positionBasis: "absolute-m"` e atualizar automaticamente o peso próprio derivado. |
| **V0.3.1 / V0.3.2 — Section Engine** | `sections/engine.ts`, `sections/geometry.ts` | `evaluateSection(section)` → `calculated.area.value` (para peso próprio), bounding box da seção na orientação efetiva da barra (para gradientes térmicos $\Delta T_y, \Delta T_z$), `placement.rotationRad` + `sectionRotationRad`. | **Exige `FIX-M01` da V0.3.3** resolvido para consistência entre rotação intrínseca IFC e eixos locais $y, z$. |
| **V0.3.3 — Material Engine** | `materials/engine.ts`, `materials/member.ts`, `materials/query` | `evaluateMaterial(material, gravity)` → `analysis.densityKgM3`, `analysis.unitWeightNPerM3`, `analysis.thermalExpansionPerK`, `readiness.selfWeight`, `readiness.thermal`. | **Exige `FIX-M02` da V0.3.3** para que materiais IFC2x3/IFC4 reais cheguem prontos ao gerador de peso próprio e térmico; gravidade passa a ser parametrizada pelo `SelfWeightAction`. |
| **V0.2.0–V0.3.3 — IFC Adapter** | `structural/ifc-adapter.ts`, `geogen/importers/ifc/` | Entidades `IfcBoundaryNodeCondition`, `IfcStructuralLoadSingleForce`, `IfcStructuralLoadLinearForce`, `IfcStructuralLoadCase`, `IfcStructuralLoadGroup` hoje retidas em `model.retained` ou parcialmente lidas. | Interpretação IFC de cargas/apoios deve preservar unidades de origem (força, momento, força/comprimento, temperatura) sem fabricar valores ausentes. |
| **UI & Design System** | `viewer.tsx`, `structural-layer.ts`, `structural-copy.ts`, `globals.css` | Painéis laterais Base UI, `structural-layer.ts` (que já desenha marcadores simples de `supports`), tema claro/escuro Vermelho Mineral, i18n PT-BR/EN/FR, acessibilidade WCAG 2.2 AA. | Diferenciar cores de cargas/apoios da cor institucional Vermelho Mineral `#9E3B3E` e dos erros semânticos. |

---

## 2. Entregas Downstream (o que a V0.3.4 fornece às próximas versões)

| Versão futura | Contratos fornecidos pela V0.3.4 | Fronteira explícita |
|---|---|---|
| **V0.3.5 — Dual View System** | Camada visual configurável de apoios (6 DOFs), liberações (rótulas locais) e cargas por caso/combinação ativo, com filtros de visibilidade e sincronização de seleção nas vistas Físico e Analítico. | `V0.3.5` consolida a atualização incremental de buffers WebGL (incluindo `FIX-M05`) sem redefinir contratos de carga. |
| **V0.4.0 — Structural Validation Engine** | Diagnósticos pré-cálculo de cargas/apoios + modelo completo de restrições nodais, liberações locais e ações para detecção formal de hipostaticidade, mecanismos globais/locais, barras sem apoio/caminho de carga e validação de prontidão pré-solver. | A `V0.3.4` fornece diagnósticos locais/declarativos; a `V0.4.0` realiza a verificação global de estabilidade cinemática e libera o gate `solverReady`. |
| **V0.5.0 — Structural Solver** | `SolverInput` limpo contendo: matriz de restrições por nó (`6 DOFs`, rigidezes de mola), liberações locais por barra (`start`/`end`), `endOffsetsM` com `spanBasis`, casos de carga, `DerivedSelfWeightLoad`, cargas nodais/distribuídas/pontuais/térmicas e combinações lineares. | A `V0.3.4` **não** calcula forças nodais equivalentes nem condensa matrizes de rigidez; apenas garante rastreabilidade `loadId`/`derivedLoadId` para a conversão no solver. |
| **V0.6.0 — Structural Results** | Referências estáveis de `supportId`, `caseId`, `combinationId` e soma total de cargas aplicadas por caso/combinação (`totalAppliedForceGlobalN`, `totalAppliedMomentAboutOriginNm`) para checagem independente de equilíbrio estático $\sum \vec{F} + \sum \vec{R} = \vec{0}$. | Permite auditoria matemática automática de equilíbrio global em cada caso resolvido. |
| **V0.7.0 — Surface & FEM Analysis** | Reutilização de `StructuralLoadCase`, `StructuralLoadCombination`, `SelfWeightAction` (extensível a superfícies), `SupportDofCondition` e `KinematicConstraint`. | Cargas de superfície (`surface-pressure`, `line-support`) entram apenas na `V0.7.0`, herdando casos e combinações sem quebra de schema. |
| **V0.8.0 — Structural Interoperability** | Mapeamento bidirecional de casos, combinações, apoios e ações para entidades IFC (`IfcStructuralLoadGroup`, `IfcStructuralAction`, `IfcBoundaryCondition`) e relatórios técnicos rastreáveis. | Mantém proveniência `ifc-declared` vs `manual` intacta desde a `V0.3.4`. |

---

## 3. Sequência recomendada após a Phase C da V0.3.3

1. **Fechar V0.3.3 (`FIX-M01`–`FIX-M07`):** Codex aplica [`../v033/V033_FIX_LIST.md`](../v033/V033_FIX_LIST.md) → revalidação rápida → promoção da `V0.3.3` para `implemented` em `ROADMAP.md` e `aks/src/lib/aks/roadmap.ts`.
2. **Iniciar V0.3.4 — Phase A:** Consolidar os 3 documentos preliminares de `docs/v034/` em especificação completa + matriz IFC de cargas/apoios + testes de aceitação.
3. **V0.3.4 — Phase B & C:** Implementar núcleo puro de cargas/apoios + comandos + visualização 3D + UI, seguido de revisão independente Phase C com oráculos de resultante total e equilíbrio de cargas antes de avançar para `V0.3.5` e `V0.4.0`.
