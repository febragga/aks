# AKS V0.3.5 — Independent Benchmark & Performance Review (Phase C)

- **Ambiente de reprodução independente:** Windows 11 Home Single Language · Intel Core 7 240H (16 threads) · 16 GiB RAM · Node `v22.14.0` · Chromium `159.0.8154.59` / Edge `158.0.4370.61` · ANGLE SwiftShader · `1440×900` · DPR `1`.
- **Metodologia:** 3 aquecimentos + 15 repetições medidas (percentis nearest-rank `p50` e `p95`) nas escalas de **`100`**, **`1.000`** e **`10.000`** barras.

---

## 1. Comparativo V0.3.4 vs V0.3.5 (Troca de Caso de Carga no Navegador)

| Escala (barras) | Segmentos (gravidade / dist.) | V0.3.4 reprodução local p50 / p95 | V0.3.5 aquecido p50 / p95 | Ganho (aquecido) | V0.3.5 gravidade fria p50 / p95 |
|---:|---:|---:|---:|---:|---:|
| `100` | `2.900` / `725` | `4,00` / `5,00 ms` | **`1,20` / `1,50 ms`** | `3,3×` | `2,70` / `4,10 ms` |
| `1.000` | `29.000` / `7.250` | `9,10` / `12,20 ms` | **`1,20` / `1,70 ms`** | `7,6×` | `10,50` / `12,70 ms` |
| `10.000` | `290.000` / `72.500` | `62,70` / `96,70 ms` *(Phase C V0.3.4: `147,25 ms`)* | **`1,40` / `1,90 ms`** | **`44,8×`** *(~`105×` vs `147,25 ms`)* | `66,30` / `118,80 ms` |

- **Meta `< 16 ms` na troca aquecida em 10.000 barras:** **SUPERADA (`1,40 ms` p50, `1,90 ms` p95)**.
- **Meta `< 50 ms` na primeira ativação fria de gravidade em 10.000 barras:** **NÃO ATINGIDA (`66,30 ms` p50, `118,80 ms` p95)** — registrada como limitação **`REV-DV03`**. O custo advém da avaliação síncrona de vãos/peso próprio e geração de `290.000` segmentos na thread principal. O caso distribuído menor (`72.500` segmentos) levou `16,00 ms` na primeira visita.

---

## 2. Benchmark CPU Independente (Phase C vs Phase B — `10.000` Barras)

| Operação (`10.000` barras) | Phase B (`dual-view-cpu.json`) p50 | Reprodução Phase C (`benchmark:dual-view`) p50 / p95 | Invariantes / Notas |
|---|---:|---:|---|
| Edição de cor compartilhada (`colorEdit`) | `6,32 ms` | `15,14 ms` / `21,95 ms` | **`geometryRebuilds = 0`**, **`matrixWrites = 0`** (`FIX-M05` confirmado) |
| Seleção (`selection`) | `0,0012 ms` | `0,0036 ms` | $O(1)$ por identidade |
| Hover raycast em prismas (`hoverPrismRaycast`) | `0,70 ms` | `3,09 ms` | Sem alocação de geometria |
| Cache de cargas aquecido (`loadWarmBuffers`) | `0,0009 ms` | `0,0024 ms` | Retorno imediato por referência |
| Cache de cargas frio — buffers (`loadColdBuffers`) | `19,31 ms` | `34,22 ms` | Geração síncrona `Float32Array` |
| Cache de cargas frio — gravidade (`loadColdGravity`) | `20,70 ms` | `38,20 ms` | Avaliação + buffers (`290.000` segs) |
| Layout de rótulos `Auto` (`labelAuto`) | `1,09 ms` | `1,97 ms` | $O(n \log n)$ com budget fixo |
| Memória estimada cache (`2` casos `10k`) | `13.384.444 B` | `13.384.444 B` (`12,76 MiB`) | Determinístico e limitado por LRU |
| `dispose()` | `0,014 ms` | `0,024 ms` | Zera bytes estimados |

*(Nota: a variação absoluta de tempo CPU entre as rodadas Phase B e Phase C reflete carga térmica/concorrência do host Windows; as ordens de grandeza, complexidade linear e os contadores determinísticos de `0` rebuilds/`0` escritas de matriz/`13.384.444 B` coincidem integralmente.)*

---

## 3. Navegação Interativa (Overlay & Split View sob ANGLE SwiftShader)

| Escala | Modo | Intervalo mediano (`frameMs` p50) | CPU dentro do passe (`cpuMs` p50) | Draw Calls | Triângulos | Geometrias / Texturas |
|---:|---|---:|---:|---:|---:|---:|
| `100` | Split Orbit | `38,90 ms` | `1,30 ms` | `17` | `7.464` | `13` / `1` |
| `1.000` | Split Orbit | `72,90 ms` | `2,60 ms` | `17` | `39.864` | `13` / `1` |
| `10.000` | Overlay Orbit | `407,80 ms` | `6,70 ms` | `12` | `361.932` | `13` / `1` |
| `10.000` | Split Orbit | `420,60 ms` | `7,00 ms` | `17` | `363.864` | `13` / `1` |
| `10.000` | Split Pan | `416,10 ms` | `6,90 ms` | `17` | `363.864` | `13` / `1` |

### Interpretação Técnica
- O custo de JavaScript/CPU por quadro em `10.000` barras no Split View é baixo (**`7,00 ms` p50**, dentro de um orçamento de 60 Hz) e os draw calls permanecem constantes em **`17`** de `100` até `10.000` barras (instancing efetivo).
- O gargalo de `~420 ms` de intervalo de quadro é atribuível à rasterização por CPU do **ANGLE SwiftShader** sobre `363.864` triângulos + `290.000` segmentos de linha em dois viewports. Como não houve medição em GPU de hardware dedicada, o requisito de `≥ 30 FPS` em `10.000` barras permanece **não comprovado em hardware físico** (`REV-DV03` / `REV-DV08`).
