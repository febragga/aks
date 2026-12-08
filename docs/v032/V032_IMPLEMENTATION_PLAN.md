# AKS V0.3.2 — Custom Sections Implementation Plan

## 1. Arquitetura do pipeline DXF → Section Engine

Todo o núcleo de importação vive em domínio puro TypeScript (`aks/src/lib/aks/structural/sections/`), **sem qualquer dependência de React, Zustand, Three.js ou DOM**, garantindo execução idêntica em testes Node, main thread ou Web Worker:

```text
DXF File (local browser File / string / ArrayBuffer)
  │
  ├─ 1. File Validation (`dxf-parser.ts`)
  │     · Tamanho máximo (16 MiB), extensão .dxf, detecção de Binary DXF / DWG,
  │       UTF-8/Latin-1, AbortSignal, validação de estrutura SECTION/ENDSEC/EOF
  │
  ├─ 2. ASCII DXF Parser (`dxf-parser.ts`)
  │     · HEADER ($ACADVER, $INSUNITS, $MEASUREMENT)
  │     · TABLES (LAYER)
  │     · ENTITIES (LINE, LWPOLYLINE, POLYLINE+VERTEX+SEQEND, ARC, CIRCLE)
  │     · Inventário completo de entidades não suportadas (SPLINE, ELLIPSE, HATCH, INSERT, ...)
  │
  ├─ 3. Entity & Layer Inventory (`dxf-import.ts`)
  │     · Contagem por layer e por tipo (suportadas vs ignoradas/paper-space)
  │     · Unidade declarada ($INSUNITS) vs flag `requiresUnitConfirmation`
  │
  ├─ 4. User Selection & Unit Confirmation (UI em `section-library.tsx` / `section-dxf-import.tsx`)
  │     · Seleção de layers (e opcionalmente subconjunto de entidades)
  │     · Confirmação explícita da unidade (mm / cm / m / in / ft)
  │     · Opção de modo de reparo de gaps (Desligado por padrão; explícito com prévia)
  │
  ├─ 5. Unit Normalization & OCS → WCS Transform (`dxf-geometry.ts`)
  │     · Conversão para SI (metros)
  │     · Arbitrary Axis Algorithm (210/220/230) + elevação (38/30)
  │     · Discretização controlada de ARC, CIRCLE e bulge (42) com relatório de flecha máxima
  │
  ├─ 6. Planarity Validation & 2D Section Projection (`dxf-geometry.ts`)
  │     · Ajuste de plano comum 3D + checagem d_max <= ε_plan
  │     · Projeção isométrica para plano 2D da seção (y, z) em metros
  │
  ├─ 7. Segment Normalization & Topological Graph Reconstruction (`dxf-topology.ts`)
  │     · Remoção não-destrutiva de microsegmentos zero / duplicatas exatas (com registro)
  │     · Detecção de sobreposições colineares, interseções em T/X, ramificações (grau > 2), aberturas (grau = 1)
  │     · Grafo de vértices (spatial hashing por ε_snap) + arestas → componentes conexos + extração de ciclos simples
  │     · Reparo explícito opcional de gaps (somente quando confirmado pelo usuário, com métricas)
  │
  ├─ 8. Region & Hole Classification (`dxf-topology.ts`)
  │     · Árvore de contenção por point-in-polygon entre ciclos fechados
  │     · Profundidade 0 = contorno externo (CCW); profundidade 1 = vazios (CW)
  │     · Rejeição explícita de múltiplas regiões desconectadas (profundidade 0 > 1), ilhas dentro de vazios (profundidade >= 2) e contornos tangentes
  │
  ├─ 9. Section Geometry Kernel — REUTILIZADO (`sections/geometry.ts`)
  │     · `validateContours(geometry)` (invariantes finais, teto 8192 vértices)
  │
  ├─ 10. Section Property Engine — REUTILIZADO (`sections/engine.ts`)
  │     · `evaluateSection(section)` (área, centroide, Iy/Iz/Iyz, principais, W±, i, Ip; J = null)
  │     · Propaga `approximated` → método `"arc-chords"` vs `"polygon"`
  │
  ├─ 11. Section Library & Persistence — ESTENDIDO (`commands.ts`, `serialization.ts`, `section-library.tsx`)
  │     · `create-section` (+ opcional `assign-section` em `runStructuralTransaction`)
  │     · Persistência em `*.aks.json` (`schemaVersion: 1`) e Biblioteca Pessoal (`localStorage`)
  │
  └─ 12. 3D Extrusion & Shared Viewport — REUTILIZADO (`section-prism.ts`, `physical-sections-layer.ts`)
        · Prisma unitário instanciado por definição + picking por ID do membro
```

---

## 2. Reconstrução topológica baseada em grafos (`dxf-topology.ts`)

### 2.1 Modelo de grafo
- **Entrada:** lista de segmentos 2D orientados/não orientados $e_k = (A_k, B_k)$ em metros, com rastreabilidade `sourceHandle`, `sourceLayer`, `fromCurve: boolean`.
- **Quantização / Agrupamento de vértices (Vertex Clustering):**
  - Usar hash espacial em células de tamanho $\varepsilon_{\text{merge}}$ (`coincidenceToleranceM` no modo estrito, ou `gapRepairToleranceM` somente quando o usuário aprova reparo explícito).
  - Unir extremidades dentro da tolerância usando cluster por componente conexo (Union-Find sobre pares dentro da tolerância) para evitar dependência da ordem dos segmentos no arquivo DXF!
  - **Registro de reparo:** se duas extremidades não eram idênticas (distância $> \varepsilon_{\text{num}}$), registrar `{ fromA, fromB, mergedTo, distanceM }` em `RepairReport` (posição do vértice = ponto médio no modo reparo, ou manter coordenada exata se $\le \varepsilon_{\text{coinc}}$).
- **Normalização de arestas:**
  - Descartar arestas degeneradas (`length <= ε_edge`) e registrar contagem em `RepairReport.degenerateSegmentsRemoved`.
  - Detectar arestas duplicadas (mesmo par não ordenado $\{u, v\}$): remover cópias exatas e registrar em `RepairReport.duplicateSegmentsRemoved`.
  - **Detecção de sobreposições parciais colineares e interseções próprias:** antes da extração de ciclos, verificar pares de arestas (com filtro AABB / sweep-line para evitar $O(m^2)$ puro):
    - Sobreposição parcial colinear → diagnóstico bloqueante `overlapping-segments` (com IDs/handles e coordenadas para destaque no preview).
    - Cruzamento próprio no interior de duas arestas (X ou T sem vértice compartilhado) → diagnóstico bloqueante `self-intersection` ou `t-junction` (não dividir destrutivamente sem confirmação explícita).

### 2.2 Análise de graus e extração de ciclos
Em um conjunto limpo de contornos simples fechados (sem autointerseções nem tangências), **todo vértice de um contorno fechado válido tem exatamente grau 2** ($\deg(v) = 2$):
- **$\deg(v) = 1$ (pontas soltas):** indica contorno aberto → coletar cadeias abertas e emitir diagnóstico bloqueante `open-contour` (e calcular distância entre pontas abertas candidatas para informar ao usuário quantos gaps existem e qual a distância exata de cada gap!).
- **$\deg(v) > 2$ (ramificação / contorno tangente em vértice):** indica ramificação ou dois contornos tocando-se em um ponto → emitir diagnóstico bloqueante `branching-vertex` ou `tangent-contours` (jamais escolher arbitrariamente um caminho silenciosamente!).
- **Todos os vértices de um componente conexo têm $\deg(v) = 2$:** percorrer deterministicamente o ciclo único desse componente → produz um polígono fechado simples $L_i$.
- **Simplificação opcional não-destrutiva:** vértices estritamente colineares redundantes dentro de $\varepsilon_{\text{num}}$ podem ser mantidos ou colapsados apenas se não alterarem a área (preferir preservar vértices originais, exceto fechamento duplicado inicial=final).

### 2.3 Classificação de regiões e vazios (Containment Tree)
Para o conjunto de ciclos simples fechados $\{L_1, \dots, L_k\}$:
1. Verificar ausência de interseção/tangência entre quaisquer dois ciclos $L_i, L_j$ (se houver → `intersecting-contours` / `tangent-contours`).
2. Ordenar ciclos por $|A(L_i)|$ decrescente.
3. Para cada ciclo $L_i$, determinar o menor ciclo $L_p$ que contém estritamente um ponto interior/vértice de $L_i$ (usando ray-casting confiável + distância estrita da fronteira $> \varepsilon_{\text{coinc}}$).
4. Calcular a profundidade `depth(L_i)` na árvore de contenção:
   - `depth === 0`: região externa. Se houver **mais de 1** ciclo com `depth === 0` → diagnóstico bloqueante `disconnected-regions` (alinhado ao limite atual da Section Engine `outer.length === 1`).
   - `depth === 1`: vazio (furo interno). Aceitos múltiplos vazios disjuntos (orientados para CW).
   - `depth >= 2`: ilha sólida dentro de um vazio → diagnóstico bloqueante `nested-island-unsupported` (documentado como fora do escopo V0.3.2, pois representa múltiplas regiões disjuntas).
5. Entregar `{ outer: [outerCCW], holes: holesCW, toleranceM, approximated, chordToleranceM }` para `validateContours()` e `evaluateSection()`.

---

## 3. Política explícita de tolerâncias e reparos (não-destrutiva)

As tolerâncias são explicitamente separadas por finalidade e escaladas com a dimensão característica $S = \max(\text{width}, \text{height})$ do perfil em metros (protegida em $[10^{-6}, 10^{6}]$ m):

| Tolerância | Valor padrão recomendado | Papel |
|---|---|---|
| **Tolerância numérica ($\varepsilon_{\text{num}}$)** | $\max(S \cdot 10^{-10}, 10^{-12})\text{ m}$ | Comparações de ponto flutuante, colinearidade exata e parâmetro `SectionGeometry.toleranceM`. |
| **Coincidência de extremidades ($\varepsilon_{\text{coinc}}$)** | $\max(S \cdot 10^{-6}, 10^{-7})\text{ m}$ (ex.: $0{,}2\,\mu\text{m}$ num perfil de $200\text{ mm}$) | Reconhece extremidades produzidas como coincidentes pelo CAD apesar de arredondamento ASCII DXF (6–16 dígitos), sem constituir "reparo de gap". |
| **Fechamento explícito de gaps ($\varepsilon_{\text{gap}}$)** | **Desligado (`0`) por padrão**; quando ativado pelo usuário: configurável entre `0,05 mm` e `2,0 mm` (padrão sugerido `0,5 mm` = `5e-4 m`, teto absoluto `<= 0,01 * S`) | Fecha pequenas descontinuidades entre pontas $\deg(v) = 1$ **somente após confirmação explícita do usuário**, exibindo relatório completo. |
| **Planaridade ($\varepsilon_{\text{plan}}$)** | $\max(S \cdot 10^{-4}, 10^{-5})\text{ m}$ | Desvio ortogonal máximo aceitável fora do plano comum. Acima disso → rejeição (`non-coplanar`). |
| **Interseção / Tangência ($\varepsilon_{\text{int}}$)** | Igual a `SectionGeometry.toleranceM` ($\max(S \cdot 10^{-10}, 10^{-12})\text{ m}$) | Consistência exata com `validateContours()`. |
| **Tesselação de curvas ($\delta_{\max}$)** | $\max(S \cdot 10^{-4}, 5 \cdot 10^{-5})\text{ m}$ (flecha máxima / sagitta), com mínimo de 8 segmentos por arco de 90° e teto global de `8.192` vértices | Controla o erro radial de `ARC`, `CIRCLE` e `bulge`; reporta `maxChordDeviationM` real. |
| **Comprimento mínimo de segmento ($\varepsilon_{\text{edge}}$)** | $\max(\varepsilon_{\text{coinc}}, 10^{-9})\text{ m}$ | Microarestas abaixo disso são descartadas com registro. |
| **Área mínima ($\varepsilon_{\text{area}}$)** | $\max(S^2 \cdot 10^{-10}, 10^{-12})\text{ m}^2$ | Rejeita contornos colapsados/fios. |

### Regras de não-destrutividade e transparência
1. O arquivo DXF original **nunca é modificado**; o estado bruto parseado fica imutável na sessão de importação para permitir alternar layers, unidade ou tolerância de reparo sem re-upload.
2. **Qualquer alteração que modifique coordenadas** (fechamento de gaps $> \varepsilon_{\text{coinc}}$) ou remova segmentos (duplicatas/degenerados) produz um objeto `DxfRepairSummary`:
   - `gapsDetected`: número de gaps entre pontas abertas e lista de distâncias em metros (`gapDistancesM`).
   - `gapsClosed`: número de gaps efetivamente fechados (0 se reparo desligado).
   - `maxVertexShiftM`: maior deslocamento aplicado a uma coordenada.
   - `modifiedVerticesCount`: quantidade de vértices deslocados.
   - `duplicateSegmentsRemoved` e `degenerateSegmentsRemoved`.
   - `estimatedAreaDeltaM2`: diferença estimada de área atribuível ao fechamento de gaps (quando mensurável) ou `null` quando o perfil original era aberto sem área fechada prévia.
3. A UI exibe um bloco de **Revisão de Reparos** exigindo confirmação explícita antes de habilitar **Salvar seção** quando `gapsClosed > 0`.

---

## 4. Extensões mínimas de contrato e persistência

1. **`aks/src/lib/aks/structural/model.ts`:**
   ```ts
   export interface SectionGeometry {
     readonly outer: readonly (readonly Point2[])[];
     readonly holes: readonly (readonly Point2[])[];
     readonly toleranceM: number;
     readonly approximated?: boolean;
     readonly maxChordDeviationM?: number;
   }

   export interface CustomSectionImportMetadata {
     readonly format: "dxf";
     readonly fileName: string;
     readonly sha256?: string;
     readonly dxfVersion?: string;
     readonly declaredUnitCode?: number;
     readonly confirmedUnit: "mm" | "cm" | "m" | "in" | "ft";
     readonly selectedLayers: readonly string[];
     readonly sourceEntityCount: number;
     readonly unsupportedEntityCount: number;
     readonly planarDeviationM: number;
     readonly repairedGaps?: number;
     readonly maxVertexShiftM?: number;
     readonly duplicateSegmentsRemoved?: number;
   }
   ```
   Adicionar `readonly customImport?: CustomSectionImportMetadata;` como campo opcional em `StructuralSection`.
2. **`aks/src/lib/aks/structural/sections/engine.ts`:**
   Na linha 137 (`section.geometry`):
   ```ts
   profile = { contours: checked.value, approximation: Boolean(section.geometry.approximated) };
   ```
3. **`aks/src/lib/aks/structural/serialization.ts`:**
   Declarar `approximated: optional(choices(true, false))`, `maxChordDeviationM: optional(nonNegative)` em `geometry` e `customImport: optional(customImportSchema)` em `sections`. Mantém `schemaVersion: 1` 100% retrocompatível com V0.2 / V0.3.0 / V0.3.1.
4. **Biblioteca pessoal (`section-library.tsx`):**
   - Manter chave `aks.sections.personal.1` (retrocompatível com entradas paramétricas já salvas).
   - Aceitar `category: "parametric"` (com `definition`) **e** `category: "custom"` (com `geometry`, opcionalmente `customImport` e `useSourceOrigin`), revalidando cada entrada na leitura com `hasSectionGeometry(evaluateSection(item))`.
   - Limite seguro: máximo 100 entradas totais e teto de tamanho serializado de `2 MiB` (tratando `QuotaExceededError` sem perder entradas anteriores).

---

## 5. Experiência de importação integrada à `SectionLibrary`

Sem criar um workspace CAD paralelo: adicionar um botão **`Importar DXF`** ao lado de **`Nova seção`** na barra lateral da `SectionLibrary` (`section-library.tsx`), abrindo o subfluxo compacto `DxfSectionImport` no painel de detalhes do mesmo `<dialog className="aks-section-dialog">`:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Biblioteca de seções                                              [Fechar]   │
├────────────────────────┬─────────────────────────────────────────────────────┤
│ [Nova seção]           │ Importar seção DXF · perfil-especial.dxf            │
│ [Importar DXF]  <─NEW  │ ─────────────────────────────────────────────────── │
│                        │ 1. Arquivo & Inventário                             │
│ Origem: [Projeto ▼]    │    Versão: AC1021 · 18 suportadas · 2 ignoradas     │
│ Buscar: [__________]   │    [✓] Layer "CONTORNO" (12)  [✓] Layer "FURO" (6)  │
│ Família / Origem       │    [ ] Layer "COTAS" (2 não suportadas: DIMENSION)  │
│                        │                                                     │
│ • Retângulo 200×400    │ 2. Unidades & Origem                                │
│ • IPE 200              │    DXF: mm ($INSUNITS=4) · Confirmar: [mm ▼]        │
│ • Perfil DXF 01        │    [ ] Usar origem do arquivo (padrão: centroide)   │
│                        │                                                     │
│                        │ 3. Preview & Diagnóstico (2 colunas)                │
│                        │ ┌───────────────────┐ ┌───────────────────────────┐ │
│                        │ │  SVG Preview 2D   │ │ Status: Válida (parcial)  │ │
│                        │ │  (contorno +      │ │ 1 externo · 1 vazio       │ │
│                        │ │   vazios + erros  │ │ A = 42,1 cm² · Iy = ...   │ │
│                        │ │   destacados)     │ │ J = Indisponível          │ │
│                        │ └───────────────────┘ └───────────────────────────┘ │
│                        │                                                     │
│                        │ [se houver gaps] ⚠ 2 gaps (máx 0,35 mm)             │
│                        │ [ ] Fechar gaps até [0,5] mm (reparo geométrico)    │
│                        │                                                     │
│                        │ 4. Salvar                                           │
│                        │ Nome: [Perfil DXF 01________]                       │
│                        │ [Salvar seção] [Salvar e atribuir (N)] [Cancelar]   │
└────────────────────────┴─────────────────────────────────────────────────────┘
```

### Regras de UX e acessibilidade
- Identidade visual preservada: Vermelho Mineral (`#9E3B3E` claro / `#E5B2B3` escuro), CSS puro `light-dark()`, zero Radix UI, alvos touch `>= 28px`, WCAG 2.2 AA (zero violações Axe).
- Em caso de erro (gaps sem reparo, contorno aberto, autointerseção, ramificação, não-coplanar, regiões desconectadas), o preview SVG bruto destaca visualmente em cor de erro os vértices abertos ($\deg=1$), vértices ramificados ($\deg>2$) ou arestas problemáticas, e desabilita **Salvar seção**.
- Cancelar a importação aborta parsing pendente (`AbortController`) e não muta o `StructuralProject`.
- 100% traduzido em **PT-BR, EN e FR** em `section-copy.ts`.

---

## 6. Ordem de implementação recomendada para o Codex

1. **Fase 1 — Contratos e motor de propriedades:** estender `model.ts` (`approximated`, `maxChordDeviationM`, `CustomSectionImportMetadata`), `sections/engine.ts` (propagar `approximated`) e `serialization.ts`.
2. **Fase 2 — Parser DXF ASCII + Inventário (`sections/dxf-parser.ts`):** pré-validação (tamanho, binário, `AbortSignal`), parser de `HEADER`/`TABLES`/`ENTITIES` (`LINE`, `LWPOLYLINE`, `POLYLINE`/`VERTEX`/`SEQEND`, `ARC`, `CIRCLE` + contagem de não suportadas).
3. **Fase 3 — Transformação geométrica e curvas (`sections/dxf-geometry.ts`):** normalização de unidades, Arbitrary Axis Algorithm (OCS→WCS), discretização controlada de `ARC`/`CIRCLE`/`bulge`, validação de planaridade e projeção isométrica 2D.
4. **Fase 4 — Reconstrução topológica e classificação (`sections/dxf-topology.ts`):** grafo com Union-Find espacial, deduplicação, detecção de sobreposição/interseção/abertura/ramificação, reparo explícito de gaps com `DxfRepairSummary`, árvore de contenção externo/vazios e integração direta com `validateContours` + `evaluateSection`.
5. **Fase 5 — Orquestrador puro (`sections/dxf-import.ts`):** API limpa (`inspectDxf`, `reconstructDxfSection`, `buildCustomSectionFromDxf`) pronta para testes unitários independentes da UI.
6. **Fase 6 — Testes unitários e fixtures (`tests/dxf-sections.test.mjs`):** implementar todos os 27+ casos especificados em `V032_ACCEPTANCE_TESTS.md`, mais regressão das 13 famílias paramétricas.
7. **Fase 7 — UI integrada, Biblioteca Pessoal e i18n (`section-dxf-import.tsx`, `section-library.tsx`, `section-copy.ts`, `globals.css`):** fluxo compacto no modal da biblioteca, suporte `custom` no `localStorage`, preview de erros e tradução PT-BR/EN/FR.
8. **Fase 8 — Verificação ponta a ponta e documentação:** `typecheck`, `lint`, `npm test`, `npm run build`, `GEOGEN_STATIC_EXPORT=1 npm run build`, Playwright + Axe (`verify-dxf-sections.mjs` + regressões `test:sections:browser`, `test:modeler:browser`, `test:structural:browser`, `test:aks`, `test:ifc-reference`), benchmarks e relatório `docs/v032/TECHNICAL_REPORT.md`.
