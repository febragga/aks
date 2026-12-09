# AKS V0.3.4 — Plano de Implementação em Etapas (Phase B — Codex)

- **Branch de trabalho:** `feat/loads-supports` (base `f88320c` + docs Phase A)
- **Princípio de execução:** Fatiamento vertical limpo, começando obrigatoriamente pelo **Gate de Correções da V0.3.3** antes de introduzir o núcleo da V0.3.4. Todos os módulos matemáticos permanecem 100% independentes de React, Zustand, Three.js e `web-ifc`.

---

## Ordem obrigatória de implementação

### Fase 0 — Gate de Correções da V0.3.3 (Obrigatório antes da V0.3.4)
1. **`FIX-M01` (`member.ts`, `query.ts`):** Compor `section.placement?.rotationRad` → reflexão → `occurrence.sectionRotationRad` em `evaluateMemberStiffness` + alinhamento de `GAy`/`GAz`.
2. **`FIX-M02` (`ifc-material.ts`, `engine.ts`, `commands.ts`, `material-library.tsx`):** Implementar a política de 3 níveis de [`V034_V033_CORRECTION_GATE.md`](V034_V033_CORRECTION_GATE.md#2-política-explícita-de-evidência-confirmação-e-idealização-para-fix-m02) (bloqueio de madeira/alvenaria/compósitos; normalização de categorias metálicas/concreto reais IFC4; preservação + `unconfirmed-constitutive-model` + confirmação explícita pelo usuário para IFC2x3 sem `Category`).
3. **`FIX-M03` (`physical-sections-layer.ts`):** Respeitar `material.appearance.colorHex`.
4. **`FIX-M04` (`member.ts`):** Normalizar ruído `|eiyzNm2| <= 1e-12 * max(|eiy|, |eiz|)` para `0`.
5. **`FIX-M06` (`engine.ts`):** Suportar `(E, K)` e `(K, ν)`, fórmula escalada de $K$ em `(E, G)`, e status inequívoco para discrepâncias de aviso (`0,5% < δ ≤ 5%`).
6. **`FIX-M07` (`catalog.ts`, `units.ts`, `material-library.tsx`, `material-properties.tsx`):** Corrigir citações do `ASTM A36`, adicionar definições verificadas do catálogo (ABNT NBR 6118:2023 C25/C30/C40, NBR 8800:2024 A572 Gr.50, NBR 7480:2024 CA-50/CA-60, alumínio EN 1999-1-1, e madeira NBR 7190-1:2022 / alvenaria NBR 16868-1:2020 como não-isotrópicas bloqueadas p/ solver), agrupar editor, marcar $f_c/f_y$ no gráfico linear, corrigir clipping 768/375 px e adicionar `t/m³`, `1/°C`, `ksi`, `psi` em `units.ts`.
7. **`FIX-M08` & `FIX-M09` (`ifc-adapter.ts`, `serialization.ts`):** Diagnóstico `info` para material físico sem material analítico + enums fechados em `materialSchema`.
8. **`FIX-M05` (Formalmente adiado p/ `V0.3.5`):** Documentar em `MATERIAL_BENCHMARKS.md` e isolar a nova camada 3D da V0.3.4 fora de `physicalLayer`.
9. **Verificação de saída da Fase 0:** Executar `lint`, `typecheck`, `npm test`, `test:ifc-reference` e `test:materials:browser` — confirmar todos verdes antes de avançar. *(Não promover `V0.3.3` a aprovada sem evidência registrada e revisão Phase C.)*

---

### Fase 1 — Contrato de Dados, Serialização e `StructuralChangeSet`
- Estender [`aks/src/lib/aks/structural/model.ts`](../../aks/src/lib/aks/structural/model.ts) de forma estritamente aditiva (`schemaVersion: 1`) conforme [`V034_LOADS_DATA_CONTRACT.md`](V034_LOADS_DATA_CONTRACT.md).
- Estender [`aks/src/lib/aks/structural/transactions.ts`](../../aks/src/lib/aks/structural/transactions.ts) com `Added`/`Removed`/`Updated` para `supports`, `releases`, `loadCases`, `loads`, `combinations` + inversão completa para Undo/Redo.
- Estender [`aks/src/lib/aks/structural/serialization.ts`](../../aks/src/lib/aks/structural/serialization.ts) garantindo retrocompatibilidade total com fixtures `V0.2.0`–`V0.3.3` e rejeição de domínios inválidos (rigidez $\le 0$, fatores não finitos, posições fora de ordem).

---

### Fase 2 — Núcleo Matemático de Cargas, Apoios, Offsets, Peso Próprio e Térmica
Criar diretório dedicado `aks/src/lib/aks/structural/loads/`:
- `types.ts`: presets de apoio/liberação, unidades de entrada/exibição (`N, kN, N·m, kN·m, N/m, kN/m, N/m, kN/m, K, °C`), códigos de diagnóstico.
- `units.ts`: conversões SI puras (incluindo escala de intervalo para `ΔT` em `°C`/`K`/`°F` sem offset!).
- `span.ts`: `resolveMemberSpan` (decomposição axial vs transversal de `endOffsetsM`, validação de vão livre e bloqueio de offsets excêntricos).
- `transforms.ts`: `reflectAxialVectorAcrossPlane`, transformação polar vs axial em `mirror-entities` e `rotate-entities`, projeção de comprimento `kappaProj` com guarda $\kappa \le 10^{-8}$.
- `self-weight.ts`: avaliação declarativa de `SelfWeightAction` (`q = ρ·A·g·fator`), geração determinística `derived:sw:${actionId}:${memberId}`, detecção de duplicação intra-caso e inter-casos em combinações.
- `thermal.ts`: avaliação de deformação axial livre $\varepsilon_0 = \alpha_T \Delta T_0$ e curvaturas livres $(\kappa_y, \kappa_z)$ com dimensões efetivas da seção $(h_y, h_z)$ na orientação efetiva.
- `statics.ts`: cálculo analítico exato de resultante estática global $(\vec{F}_{\text{res}}, \vec{M}_{O,\text{res}})$ por carga, por `LoadCase` e por `LoadCombination` (superposição linear) — **zero matriz de rigidez ou forças nodais equivalentes**.
- `validation.ts`: validação integral de apoios, liberações (incluindo detecção de mecanismo local óbvio), casos, cargas e combinações, integrada em `query.ts`.

---

### Fase 3 — Comandos Transacionais, Políticas de Transformação e Consultas
- Estender [`aks/src/lib/aks/structural/commands.ts`](../../aks/src/lib/aks/structural/commands.ts) com os comandos de autoria (`set-support`, `remove-support`, `set-member-release`, `remove-member-release`, `create/update/delete-load-case`, `create/update/delete-load`, `create/update/delete-load-combination`, edição em lote).
- Atualizar políticas de `move-entities`, `rotate-entities`, `mirror-entities` (polar vs axial!), `copy-entities`, `array-entities`, `split-member`, `merge-nodes` e `delete-entities` conforme [`V034_COORDINATE_CONVENTIONS.md`](V034_COORDINATE_CONVENTIONS.md#5-política-de-transformação-de-ações-apoios-e-liberações-por-comando-de-modelagem).
- Expor consultas memoizadas em [`aks/src/lib/aks/structural/query.ts`](../../aks/src/lib/aks/structural/query.ts) (`getNodeSupport`, `getMemberReleases`, `getCaseLoads`, `getDerivedSelfWeight`, `getLoadCaseStatics`, `getCombinationStatics`, etc.).

---

### Fase 4 — Ampliação do Adaptador IFC (`ifc-adapter.ts` & `properties.ts`)
- Implementar `convertInterval` para diferenças de temperatura (`DEGREE_CELSIUS` sem offset $+273{,}15$).
- Ampliar `ifc-adapter.ts` para `IfcStructuralCurveAction`, `IfcStructuralLinearAction`, `IfcStructuralLoadLinearForce`, `IfcStructuralLoadTemperature`, `IfcStructuralLoadConfiguration` (2 pontos), `IfcStructuralLoadGroup` (`LOAD_CASE` em IFC2x3 e `LOAD_COMBINATION`), `IfcRelAssignsToGroupByFactor` (IFC4/4.3), `IfcStructuralLoadCase.SelfWeightCoefficients`, `LOCAL_COORDS`, `PROJECTED_LENGTH` (com guarda de ambiguidade), e `IfcStructuralLoadSingleForce` com componentes parciais.
- Preservar integralmente `{ type: "unknown" }` e `model.retained` para qualquer entidade não suportada ou incompleta.

---

### Fase 5 — Camada 3D Independente, UI/UX, Command Bar e i18n (`PT-BR`, `EN`, `FR`)
- Criar `aks/src/features/viewer/scene/loads-supports-layer.ts` em `useMemo` independente de `physicalLayer` (símbolos de apoios por preset/DOFs/frame, liberações em extremidades, setas de força, duplas setas de momento, polígonos trapezoidais, indicadores térmicos, preview, escala de símbolos e picking).
- Criar componentes UI em `aks/src/features/viewer/components/`: `loads-supports-panel.tsx`, `load-case-manager.tsx`, `load-combination-manager.tsx`, `self-weight-inspector.tsx`, `loads-copy.ts` (`PT-BR`, `EN`, `FR`).
- Integrar com `structural-workspace.ts`, `structural-project.tsx`, `viewer.tsx` e `command-bar.ts`.

---

### Fase 6 — Testes Independentes, Benchmarks, Playwright/Axe e Documentação
- Criar `aks/tests/loads-supports.test.mjs`, `aks/tests/ifc-loads-supports.test.mjs`, `aks/scripts/verify-loads-supports.mjs` e `aks/scripts/benchmark-loads-supports.mjs`.
- Criar documentação operacional da versão (`docs/LOADS_AND_SUPPORTS.md`, `docs/IFC_LOADS_INTERPRETATION.md`, `docs/v034/TECHNICAL_REPORT.md`, `docs/v034/V034_GEMINI_REVIEW_HANDOFF.md`) e atualizar `aks/package.json` (`0.3.4`), `HANDOFF.md`, `ROADMAP.md` (`V0.3.4` em `pending-review`, mantendo as 19 etapas).
