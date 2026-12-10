# AKS V0.3.5 — Release Assessment (Phase C)

- **Versão avaliada:** `V0.3.5 — Dual View System` (`aks@0.3.5`)
- **Branch de entrega:** `feat/dual-view-system` (baseada em `feat/loads-supports` · `63892bc948e6d3773959e670f77ffab5fd5310d3`; `main` permanece em `f88320c` aguardando merge humano)
- **Parecer final de release:** **`Approved with limitations`**
- **Prontidão para solver:** **`solverReady: false`** (nenhum cálculo estrutural, reação ou estabilidade global declarado)

---

## 1. Matriz de Critérios de Aceite

| Critério | Evidência verificada | Status |
|---|---|---|
| Núcleo `StructuralProject` canônico único (`schemaVersion: 1`) | Estado visual fora de `*.aks.json` e fora de Undo/Redo | **PASS** |
| Único `WebGLRenderer` / `<canvas>` em todos os layouts | `Physical`, `Analytical`, `Overlay`, `Split H/V`, maximização sem desmontagem | **PASS** |
| Câmeras vinculadas/independentes sem drift | Oráculo Python 50 dígitos: erro `≤ 1,33e-16`, drift `0,0` em 100 ciclos | **PASS** |
| Picking preciso com DPR, escala CSS e divisor | Oráculo independente: erro NDC `0,0`, fora dos limites retorna `null` | **PASS** |
| `FIX-M05` encerrado (edição de cor sem rebuild de geometria) | `geometryRebuilds = 0`, `matrixWrites = 0` em 10.000 barras; edição real invalida | **PASS** |
| Cache gráfico de cargas (LRU + revisão imutável) | Troca aquecida `1,40 ms` p50 (meta `< 16 ms`); `bytesAfterDispose = 0` | **PASS** |
| `REV-L07` escalonamento de rótulos (incl. `FIX-DV01`) | `Auto`, `None` e `All` ordenado + limitado (`Math.max(budget, 200)`) | **PASS** |
| Selection Bridge & Discrepancy Inspector honestos | Vínculos explícitos, `axis_deviation` `6,67e-16`, `not-evaluated` preservado | **PASS** |
| Perda e restauração nativa de contexto WebGL | `WEBGL_lose_context` → `restoreContext()` aprovado (Next.js e Static) | **PASS** |
| Regressões automatizadas (`lint`, `typecheck`, unit, IFC, builds, browser) | `184/184` unit, `5/5` + `5/5` IFC, 2 builds, `11/11` browser suites + 0 Axe | **PASS** |
| Primeira ativação fria `10k` `< 50 ms` & Split `≥ 30 FPS` | Fria `66,30 ms` p50; Split `420,60 ms` sob SwiftShader (`7,00 ms` CPU) | **LIMITATION (`REV-DV03`)** |
| Hardware físico (GPU dedicada + tablet real) | Validado em SwiftShader + emulação touch Playwright | **LIMITATION (`REV-DV08`)** |

---

## 2. Limitações Formais da Release

1. **`REV-DV03` (Medium):** A primeira exibição fria de gravidade em `10.000` barras (`290.000` segmentos) permanece síncrona na thread principal (`66,30 ms` p50), e o benchmark de FPS em Split foi coletado sob ANGLE SwiftShader (`420,60 ms` intervalo / `7,00 ms` CPU por passe), exigindo medição em GPU dedicada.
2. **`REV-DV06` (Low):** Tampas técnicas de seção operam apenas com planos de corte compartilhados entre panes.
3. **`REV-DV07` (Low):** Divergência angular compara apenas o eixo longitudinal declarado; eixos transversais IFC sem evidência ficam em `not-evaluated`.
4. **`REV-DV08` (Low):** Validação em tablet físico e GPU dedicada permanece pendente.
5. **Dependência de integração Git:** `feat/dual-view-system` parte da revisão verificada `63892bc` (`feat/loads-supports`), que ainda não foi integrada à `main` (`f88320c`). O merge na `main` deve preservar a ordem (`feat/loads-supports` → `feat/dual-view-system`, ou integração conjunta aprovada pelo responsável).

---

## 3. Escopo de Uso & Aviso Técnico

O AKS `V0.3.5` é aprovado como **ambiente de autoria, inspeção e visualização coordenada físico–analítica** com as limitações acima registradas. **Não possui certificação ou validação para cálculo estrutural, verificação de estabilidade global ou dimensionamento normativo profissional.**
