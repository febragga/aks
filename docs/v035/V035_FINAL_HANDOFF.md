# AKS V0.3.5 — Final Handoff to V0.4.0 (Phase C)

- **Versão concluída:** `V0.3.5 — Dual View System` (`aks@0.3.5`) — **`Approved with limitations`** (`solverReady: false`)
- **Branch publicada:** `feat/dual-view-system` (originada de `feat/loads-supports` · `63892bc948e6d3773959e670f77ffab5fd5310d3`; `main` permanece em `f88320c` aguardando revisão/merge humano)
- **Próxima etapa:** **`V0.4.0 — Structural Validation Engine`**

---

## 1. Estado Entregue ao Fim da V0.3.5

1. **Multi-Viewport & Dual View consolidados:** `WebGLRenderer` e `<canvas>` únicos, modos `Physical`, `Analytical`, `Overlay`, `Split H/V`, maximização/restauração, câmeras vinculadas ou independentes (drift zero verificado), seleção cruzada por identidade explícita, clipping por pane, e estado visual isolado de `StructuralProject` (`schemaVersion: 1`) e Undo/Redo.
2. **`FIX-M05` encerrado:** prismas instanciados com `GeometryResourceRegistry` e `instanceColor` incremental (`0` reconstruções de geometria e `0` escritas de matriz em edição de cor de material compartilhado em `10.000` barras).
3. **Cache de Cargas & Rótulos:** troca aquecida de caso em `1,40 ms` p50 em `10.000` barras (`LoadGraphicsCache` LRU + invalidação por revisão imutável) e layout de rótulos com modo `"all"` ordenado e limitado (`FIX-DV01`).
4. **Correções locais Phase C (`FIX-DV01`, `FIX-DV02`, `FIX-DV04`, `FIX-DV05`):** todas verificadas com `184/184` testes unitários, `5/5` + `5/5` referências IFC, builds Next.js e estático, e `11/11` suítes Playwright + Axe (`0` erros, `0` violações).
5. **Roadmap sincronizada:** [ROADMAP.md](../../ROADMAP.md) e [aks/src/lib/aks/roadmap.ts](../../aks/src/lib/aks/roadmap.ts) atualizados com `V0.3.5` em `implemented`, preservando os `19` marcos e mantendo `V0.7.1`–`V0.7.4` como `planned`.

---

## 2. Preparação Arquitetônica Entregue para a `V0.4.0 — Structural Validation Engine`

Os sete documentos preliminares obrigatórios para o início da `V0.4.0` já estão disponíveis em `docs/v040/`:

1. [V040_PRELIMINARY_ARCHITECTURE.md](../v040/V040_PRELIMINARY_ARCHITECTURE.md) — Fronteira pura da engine de validação, camadas de regras, separação de `Discrepancy Inspector` e não-execução de solver.
2. [V040_VALIDATION_DATA_CONTRACT_DRAFT.md](../v040/V040_VALIDATION_DATA_CONTRACT_DRAFT.md) — Contrato rascunho de `ValidationReport`, códigos, severidades, evidências, perfis de análise e bloqueio `solverReady`.
3. [V040_TOPOLOGY_VALIDATION_PLAN.md](../v040/V040_TOPOLOGY_VALIDATION_PLAN.md) — Plano de validação de conectividade, nós órfãos/coincidentes, barras degeneradas/duplicadas/cruzamentos sem nó, componentes conexos e offsets.
4. [V040_KINEMATIC_VALIDATION_RESEARCH.md](../v040/V040_KINEMATIC_VALIDATION_RESEARCH.md) — Pesquisa rigorosa sobre estabilidade cinemática, graus de liberdade 3D (`6n`), apoios, liberações, mecanismos locais/globais e limites de contagem sem fatoração matricial.
5. [V040_SOLVER_READINESS_SPECIFICATION.md](../v040/V040_SOLVER_READINESS_SPECIFICATION.md) — Regras explícitas de prontidão por tipo de análise (estática linear 3D, axial, flexão, torção, peso próprio, térmica) mantendo `solverReady: false` até a `V0.5.0`.
6. [V040_VALIDATION_UI_RESEARCH.md](../v040/V040_VALIDATION_UI_RESEARCH.md) — Pesquisa de UX para painel de validação, navegação direta para entidade na Dual View e destaque visual sem mutação estrutural.
7. [V040_DEPENDENCY_MATRIX.md](../v040/V040_DEPENDENCY_MATRIX.md) — Matriz de dependências consumidas de `V0.2.0`–`V0.3.5` e contratos fornecidos para `V0.5.0`–`V1.0.0`.

---

## 3. Ações Recomendadas para o Responsável Humano & Próxima Fase

1. **Revisão e merge humano no GitHub:** integrar `feat/loads-supports` (`63892bc`) e `feat/dual-view-system` na `main` na sequência correta (nenhum merge automático foi realizado).
2. **Deploy em produção:** o site `https://aks.fernandobragaportfolio.com.br/` somente refletirá a `V0.3.5` após merge na branch de produção / deploy autorizado no Vercel.
3. **Início da `V0.4.0` (Phase A):** partir dos 7 documentos em `docs/v040/` sobre a base revisada da `V0.3.5`, mantendo a separação estrita entre validação pré-cálculo (`V0.4.0`) e execução de solver (`V0.5.0`).
4. **Pendências de hardware/performance (`REV-DV03`, `REV-DV08`):** agendar medição em GPU dedicada e tablet físico real quando disponível.
