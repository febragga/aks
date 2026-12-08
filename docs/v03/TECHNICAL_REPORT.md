# AKS V0.3.0 — Relatório Técnico

- **Versão:** `V0.3.0 — Structural Modeler` (`aks@0.3.0`)
- **Data:** 08/12/2026
- **Base:** evoluído sobre `V0.2.0 — Unified Structural Analytical Core`

## 1. Resumo executivo

A V0.3.0 transforma o AKS em um ambiente interativo de modelagem estrutural tridimensional para estruturas reticuladas, mantendo o `StructuralProject` (SI, Z-up, IDs estáveis) como única fonte de verdade e preservando integralmente a identidade visual Vermelho Mineral (`#9E3B3E` / `#E5B2B3`), as duas vistas compartilhadas (`Modelo físico` e `Nós e barras`) e o suporte multilíngue (`PT-BR`, `EN`, `FR`).

## 2. Capacidades implementadas

- **Comandos transacionais e Undo/Redo:** `executeStructuralCommand`, `runStructuralTransaction` (rollback atômico sem nós órfãos) e pilha Undo/Redo reversível por `StructuralChangeSet` em [`commands.ts`](../../aks/src/lib/aks/structural/commands.ts), [`transactions.ts`](../../aks/src/lib/aks/structural/transactions.ts) e [`history.ts`](../../aks/src/lib/aks/structural/history.ts).
- **Planos de Construção (CPlane) e Grid Estrutural:** presets (`World XY/XZ/YZ`, `Top/Bottom/Front/Back/Left/Right`), customização por 3 pontos não colineares, offset paralelo, alinhamento a nó/barra, interseção raio–CPlane com guarda de paralelismo e grid dinâmico alinhado ao CPlane em [`cplane.ts`](../../aks/src/lib/aks/structural/cplane.ts).
- **Structural OSNAP, Restrições e Input Numérico:** OSNAP (`node`, `endpoint`, `midpoint`, `intersection` 3D real com rejeição de cruzamento projetado falso, `perpendicular`, `nearest`, `grid`, `origin`), políticas explícitas de conectividade (`connect-existing`, `independent-node`, `split-and-connect`), `Ortho`, `Axis Lock`, `Plane Lock`, `Direction Lock`, `Polar Tracking` e parser determinístico sem `eval()` (`4; 0; 3`, `@4; 0; 0`, `c:4; 2; 0`, `4000 mm`, `45 deg`) em [`snap.ts`](../../aks/src/lib/aks/structural/snap.ts) e [`numeric-input.ts`](../../aks/src/lib/aks/structural/numeric-input.ts).
- **Criação, Seleção, Transformações e Topologia:** `Add Node`, `Add Member`, `Polyline Members`, seleção multi/filtro/Window (E→D) vs Crossing (D→E)/incidente/componente/inversão, `Move` com deduplicação de nós compartilhados, `Copy` sem copiar `GlobalId` IFC, `Rotate` 3D, `Mirror` preservando referenciais ortonormais dextrógiros, `Array` (`Linear`, `Rectangular`, `Spatial`, `Polar`), `Split Member` (com bloqueio para propriedades não transferíveis), `Merge Nodes` (com guarda contra barras degeneradas e apoios/cargas conflitantes) e `Delete` com política explícita.
- **Edição de entidades derivadas de IFC:** fonte IFC imutável, registro em `model.modifications`, diagnóstico `modified-from-ifc`, indicador visual no Inspector e restauração segura `restore-ifc-entity`.
- **Organização, Rótulos e Geradores Paramétricos:** grupos estruturais (criar, renomear, atribuir, remover, selecionar, visibilidade), renomeação e renumeração (`N001`/`M001`) preservando IDs internos, e geradores (`portal-frame`, `spatial-frame`, `truss-simple`, `truss-warren`) com preview 3D não mutante e sem fabricação de apoios, seções ou materiais.
- **Interface do Modeler:** Toolbar flutuante sobre a viewport (mantendo dimensões do canvas e pose da câmera invariantes ao alternar vistas), Command Bar com aliases estáveis e autocomplete, painel contextual por ferramenta e Status Bar (`GRID | SNAP | OSNAP | ORTHO | POLAR | CPLANE | XYZ | Units | Selected`).

## 3. Verificação automatizada e evidências

| Verificação | Resultado | Evidência |
|---|---|---|
| `npm run typecheck` | **Aprovado** (`tsc --noEmit`, 0 erros) | Terminal |
| `npm run lint` | **Aprovado** (`eslint`, 0 erros, 0 avisos) | Terminal |
| `npm test` | **87/87 aprovados** (76 da base V0.1/V0.2 + 11 grupos cobrindo os 28 casos obrigatórios da V0.3.0) | [`structural-modeler.test.mjs`](../../aks/tests/structural-modeler.test.mjs) |
| `npm run benchmark:modeler` | **Aprovado** — atualização incremental `0,032 ms` p50 vs `19,467 ms` rebuild completo em 10.000 nós/barras (~608× mais rápido) | [`modeler-benchmark.json`](evidence/modeler-benchmark.json) |
| `npm run build` | **Aprovado** (Next.js 16.4.6 Turbopack) | Terminal |
| `npm run test:modeler:browser` | **Aprovado** — 0 erros de console/página, 0 violações Axe WCAG 2.2 AA (Desktop PT-BR claro, IFC editado/restaurado, Tablet FR escuro 0px overflow, Desktop EN escuro) | [`modeler-browser.json`](evidence/modeler-browser.json) |
| `npm run test:structural:browser` | **Aprovado** — regressão V0.2 integral (incluindo invariância de câmera e mesmo canvas WebGL) | [`browser.json`](../v02/evidence/browser.json) |
| `npm run test:aks` | **Aprovado** — regressão V0.1 integral, 0 violações Axe, 0px overflow mobile 375px | Terminal |
| `GEOGEN_STATIC_EXPORT=1 npm run build` + `AKS_TEST_STATIC=1` | **Aprovado** — build estático `aks/out` e verificação Playwright + Axe aprovados | [`static-modeler-browser.json`](evidence/static-modeler-browser.json) |
| `npm run test:ifc-reference` | **Bloqueado (esperado)** — oráculo externo `test-results/v012/corpus/oracle/2x3-architecture.json` permanece ausente do checkout e não foi fabricado | [`check-ifc-reference.mjs`](../../aks/scripts/check-ifc-reference.mjs) |
| Tablet físico | **Pendente** — validado em emulação touch 768×1024; homologação em dispositivo físico permanece aberta | — |

### Capturas de evidência

- [Polilinha, Split, Undo/Redo e Grupos (PT-BR claro)](evidence/01-modeler-polyline-split-pt-light.png)
- [Preview não mutante de gerador paramétrico (Pórtico Espacial)](evidence/02-generator-preview-spatial-frame.png)
- [Pórtico Espacial confirmado e inspecionado](evidence/03-spatial-frame-committed.png)
- [Edição de nó derivado de IFC com badge de divergência e restauração](evidence/04-ifc-derived-modified.png)
- [Emulação tablet touch, CPlane, tema escuro e francês](evidence/05-modeler-tablet-fr-dark.png)
- [Workspace em inglês e tema escuro](evidence/06-modeler-en-dark.png)

## 4. Documentação e preparação para V0.3.1

- [Structural Modeler & Future Section Engine — V0.3.1](../STRUCTURAL_MODELER.md)
- [Comandos, Transações e Undo/Redo](../STRUCTURAL_COMMANDS.md)
- [Planos de Construção, Grid, OSNAP e Input Numérico](../STRUCTURAL_PRECISION_AND_SNAPPING.md)
- [Transformações, Topologia e Geradores](../STRUCTURAL_TRANSFORMATIONS.md)
- [Benchmarks Estruturais V0.2 & V0.3](../STRUCTURAL_BENCHMARKS.md)
