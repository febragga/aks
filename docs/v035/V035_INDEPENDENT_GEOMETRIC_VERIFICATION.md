# AKS V0.3.5 — Independent Geometric & Mathematical Verification (Phase C)

- **Ferramentas de verificação independente:** Python `3.15.2` (aritmética decimal de **50 dígitos** via `decimal.Decimal`) + probes Node.js executando diretamente os módulos de produção TypeScript sem reutilizar o código sob teste como oráculo.
- **Artefatos de execução (fora do repositório):** `scratch/v035-node-audit.mjs`, `scratch/v035-python-oracle.py`, `scratch/v035-python-report.json`.
- **Resultado global:** Todas as invariantes geométricas, projetivas, matriciais, de cache e de discrepância passaram dentro de precisão de ponto flutuante IEEE-754 (`≤ 6,67e-16`), salvo onde observada limitação documentada.

---

## 1. Câmeras, Sincronização & Enquadramento Multi-Viewport

### 1.1 Fórmulas Verificadas (Oráculo Python 50 dígitos)
1. **Altura visível em perspectiva:** $H_{\text{vis}} = 2 d \tan\!\left(\frac{\text{FOV}}{2}\right)$, onde $d = \|\mathbf{p} - \mathbf{t}\|_2$.
2. **Projeção ortográfica equivalente:** mantendo a mesma altura espacial $H_{\text{vis}}$ no plano do alvo, os limites ortográficos respeitam `top = -bottom = H_vis / 2` e `right = -left = (H_vis / 2) \cdot \text{aspect}`.
3. **Ajuste por razão de aspecto (`fit`):** quando a caixa envolvente de largura $W$ e altura $H$ é enquadrada em pane de razão de aspecto $a = w/h$, a altura efetiva de enquadramento satisfaz $H_{\text{fit}} = \max(H, W / a)$.

### 1.2 Resultados Medidos vs Oráculo

| Verificação | Erro / Resultado | Parecer |
|---|---|---|
| Altura perspectiva (`persp_height_rel_err`) | `6,90 × 10⁻¹⁷` | **PASS** |
| Posição da câmera após sincronização (`persp_pos_max_rel_err`) | `1,12 × 10⁻¹⁶` | **PASS** |
| Drift de posição após 100 ciclos de sincronização (`persp_100_iter_pos_drift`) | **`0,0`** | **PASS** |
| Drift de altura após 100 ciclos (`persp_100_iter_height_drift`) | **`0,0`** | **PASS** |
| Altura ortográfica equivalente (`ortho_height_rel_err`) | **`0,0`** | **PASS** |
| Enquadramento `Fit` ortográfico (`fitted_ortho_rel_err`) | `6,90 × 10⁻¹⁷` | **PASS** |
| Enquadramento `Fit` perspectiva 35° (`fitted_persp35_rel_err`) | `1,33 × 10⁻¹⁶` | **PASS** |

---

## 2. Picking Multi-Viewport sob DPR, Escala CSS e Offset

Cenário testado: canvas deslocado da origem da janela com fator de escala CSS `2:1`, Split horizontal com divisor em fração arbitrária.

| Probe | Esperado | Observado | Erro | Parecer |
|---|---|---|---|---|
| Ponto no painel esquerdo (`left_slot`) | `0` | `0` | exato | **PASS** |
| Ponto exatamente sobre a fronteira do divisor (`boundary_slot`) | `1` | `1` | exato | **PASS** |
| Coordenada NDC X na fronteira direita (`boundary_ndc_x_abs_err`) | `-1,0` | `-1,0` | **`0,0`** | **PASS** |
| Ponto fora da borda direita do canvas (`outside_right_is_null`) | `null` | `null` | exato | **PASS** |

---

## 3. Planos de Corte (`visualClipping`) & Seleção Window/Crossing

1. **Normal do plano inclinado (conversão CAD Z-up → View Y-up):**
   - `plane_nx_rel_err = 3,45 × 10⁻¹⁷`
   - `plane_nz_rel_err = 3,45 × 10⁻¹⁷`
   - **Nota sobre constante do plano:** o oráculo confirmou algebricamente que `visualClipping` parametriza a constante como distância assinada ao longo da normal unitária em espaço de vista (relativa à origem do modelo), consistente com `THREE.Plane.setFromNormalAndCoplanarPoint` após mapeamento `modelPosition`.
2. **Seleção por caixa com vértices atrás da câmera:**
   - Modo Crossing (`crossing_behind_cam_true`): **`true`** (segmento cruzando o frustum capturado corretamente).
   - Modo Window (`window_behind_cam_false`): **`false`** (elemento parcialmente fora/atrás do frustum corretamente rejeitado).

---

## 4. `FIX-M05` — Extrusão Prismática, Reflexão & Integridade de Winding

Cenário testado: perfil angular assimétrico (`angle`, `b = 0,06 m`, `h = 0,10 m`, `t = 0,01 m`, `r = 0`), barra com offsets (`clearLength = 3,25 m`) e seção espelhada (`sectionReflected: true`).

| Invariante verificada | Resultado | Parecer |
|---|---|---|
| Comprimento livre calculado (`clear_length_rel_err`) | `3,25 m` (`rel_err = 0,0`) | **PASS** |
| Determinante da matriz de instância com reflexão (`det`) | **`+3,25`** (`> 0`, `rel_err = 0,0`) | **PASS** |
| Mesma instância de `BufferGeometry` após edição de cor (`same_geom_after_color_edit`) | `true` | **PASS** |
| Reconstruções de geometria em edição de cor (`zero_geom_builds_on_color_edit`) | **`0`** | **PASS** |
| Escritas em `instanceMatrix` em edição de cor (`zero_matrix_writes_on_color_edit`) | **`0`** | **PASS** |
| Escritas em `instanceColor` em edição de cor (`positive_color_writes_on_color_edit`) | `> 0` (apenas cores) | **PASS** |
| Reconstrução quando a geometria da seção realmente muda (`rebuilt_on_real_section_edit`) | `true` | **PASS** |
| Contagem de geometrias ativas após `dispose()` (`disposed_geometries_zero`) | **`0`** | **PASS** |

---

## 5. Cache Gráfico de Cargas (`LoadGraphicsCache`) & `REV-L07`

| Invariante verificada | Resultado | Parecer |
|---|---|---|
| Hit aquecido retorna mesma referência de buffers (`warmSameInstance`) | `true` | **PASS** |
| Despejo LRU remove entrada mais antiga sob teto (`lruEvictedG`) | `true` (`hits = 1`, `misses = 5`) | **PASS** |
| Mutação estrutural com reutilização de ID invalida entrada antiga (`mutatedSameIdInvalidated`) | `true` | **PASS** |
| Bytes estimados após `dispose()` (`bytesAfterDispose`) | **`0`** | **PASS** |
| Modo `"auto"` com rótulos sobrepostos (`autoCount`, `autoTopId`) | `1` (`L1`, maior prioridade) | **PASS** |
| Modo `"none"` (`noneCount`) | **`0`** | **PASS** |
| Modo `"all"` com 500 rótulos sobrepostos (pós-`FIX-DV01`) | Ordenado + limitado a `Math.max(budget, 200)` (`aks/tests/label-layout.test.mjs`) | **PASS** |

---

## 6. Selection Bridge & Discrepancy Inspector

| Caso de teste independente | Resultado observado | Erro / Critério | Parecer |
|---|---|---|---|
| Elemento físico sem associação IFC (`unassoc_no_false_link`) | Sem vínculo falso | `physical-without-analytical` (`absence`) | **PASS** |
| Elemento físico vinculado (`linked_physical_found`) | Resolvido bidirecionalmente | Identidade exata | **PASS** |
| Desvio geométrico de eixo (`0,30 m`) | `0,2999999999999998 m` | `rel_err = 6,67 × 10⁻¹⁶` (`proven-divergence`) | **PASS** |
| Offset de extremidade (`0,75 m`) | `0,75 m` | `end-offset-present` (`observation`) | **PASS** |
| Material / Seção sem evidência comparável | `not-evaluated` | Sem falso positivo nem inferência | **PASS** |
