# AKS V0.3.2 — Custom Sections · Codex Implementation Handoff

> **Documento autocontido.** Contém todo o contexto técnico, estado real do repositório, contratos exatos, arquitetura, algoritmos, riscos, plano de testes e comandos de verificação para o Codex executar a **V0.3.2 — Custom Sections** sem depender de histórico de conversa.

---

## 1. Estado real do repositório

- **Workspace exclusivo:** `C:/Site-AKS` (nunca modificar o repositório original do AKG).
- **Pacote:** `aks@0.3.1` em `C:/Site-AKS/aks`.
- **Node.js:** `v22.14.0` (`>= 22.14.0`), Next.js `16.4.6`, React `19.3.0`, Three.js `0.187.0`, TypeScript `^5`, Playwright `^1.65.1`, `@axe-core/playwright ^4.14.1`.
- **Estado de verificação confirmado em 08/12/2026:**
  - `npm run typecheck`: OK (0 erros)
  - `npm run lint`: OK (0 erros, 0 avisos)
  - `npm test`: **99/99** aprovados
  - `npm run test:ifc-reference`: **5/5** amostras buildingSMART + IfcOpenShell `0.8.5` aprovadas (arquivos presentes em `aks/test-results/v012/corpus/`, ignorado pelo Git)
  - `npm run build`: OK (`2.960.648 B` JS total, `171.774 B` CSS total)
  - `npm run test:sections:browser`: OK (Next.js server)

## 2. Commit e branch de referência

- **Branch atual no checkout:** `feat/section-engine` (não integrada à `main` nem enviada ao remoto).
- **Commit `HEAD`:** `534a319` (`docs(aks): document V0.2 analytical core and V0.3 structural modeler with evidence`).
- **Atenção importante:** toda a implementação da **V0.3.1 — Section Engine** está atualmente no **working tree não commitado** da branch `feat/section-engine` sobre `534a319`. **Não desfazer nem reverter as alterações da V0.3.1.** Antes de iniciar a V0.3.2, confirmar com o responsável se a V0.3.1 será commitada/integrada primeiro ou se a V0.3.2 seguirá sobre essa árvore/nova branch a partir dela.

## 3. Arquivos relevantes existentes

| Camada | Arquivos |
|---|---|
| Domínio de seções (puro TS) | `aks/src/lib/aks/structural/sections/geometry.ts`, `engine.ts`, `catalog.ts`, `ifc-profile.ts` |
| Núcleo estrutural (puro TS) | `aks/src/lib/aks/structural/model.ts`, `query.ts`, `commands.ts`, `transactions.ts`, `history.ts`, `serialization.ts`, `numeric-input.ts` |
| Extrusão 3D e camada física | `aks/src/features/viewer/scene/section-prism.ts`, `physical-sections-layer.ts`, `structural-scene.ts`, `viewport.tsx` |
| UI da Biblioteca e Preview | `aks/src/features/viewer/components/section-library.tsx`, `section-preview.tsx`, `section-copy.ts`, `structural-project.tsx`, `viewer.tsx`, `aks/app/globals.css` |
| Estado | `aks/src/features/viewer/state/structural-workspace.ts` |
| Testes e benchmarks existentes | `aks/tests/section-engine.test.mjs`, `aks/scripts/verify-sections.mjs`, `aks/scripts/benchmark-sections.mjs`, `aks/scripts/check-ifc-reference.mjs` |
| Documentação de especificação V0.3.2 | `docs/v032/V032_AUDIT.md`, `V032_DXF_COMPATIBILITY_MATRIX.md`, `V032_IMPLEMENTATION_PLAN.md`, `V032_ACCEPTANCE_TESTS.md`, `V032_CODEX_HANDOFF.md` |

## 4. Contratos e assinaturas reais (verificados no código)

- `model.ts`:
  - `Point2 = readonly [number, number]`
  - `SectionGeometry = { readonly outer: readonly (readonly Point2[])[]; readonly holes: readonly (readonly Point2[])[]; readonly toleranceM: number }`
  - `StructuralSection`: `id`, `label`, `provenance` (`origin` já aceita `"cad"`), `category: "ifc" | "parametric" | "catalog" | "custom"`, `profileType?`, `dimensionsM?`, `geometry?`, `properties?`, `attributes?`, `definition?`, `revision?`, `catalog?`, `placement?: { originM: Point2; rotationRad: number }`, `useSourceOrigin?`
- `sections/geometry.ts`:
  - `validateContours(geometry: SectionGeometry): { ok: true; value: SectionContours } | { ok: false; issue: SectionIssue; field?: string }`
  - Restrições ativas de `validateContours`: `outer.length === 1`, soma de vértices `<= 8192`, pontos finitos, `>= 3` vértices após remover fechamento duplicado, arestas `> tolerance`, sem reversão colinear, sem autointerseção, `|area2| > tolerance * perimeter`, normaliza `outer` CCW e `holes` CW, vazios estritamente internos sem se cruzar nem tocar.
- `sections/engine.ts`:
  - `evaluateSection(section: StructuralSection): SectionEvaluation` (com cache `WeakMap`)
  - `hasSectionGeometry(evaluation: SectionEvaluation): boolean` (`status === "valid" || status === "partial"`)
  - `rotateSectionInertia(iy: number, iz: number, iyz: number, angle: number)`
- `commands.ts`:
  - `create-section`, `update-section`, `duplicate-section`, `delete-section`, `assign-section`, `rotate-section` já funcionam via `executeStructuralCommand` e `runStructuralTransaction` (validando por `hasSectionGeometry(evaluateSection(section))`).
- `serialization.ts`:
  - `shape()` **rejeita estritamente chaves não declaradas**. Qualquer campo opcional novo em `SectionGeometry` ou `StructuralSection` DEVE ser adicionado ao schema em `serialization.ts` mantendo `schemaVersion: 1`.
- `section-prism.ts`:
  - `sectionPrism(section: StructuralSection, reflected = false): BufferGeometry | undefined` (triangula com `THREE.ShapeUtils.triangulateShape`, verifica erro relativo de área `<= 1e-7`, cache `WeakMap`).

## 5. APIs reutilizáveis diretamente

1. **`validateContours(geometry)`** (`sections/geometry.ts`) — validador final da região e dos vazios.
2. **`evaluateSection(section)` e `hasSectionGeometry(evaluation)`** (`sections/engine.ts`) — **única** engine de propriedades geométricas (nunca criar segunda engine).
3. **`executeStructuralCommand` / `runStructuralTransaction`** (`commands.ts`) — persistência transacional + Undo/Redo (`create-section` + `assign-section`).
4. **`sectionPrism` e `buildPhysicalSectionsLayer`** (`section-prism.ts`, `physical-sections-layer.ts`) — extrusão prismática 3D instanciada e picking por ID do membro.
5. **`SectionPreview` e `SectionPropertyTable`** (`section-preview.tsx`) — preview SVG e tabela de 27 propriedades com método individual (`"polygon"` vs `"arc-chords"`, `J = Indisponível`).
6. **`parseNumericInput`** (`numeric-input.ts`) — parsing seguro de tolerâncias de reparo na UI.

## 6. Dependências recomendadas

- **Recomendação principal: ZERO novas dependências npm.** Implementar parser DXF ASCII focado em TypeScript puro (`aks/src/lib/aks/structural/sections/dxf-parser.ts`, ~350–450 LOC).
- Justificativa completa e matriz comparativa (`dxf-parser`, `dxf-render/parser`, `@dxfjs/parser`, `dxf`, `dxf-json` [GPL-3.0, rejeitada], parser próprio) em [`V032_DXF_COMPATIBILITY_MATRIX.md`](V032_DXF_COMPATIBILITY_MATRIX.md).
- Antes de codificar, o Codex deve reconfirmar a escolha; caso opte por encapsular uma biblioteca MIT, ela deve ficar isolada atrás de `parseDxfAscii()` e ainda passar por pré-validador de DXF binário, limites de tamanho/entidades, `AbortSignal`, OCS Arbitrary Axis Algorithm e discretização controlada de curvas.

## 7. Decisões arquiteturais obrigatórias

1. **Fonte única:** DXF é uma nova fonte de dados (`category: "custom"`, `provenance.origin: "cad"`) para a `Section Engine` existente (`evaluateSection`).
2. **Núcleo puro desacoplado:** `sections/dxf-parser.ts`, `dxf-geometry.ts`, `dxf-topology.ts`, `dxf-import.ts` sem importar React, Zustand ou Three.js.
3. **Propagação de aproximação curva:** adicionar `approximated?: boolean` e `maxChordDeviationM?: number` em `SectionGeometry` (e `customImport?: CustomSectionImportMetadata` em `StructuralSection`), atualizando `sections/engine.ts:137` para `approximation: Boolean(section.geometry.approximated)` e declarando os campos em `serialization.ts`.
4. **Honestidade mecânica:** $J$, $(y_s, z_s)$, $C_w$, $A_y$, $A_z$, $Z_y$, $Z_z$ permanecem `null` / `unavailable` (`status: "partial"`) para seções arbitrárias DXF.
5. **Política não-destrutiva:** arquivo DXF original imutável; reparo de gaps desligado por padrão; fechamento de gaps apenas mediante confirmação explícita com `DxfRepairSummary` visível.
6. **UI integrada:** fluxo `Importar DXF` dentro do modal `SectionLibrary` existente (sem workspace CAD paralelo), estendendo a biblioteca pessoal (`aks.sections.personal.1`) para aceitar `category: "custom"` com teto seguro de bytes (`<= 2 MiB`) e validação `hasSectionGeometry`.
7. **Inserção padrão no centroide:** `useSourceOrigin` desligado por padrão (evita perda Float32 em `sectionPrism` para DXFs longe da origem), com opção explícita para usar origem do arquivo quando desejado.

## 8. Escopo obrigatório (MVP V0.3.2)

- Validação de arquivo (`.dxf`, `<= 16 MiB`, rejeição explícita de Binary DXF e DWG, `AbortSignal`, erros estruturados).
- Parser DXF ASCII: `HEADER` (`$ACADVER`, `$INSUNITS`, `$MEASUREMENT`), `TABLES` (`LAYER`), `ENTITIES` (`LINE`, `LWPOLYLINE`, `POLYLINE`+`VERTEX`+`SEQEND`), inventário completo de entidades não suportadas (`SPLINE`, `ELLIPSE`, `HATCH`, `INSERT`, `TEXT`, etc.) e filtragem de paper space (`67=1`).
- Confirmação obrigatória de unidade (especialmente quando `$INSUNITS` é `0` ou ausente) e seleção de layers.
- Conversão OCS → WCS via Arbitrary Axis Algorithm (`210/220/230`) + elevação (`38/30`).
- Validação de planaridade 3D ($d_{\max} \le \varepsilon_{\text{plan}}$) e projeção isométrica 2D (incluindo planos inclinados).
- Reconstrução topológica por grafo (linhas fora de ordem, invertidas, duplicatas exatas, detecção de sobreposição parcial, ramificações $\deg > 2$, aberturas $\deg = 1$, autointerseção, tangência, múltiplos contornos, classificação externo CCW + múltiplos vazios CW, rejeição de regiões desconectadas).
- Reparo explícito opcional de pequenos gaps com métricas (`DxfRepairSummary`).
- Integração à `Section Engine`, `SectionLibrary`, Biblioteca Pessoal (`localStorage`), atribuição a membros, Undo/Redo, `*.aks.json`, extrusão 3D e i18n completo PT-BR / EN / FR.

## 9. Escopo complementar (extensão prioritária na própria V0.3.2)

- Suporte a `ARC`, `CIRCLE` e `LWPOLYLINE`/`VERTEX` com `bulge` (`42 ≠ 0`), com discretização controlada por flecha máxima $\delta_{\max}$, pontos finais exatos para conexão com `LINE`s adjacentes, registro de `approximated: true`, `maxChordDeviationM` e método `"arc-chords"` nas propriedades.
- **Explicitamente fora de escopo V0.3.2:** DWG, DXF binário, `SPLINE`, `ELLIPSE`, `HATCH`, expansão de `INSERT`/`BLOCK`, múltiplas regiões desconectadas, solver FEM 2D para $J$/$C_w$/$A_y$/$A_z$, biblioteca de materiais (V0.3.3).

## 10. Algoritmos recomendados

1. **OCS → WCS:** Arbitrary Axis Algorithm oficial Autodesk (limiar `1/64` em $|N_x|$ e $|N_y|$).
2. **Bulge → Arco:** $\theta = 4 \arctan(b)$, $L = |P_2 - P_1|$, $R = \frac{L}{2\sin(|\theta|/2)}$, sagitta $\delta = R(1 - \cos(\Delta\theta / 2)) \le \delta_{\max} \implies N = \max\left(2, \lceil |\theta| / (2 \arccos(1 - \delta_{\max}/R)) \rceil\right)$.
3. **Planaridade 3D:** centróide $\mathbf{O}$, matriz de covariância $3\times 3$ (Jacobi simétrico 3×3 ou produto vetorial de maior norma entre arestas) → menor autovetor como normal $\mathbf{n}$; rejeitar se $\max_i |(\mathbf{P}_i - \mathbf{O})\cdot\mathbf{n}| > \varepsilon_{\text{plan}}$.
4. **Clustering de vértices:** spatial hashing em grade $h = \varepsilon$ + Union-Find nos 9 vizinhos (garante resultado independente da ordem das linhas no arquivo!).
5. **Sobreposição / Interseção:** filtro AABB por aresta + teste analítico de segmento-segmento (colinear sobreposto vs cruzamento próprio vs extremidade compartilhada).
6. **Extração de ciclos:** checar $\deg(v) = 2$ por componente conexo e percorrer arestas não visitadas até fechar o ciclo.
7. **Árvore de contenção:** ordenar ciclos por $|A|$ decrescente; ray-casting estrito para identificar pai imediato; `depth=0` externo único (CCW), `depth=1` vazios (CW), `depth>=2` rejeitado.

## 11. Riscos principais

| Risco | Mitigação |
|---|---|
| `serialization.ts` rejeitar novos campos opcionais (`project-schema`) | Declarar explicitamente cada campo novo em `serialization.ts` e testar round-trip + retrocompatibilidade V0.2/V0.3.0/V0.3.1. |
| Biblioteca pessoal (`section-library.tsx`) rejeitar seções `custom` ou estourar `localStorage` | Atualizar filtro em `personalEntries()` e `remember()` para aceitar `"custom"` com `geometry`, aplicando orçamento de `2 MiB` e fallback limpo. |
| `sectionPrism` (Earcut) falhar em área `1e-7` com arcos super-discretizados ou perfis remotos | Garantir comprimento mínimo de corda `>> toleranceM`, teto global `8192` vértices e `useSourceOrigin: false` por padrão. |
| Assumir unidade silenciosamente quando `$INSUNITS = 0` | Bloquear salvamento até confirmação explícita da unidade na UI e exigir parâmetro `unit` explícito na API. |
| Regressão de câmera, canvas WebGL ou Axe WCAG 2.2 AA | Manter importação dentro do `<dialog className="aks-section-dialog">` existente e executar todas as suítes Playwright + Axe (builds normal e estático). |

## 12. Critérios de aceitação

1. Importação de DXF ASCII (`LINE`, `LWPOLYLINE`, `POLYLINE` 2D, e extensão `ARC`/`CIRCLE`/`bulge`) funciona 100% localmente no navegador sem dependências incompatíveis.
2. Propriedades geométricas calculadas exclusivamente por `evaluateSection()` coincidem com oráculos analíticos independentes (erro relativo `< 1e-10` em polígonos retos, `< 1e-3` em arcos discretizados).
3. Política não-destrutiva: nenhum reparo silencioso de gaps; relatório de reparos claro e confirmável.
4. Seções personalizadas podem ser salvas no projeto, salvas na biblioteca pessoal, atribuídas a barras, rotacionadas, extrudadas em 3D com vazios, desfeitas/refeitas via Undo/Redo e reabertas em `*.aks.json`.
5. Todos os 27+ casos de teste em `V032_ACCEPTANCE_TESTS.md` + 99 testes existentes passando.
6. Zero erros em `typecheck`, `lint`, `build` normal, `GEOGEN_STATIC_EXPORT=1 npm run build`, Playwright e Axe WCAG 2.2 AA (PT-BR, EN, FR; claro e escuro; desktop e tablet emulado).

## 13. Plano de testes

Ver especificação completa com oráculos numéricos independentes em [`V032_ACCEPTANCE_TESTS.md`](V032_ACCEPTANCE_TESTS.md):
- Nova suíte unitária: `aks/tests/dxf-sections.test.mjs` (casos **T01–T27** + persistência + biblioteca pessoal).
- Nova suíte de navegador + Axe: `aks/scripts/verify-dxf-sections.mjs` (npm script `test:dxf:browser`).
- Manter intactos e verdes: `tests/*.test.mjs`, `test:sections:browser`, `test:modeler:browser`, `test:structural:browser`, `test:aks`, `test:ifc-reference`.

## 14. Ordem de implementação

Seguir rigorosamente as **8 fases** em [`V032_IMPLEMENTATION_PLAN.md`](V032_IMPLEMENTATION_PLAN.md#6-ordem-de-implementação-recomendada-para-o-codex): Contratos/Engine/Serialization → Parser ASCII → OCS/Curvas/Planaridade → Grafo Topológico/Reparos → Orquestrador → Testes Unitários → UI/Biblioteca Pessoal/i18n → Builds/Playwright/Axe/Docs.

## 15. Limitações conhecidas (documentar explicitamente na V0.3.2)

- Sem suporte a DWG, DXF binário, `SPLINE`, `ELLIPSE`, `HATCH`, `INSERT`/`BLOCK`, regiões desconectadas ou ilhas dentro de vazios.
- Sem cálculo de $J$, $(y_s, z_s)$, $C_w$, $A_y$, $A_z$, $Z_y$, $Z_z$ para seções arbitrárias (permanecem `null`/`unavailable`).
- Teto de `8.192` vértices por seção (herdando a proteção quadrática de `validateContours`).
- Homologação em tablet físico continua pendente se não houver dispositivo real.
- Corpus IFC de referência reside em `aks/test-results/v012/corpus/` (gitignored; estratégia de recuperação documentada em `V032_AUDIT.md §1.4`).

## 16. Referências técnicas

- Autodesk AutoCAD DXF Reference (Header `$INSUNITS`, Entities `LINE`/`LWPOLYLINE`/`POLYLINE`/`ARC`/`CIRCLE`, Group Codes, Arbitrary Axis Algorithm): https://help.autodesk.com/view/OARX/2024/ENU/?guid=GUID-235B22E0-A567-4CF6-92D3-38A2306D73F3
- `ezdxf` Technical Reference (OCS, Bulge geometry, DXF versions & pitfalls): https://ezdxf.readthedocs.io/en/stable/concepts/ocs.html
- AKS Section Engine V0.3.1 Contract & Math: [`docs/SECTION_ENGINE.md`](../SECTION_ENGINE.md) · [`docs/v031/TECHNICAL_REPORT.md`](../v031/TECHNICAL_REPORT.md)

## 17. Comandos de verificação (em `C:/Site-AKS/aks`)

```powershell
# 1. Estático & unitário
npm run typecheck
npm run lint
npm test

# 2. Corpus IFC independente (IfcOpenShell 0.8.5 oracles)
npm run test:ifc-reference

# 3. Build de produção + suítes Playwright / Axe
npm run build
npm run test:dxf:browser
npm run test:sections:browser
npm run test:modeler:browser
npm run test:structural:browser
npm run test:aks

# 4. Build estático (static export) + smoke estático
$env:GEOGEN_STATIC_EXPORT="1"; npm run build
$env:AKS_TEST_STATIC="1"; npm run test:dxf:browser
$env:AKS_TEST_STATIC="1"; npm run test:sections:browser
```
