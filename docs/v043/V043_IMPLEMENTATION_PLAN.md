# AKS V0.4.3 — Implementation Plan (`Load Transfer Engine`)

- **Branch:** `feat/load-transfer-engine` (base `61829e1`)
- **Escopo:** Entregáveis `LTR-01` a `LTR-15`, mantendo `meshReady: false`, `numericalStabilityVerified: false`, `solverReady: false`.

---

## 1. Arquitetura de Módulos (`aks/src/lib/aks/structural/load-transfer/`)

| Módulo | Responsabilidade | Entregáveis |
|---|---|---|
| `contracts.ts` | Contratos tipados de resultados derivados, regiões tributárias, cargas equivalentes em barras, descritores FEM, conservação, proveniência e diagnósticos | `LTR-01`, `LTR-10`, `LTR-11`, `LTR-12`, `LTR-13` |
| `tolerances.ts` | Política numérica centralizada em SI (tolerâncias absolutas/relativas geométricas, de área, força e momento conscientes de escala) | Seção 7, `LTR-13` |
| `polygon2d.ts` | Decomposição triangular (ear-clipping com pontes de furos), clipping polígono–polígono, subtração de aberturas, clipping de segmentos contra domínio líquido e quadratura exata de grau 2 (área, força e momento para pressão constante e linear) | `LTR-02`, `LTR-03`, `LTR-04`, `LTR-07` |
| `surface-loads.ts` | Avaliação de cargas uniformes, regionais, lineares variáveis, lineares (`surface-line`), pontuais (`surface-point`) e peso próprio de superfícies (homogêneas e multicamadas) com base de área (`actual-surface` / `projected-horizontal`) | `LTR-02`–`LTR-06` |
| `supports.ts` | Resolução de barras de apoio elegíveis a partir de `surface.connections` confirmadas, projeção em coordenadas locais 2D da superfície, intervalos e excentricidades | `LTR-07`–`LTR-10` |
| `tributary.ts` | Partição tributária unidirecional (faixas ortogonais à direção de vão + detecção de balanços/áreas não atribuídas) e partição tributária bidirecional aproximada a 45° para painéis retangulares com 4 apoios perimetrais | `LTR-07`, `LTR-08`, `LTR-09` |
| `strategies.ts` | Execução das estratégias `one-way`, `two-way-tributary`, `direct`, `fem-surface` e `recommended` (com hipóteses explícitas) e geração de distribuições lineares por trechos exatas por vértice de polígono / equilíbrio estático de alavanca | `LTR-04`, `LTR-05`, `LTR-08`, `LTR-09`, `LTR-10` |
| `member-projection.ts` | Conversão dos segmentos projetados em `EquivalentMemberLoad` canônicos (compatíveis com V0.3.4, respeitando orientação invertida de barra, intervalos locais e proveniência) | `LTR-10` |
| `fem-projection.ts` | Construção de `FemLoadDescriptor` independentes de malha (`pressure`, `regional-pressure`, `line`, `point`, `self-weight`), contrato de projeção futura `fe = ∫ Nᵀp dΩ` e exclusividade mútua com cargas equivalentes em barras | `LTR-11`, `LTR-14` |
| `conservation.ts` | Verificador independente de equilíbrio vetorial de forças e momentos (Neumaier sobre origem comum), conservação de área tributária, detecção de sobreposição e classificação formal | `LTR-13` |
| `provenance.ts` | Identidades determinísticas via `stableHash` e grafo de dependências (`LoadDependencyGraph`) com invalidação granular | `LTR-12` |
| `engine.ts` | Orquestrador `LoadTransferEngine` com cache incremental por fingerprint de superfície, cancelamento cooperativo (`AbortSignal`), progresso, proteção contra stale async e detecção de dupla contagem | `LTR-12`, `LTR-14`, Seção 9 |
| `index.ts` | Facade pública limpa do domínio `load-transfer` | Todos |

---

## 2. Integrações no Core Existente

1. **`model.ts` & `serialization.ts`:** Evolução aditiva de `schemaVersion: 1`:
   - `StructuralLoad`: `active?: boolean`, `transfer?: SurfaceLoadTransferConfig`.
   - `StructuralLoadAction`: extensão de `surface` (`areaBasis`, `regionLocal`, `variation`), novas variantes `surface-line` e `surface-point`, e escopos de superfície em `self-weight` (`all-surfaces`, `surfaces`, `all-structural`).
   - `SurfaceSection`: suporte opcional a `family: "multilayer"` com `layers`.
2. **`loads/commands.ts` & `loads/query.ts`:** Autoria transacional (Undo/Redo) para cargas superficiais (`surface`, `surface-line`, `surface-point`, peso próprio de superfície), validação de entrada e proteção contra duplicação de peso próprio em superfícies e barras.
3. **`validation/rules/load-transfer.ts`, `validation/engine.ts`, `validation/readiness.ts`, `validation/types.ts`:**
   - 8 novas regras modulares `LTR-001`–`LTR-008` (total **75 regras**).
   - Novos gates no `ValidationReadiness`: `surfaceLoadsValid`, `loadTransferEvaluated`, `loadTransferConservationVerified`, `loadTransferResolved`, `loadProjectionDescriptorsValid`, e `loadTransferReady` calculado de forma honesta (`solverReady: false` preservado).
4. **`features/viewer/` (`LTR-15`):**
   - `state/load-transfer-display.ts` (estado visual separado para 8 camadas independentes).
   - `scene/load-transfer-layer.ts` (renderização 3D de regiões carregadas, áreas tributárias, direções de vão, barras receptoras, cargas equivalentes derivadas, regiões não atribuídas e setas de carga).
   - `components/load-transfer-panel.tsx` + `load-transfer-copy.ts` (`PT-BR`, `EN`, `FR`), integrados ao Inspector (superfície + cargas recebidas somente leitura na barra) e ao workspace do viewer.

---

## 3. Plano de Verificação e Benchmarks

1. **Corpus analítico independente (`aks/tests/load-transfer.test.mjs`):** Casos obrigatórios **A–F** + todos os 26 cenários adicionais (superfícies inclinadas `actual`/`projected`, múltiplos casos, barras invertidas, modelos rotacionados, grandes coordenadas IFC, cargas pontuais/lineares/variáveis, apoios internos/ausentes, balanços não suportados, polígonos côncavos/malformados, regiões sobrepostas, aberturas cortando regiões, densidade/espessura inválidas, IFC não suportado, prevenção de duplicidade, regeneração idempotente, edição/exclusão de origem, Undo/Redo, serialização/migração legada, exclusividade FEM/barra, falha de conservação de momento com força conservada).
2. **Oráculo numérico independente Python (`50` dígitos):** validação independente de todos os casos A–F e momentos 3D.
3. **Benchmarks (`aks/scripts/benchmark-load-transfer.mjs`):** `10`, `100` e `1.000` superfícies analíticas (mediana, p95, memória, segmentos gerados, regiões não atribuídas, recomputação incremental, resíduos de conservação e cancelamento cooperativo).
4. **Automação de navegador (`aks/scripts/verify-load-transfer.mjs`):** Playwright + Axe WCAG 2.2 AA em builds Next.js e estático (`GEOGEN_STATIC_EXPORT=1`) + regressão completa de todas as suítes existentes.
