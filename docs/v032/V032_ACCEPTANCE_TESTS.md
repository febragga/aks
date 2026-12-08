# AKS V0.3.2 — Independent Acceptance Tests & Fixture Specification

## 1. Princípios de teste independente

1. **Não testar a engine apenas com fixtures geradas por ela mesma:** os valores esperados de área, centroide, $I_y, I_z, I_{yz}$, inércias principais, vazios e volume prismático são calculados analiticamente a partir da geometria de referência (decomposição exata de retângulos e teoremas dos eixos paralelos/Steiner), independentemente do código avaliado.
2. **Fixtures sintéticas DXF ASCII determinísticas** geradas por helper mínimo de strings DXF STEP-like (`tests/fixtures/dxf/` ou construtor independente em `tests/dxf-sections.test.mjs`) cobrindo versões `AC1009` (R12) e `AC1021` (2007).
3. **Fixtures reais externas (planejamento de homologação adicional):** após a entrega da suíte sintética, incorporar um conjunto pequeno e livre de licença de arquivos `.dxf` efetivamente exportados pelo **Rhino 8** (esquemas `Default` e `2007 Polylines`) e pelo **AutoCAD** (2018 ASCII e R12 ASCII) para validar variações reais de cabeçalho, `LWPOLYLINE` com `bulge`, camadas e `OCS`.

---

## 2. Matriz completa de casos obrigatórios (27+ casos)

### Grupo A — Geometria válida básica e reconstrução topológica

| # | Fixture DXF | Entidades / Configuração | Resultado esperado (oráculo independente) |
|---:|---|---|---|
| **T01** | Retângulo por 4 `LINE` ordenadas | `200 × 400 mm`, `$INSUNITS=4`, centrado em `(0,0)` | Válida (`status: "partial"`), `outer.length=1`, `holes=[]`, `A = 0.08 m²`, `yc = 0`, `zc = 0`, `Iy = 1.0666666667e-3 m⁴`, `Iz = 2.6666666667e-4 m⁴`, `Iyz = 0`, `J = null`, método `"polygon"`, prisma 3D ($L = 5\text{ m}$) com volume `0.4 m³`. |
| **T02** | 4 `LINE` em ordem aleatória | Mesmo retângulo `200 × 400 mm`, ordem embaralhada `[e2, e0, e3, e1]` | Mesmas propriedades de **T01** (tolerância relativa `1e-10`), orientação externa normalizada para CCW. |
| **T03** | 4 `LINE` com sentidos invertidos | Mesmo retângulo com 2 arestas invertidas (`start ↔ end`) | Reconstrução idêntica a **T01** sem modificar coordenadas e sem reportar reparo. |
| **T04** | `LWPOLYLINE` fechada (`70=1`) | Retângulo `200 × 400 mm` com 4 vértices e flag `70=1` | Mesmas propriedades de **T01**; fechamento implícito fecha aresta `v3 → v0`. |
| **T05** | `POLYLINE` 2D + `VERTEX` + `SEQEND` (R12 `AC1009`) | Retângulo `200 × 400 mm`, flag `70=1` | Mesmas propriedades de **T01**; suporta arquivos sem `LWPOLYLINE`. |
| **T06** | Retângulo vazado (1 vazio) | Externo `200 × 400 mm` + interno `160 × 360 mm` (`LWPOLYLINE` ou `LINE`s) | `holes.length = 1` (CW), `A = 0.0224 m²`, `Iy = 4.4458666667e-4 m⁴`, `Iz = 1.4378666667e-4 m⁴`, `Iyz = 0`; prisma 3D ($L = 4\text{ m}$) com volume `0.0896 m³` e nenhum triângulo de tampa no interior do vazio. |
| **T07** | Múltiplos vazios (2 furos) | Caixa `400 × 200 mm` + 2 furos `120 × 120 mm` em `y = ±100 mm, z = 0` | `holes.length = 2` (ambos CW), `A = 0.0512 m²`, `Iy = 2.3210666667e-4 m⁴`, `Iz = 7.4410666667e-4 m⁴`, `yc = 0`, `zc = 0`. |
| **T08** | Cantoneira assimétrica L | `100 × 150 × 10 mm`, canto em `(0,0)` | `A = 0.0024 m²`, `yc = 0.02375 m`, `zc = 0.04875 m`, `Iy = 5.57625e-6 m⁴`, `Iz = 2.02625e-6 m⁴`, `Iyz = -1.96875e-6 m⁴`, `principal !== null` e `rotateSectionInertia(Iy, Iz, Iyz, -θ)` diagonaliza `Iyz = 0`. |
| **T09** | Polígono não convexo (seção C / U ou cruz) | Perfil U `80 × 200 mm`, `tw = 10 mm`, `tf = 12 mm` | Concordância com decomposição exata de 3 retângulos (erro relativo `< 1e-10`), `sectionPrism` gera volume positivo exato sem triângulos fora da concavidade. |

### Grupo B — Curvas (extensão prioritária Fase 2)

| # | Fixture DXF | Entidades / Configuração | Resultado esperado |
|---:|---|---|---|
| **T10a** | `CIRCLE` (seção circular sólida e anelar com 2 `CIRCLE`) | `D = 200 mm` (externo), `d = 160 mm` (vazio) | `approximated: true`, `method: "arc-chords"`, `maxChordDeviationM <= δ_max`, erro de área e inércia `< 0.1%` em relação a $\pi(R^2-r^2)$ e $\frac{\pi}{4}(R^4-r^4)$. |
| **T10b** | `LINE` + `ARC` (slot / perfil com cantos arredondados) | 2 `LINE` + 2 `ARC` (semicírculos), `$INSUNITS=4` | Reconstrução fechada sem gaps nos pontos de junção; `approximated: true`, `method: "arc-chords"`. |
| **T10c** | `LWPOLYLINE` com `bulge` (`42 ≠ 0`) | Retângulo com cantos arredondados (`bulge = tan(π/8)` ou semicírculo `bulge = 1`) | Área e inércias coerentes com fórmula analítica de concordância circular; `approximated: true`. |

### Grupo C — Diagnósticos topológicos, defeitos e política de reparo

| # | Fixture DXF | Defeito injetado | Comportamento obrigatório |
|---:|---|---|---|
| **T11** | Perfil com pequeno gap (`0.3 mm`) | 4 `LINE` de `200 × 400 mm` com 1 vértice deslocado `0.3 mm` | **Modo padrão (reparo desligado):** rejeitado com `open-contour`, `gapsDetected = 1`, `gapDistancesM = [3e-4]`, `gapsClosed = 0`. **Com reparo explícito (`gapToleranceM = 5e-4`):** reconstrói fechado, `gapsClosed = 1`, `modifiedVerticesCount >= 1`, `maxVertexShiftM <= 3e-4`, `file` original inalterado. |
| **T12** | Perfil aberto (falta 1 aresta inteira) | 3 `LINE` formando U aberto (`gap = 200 mm`) | Rejeitado com `open-contour` mesmo com reparo no teto máximo; nunca cria aresta longa automática. |
| **T13** | Segmentos duplicados | Retângulo com 1 `LINE` duplicada exatamente (mesmo sentido e sentido inverso) | Deduplicado de forma não-destrutiva (sem alterar coordenadas), `duplicateSegmentsRemoved = 1` (ou 2), área e inércias exatas de **T01**. |
| **T14** | Segmentos parcialmente sobrepostos | Aresta `[0,0]→[200,0]` + sobreposição parcial `[50,0]→[150,0]` | Rejeitado com diagnóstico `overlapping-segments` (nunca silenciado). |
| **T15** | Ramificação (vértice de grau 3) | Retângulo + "antena" / divisória interna compartilhando vértice | Rejeitado com `branching-vertex`, reportando a coordenada do vértice de grau > 2. |
| **T16** | Autointerseção ("gravata borboleta" / X) | 4 `LINE` cruzando no centro `(0,0)` | Rejeitado com `self-intersection` / `intersecting-contour`. |
| **T17** | Contornos tangentes | Quadrado externo tocando quadrado interno em uma aresta ou vértice | Rejeitado com `tangent-contours` / `invalid-hole` (consistente com `validateContours`). |
| **T18** | Regiões desconectadas | Dois retângulos separados lado a lado | Rejeitado com `disconnected-regions` (consistente com `validateContours` V0.3.1); usuário pode filtrar por layer se estiverem em layers distintos. |

### Grupo D — Unidades, sistemas de coordenadas, planaridade e segurança

| # | Fixture DXF | Condição | Comportamento obrigatório |
|---:|---|---|---|
| **T19** | Arquivo sem unidades (`$INSUNITS` ausente ou `0`) | Retângulo `200 × 400` sem unidade | `inspectDxf` retorna `declaredUnit: null`, `requiresUnitConfirmation: true`; `reconstructDxfSection` exige unidade explícita; ao confirmar `mm` → `A = 0.08 m²`, ao confirmar `m` → `A = 80000 m²`. |
| **T20** | Arquivo em milímetros (`$INSUNITS=4`) | `200 × 400` | `declaredUnit: "mm"`, conversão automática para `0.2 × 0.4 m` após confirmação. |
| **T21** | Arquivo em metros (`$INSUNITS=6`) | `0.2 × 0.4` | `declaredUnit: "m"`, mesmas propriedades de **T01**. |
| **T22** | Geometria afastada da origem | Retângulo `200 × 400 mm` centrado em `(500000, -300000)` mm (`500 m, -300 m`) | Área, $I_y, I_z$ idênticos a **T01** (erro `< 1e-10` graças ao frame transladado de `engine.ts`); centroide `(500, -300) m`; inserção padrão no centroide garante `sectionPrism` sem perda Float32. |
| **T23** | Geometria em plano inclinado (OCS / 3D planar) | Retângulo `200 × 400 mm` em plano rotacionado `30°` em 3D (ou OCS `210=(0,-1,0)` / elevação `38=500`) | Arbitrary Axis Algorithm + projeção isométrica preservam dimensões exatas `0.2 × 0.4 m`, `A = 0.08 m²`, `I_max = 1.0666666667e-3 m⁴`, `I_min = 2.6666666667e-4 m⁴`, `planarDeviationM <= 1e-12`. |
| **T24** | Geometria não coplanar | 4 `LINE` 3D com 1 vértice em `z = +50 mm` | Rejeitado com `non-coplanar` reportando `planarDeviationM` real; jamais achatado silenciosamente. |
| **T25** | Entidades não suportadas misturadas | Retângulo em layer `"SECAO"` + `SPLINE`, `ELLIPSE`, `HATCH`, `INSERT`, `TEXT` em layer `"NOTAS"` | Inventário contabiliza exatamente todas as entidades não suportadas por tipo e layer; importação do layer `"SECAO"` sucede sem erro e registra `unsupportedEntityCount`. |
| **T26** | Arquivo corrompido, binário DXF e limites | (a) texto aleatório / truncado sem `EOF`; (b) cabeçalho `AutoCAD Binary DXF\r\n\x1a\0`; (c) payload `> 16 MiB` ou `> 8192` vértices | Rejeição determinística com códigos específicos (`invalid-dxf`, `binary-dxf-unsupported`, `file-too-large`, `vertex-limit-exceeded`) sem exceção não tratada. |
| **T27** | Cancelamento da importação (`AbortSignal` + UI Cancel) | `AbortController.abort()` durante parsing e clique em **Cancelar** na UI | Retorna estado cancelado limpo; `StructuralProject`, pilha Undo/Redo e `localStorage` permanecem 100% inalterados. |

---

## 3. Regressão, integração e navegador

1. **Regressão das 13 famílias paramétricas:** todos os testes de `tests/section-engine.test.mjs` (99/99 totais da base) devem continuar passando sem alteração de resultados.
2. **Persistência e Biblioteca Pessoal:**
   - Salvar seção `custom` importada de DXF no projeto → `serializeStructuralProject` → `deserializeStructuralProject` preserva `geometry`, `approximated`, `customImport`, `provenance` e propriedades idênticas.
   - Salvar seção `custom` na biblioteca pessoal (`localStorage`), recarregar e adicionar a um novo projeto.
   - Atribuir seção `custom` a barras + rotacionar `90°` + `Undo`/`Redo` atômicos.
3. **Verificação Playwright + Axe WCAG 2.2 AA (`scripts/verify-dxf-sections.mjs`):**
   - Upload local de fixture DXF (retângulo vazado e cantoneira assimétrica) dentro do modal **Biblioteca de seções**; confirmar unidades e layers; inspecionar preview + propriedades; salvar e atribuir a uma barra; alternar para **Modelo físico** e confirmar prisma extrudado + picking por ID + mesma pose de câmera; testar erro de gap + confirmação de reparo; validar `0` erros de console e `0` violações Axe nos temas claro/escuro e idiomas PT-BR, EN e FR (desktop + tablet emulado).
4. **Builds normal e estático (`GEOGEN_STATIC_EXPORT=1 npm run build`):** ambos verdes e validados.
