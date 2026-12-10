# AKS V0.3.5 — Fix List & Resolution Matrix (Phase C)

- **Branch:** `feat/dual-view-system`
- **Política aplicada:** Correções locais de baixo risco e impacto verificável aplicadas diretamente na Phase C com regressão completa; limitações arquiteturais/hardware formalmente documentadas sem ampliação de escopo.

---

## 1. Correções Aplicadas e Verificadas na Phase C

| Fix ID | Achado | Severidade | Arquivo(s) alterado(s) | Verificação executada | Status |
|---|---|---|---|---|---|
| **`FIX-DV01`** | `REV-DV01` | Medium | `aks/src/features/viewer/scene/label-layout.ts`, `aks/tests/label-layout.test.mjs` | `npm test` (`184/184`, incluindo teste dedicado com 500 rótulos em modo `"all"` validando ordenação por prioridade e teto `Math.max(budget, 200)`). | **Closed** |
| **`FIX-DV02`** | `REV-DV02` | Medium | `aks/src/features/viewer/scene/viewport.tsx` | `distinctColors` estendido para considerar divergência de `layers.selection` entre panes; `npm run typecheck`, `npm run lint`, `test:dual-view:browser` e `test:rendering:browser` aprovados. | **Closed** |
| **`FIX-DV04`** | `REV-DV04` | Medium | `aks/app/globals.css` | Regra `.gg-viewport:has(.akg-selection-bar) .aks-pane-bar { inset-block-end: 184px; }`; validada em build Next.js + nova captura `docs/v035/evidence/desktop-ifc-material-mismatch.png` com 0 violações Axe. | **Closed** |
| **`FIX-DV05`** | `REV-DV05` | Low | `aks/app/globals.css` | `.aks-dual-fields > label` em grade vertical (`display: grid; gap: 4px;`) preservando checkboxes em flex; validada visualmente em `docs/v035/evidence/touch-fr-light.png` (`375×812`, `0px` overflow, `0` violações Axe). | **Closed** |

---

## 2. Itens Deferidos / Limitações Documentadas (Pós-V0.3.5)

| Achado | Severidade | Alvo sugerido | Justificativa técnica |
|---|---|---|---|
| **`REV-DV03`** | Medium | Pós-V0.3.5 / Hardware bench | Troca aquecida já atinge `1,40 ms` p50 (11× melhor que a meta `< 16 ms`). Reduzir a construção fria de `290.000` segmentos (`66,30 ms` → `< 50 ms`) exigiria off-thread worker para buffers de carga; medição de FPS real exige GPU dedicada física. |
| **`REV-DV06`** | Low | Pós-V0.3.5 | Tampas de seção independentes por pane exigem stencil passes dedicados por viewport; o recorte geométrico e picking independentes já operam sem vazamento. |
| **`REV-DV07`** | Low | `V0.4.0` / `V0.8.0` | Comparação de eixos transversais IFC requer extração padronizada de referenciais locais físicos/analíticos completos; manter `not-evaluated` preserva honestidade estrutural. |
| **`REV-DV08`** | Low | `V0.9.0` (Homologação) | Testes em tablet físico e GPU dedicada dependem de dispositivo físico fora do ambiente automatizado atual. |

---

## 3. Verificação do Encerramento de `FIX-M05` (Herdado da V0.3.3)

| Item | Origem | Status V0.3.5 | Evidência |
|---|---|---|---|
| **`FIX-M05`** | V0.3.3 (`V033_REVIEW.md`) | **Closed & Verified** | `geometryRebuilds === 0` e `matrixWrites === 0` em edição de cor de material compartilhado em `100 / 1.000 / 10.000` barras (CPU + oracle independente); invalidação real de seção/reflexão/topologia preservada. |
