# HANDOFF — AKS (`Architecture, Knowledge & Structures`)

- **Estado atual:** `V0.3.0 — Structural Modeler` concluída e verificada localmente (`aks@0.3.0`).
- **Workspace:** `C:/Site-AKS` (branch `main`, base commit `c38675a` com V0.2.0 e V0.3.0 prontos no working tree; nenhum `git push` ou deploy executado).
- **Relatórios técnicos:** [V0.2.0](docs/v02/TECHNICAL_REPORT.md) · [V0.3.0](docs/v03/TECHNICAL_REPORT.md)

## O que mudou na V0.3.0

1. **Núcleo puro de modelagem (`aks/src/lib/aks/structural/`):**
   - `transactions.ts` e `history.ts`: `StructuralChangeSet` reversível, aplicação forward/inverse, transações atômicas com rollback e pilha Undo/Redo de sessão.
   - `cplane.ts`: CPlanes predefinidos (`World XY/XZ/YZ`, faces padrão) e customizados (3 pontos não colineares, offset normal, alinhamento a nó/barra), guarda de paralelismo na interseção raio–CPlane e grid estrutural dinâmico.
   - `numeric-input.ts`: parser numérico determinístico sem `eval()` (`;`, vírgula decimal, `@`, `c:`, `mm`/`cm`/`m`, `deg`/`rad`).
   - `spatial-index.ts`: `IncrementalStructuralIndex` com atualização $O(k)$ por `StructuralChangeSet`.
   - `snap.ts`: Structural OSNAP (`node`, `endpoint`, `midpoint`, `intersection` 3D real com rejeição de cruzamento aparente, `perpendicular`, `nearest`, `grid`, `origin`), restrições (`Ortho`, `Axis Lock`, `Plane Lock`, `Direction Lock`, `Polar Tracking`) e política explícita de conectividade (`connect-existing`, `independent-node`, `split-and-connect`).
   - `selection.ts`: filtros, Window (E→D) vs Crossing (D→E), incidentes, componente conexo, grupos e inversão.
   - `generators.ts`: geradores paramétricos complementares (`portal-frame`, `spatial-frame`, `truss-simple`, `truss-warren`) com preview não mutante e sem fabricação de apoios/seções/materiais.
   - `commands.ts`: Command Bus unificado (`create-polyline`, `move-entities`, `copy-entities`, `rotate-entities`, `mirror-entities`, `array-entities`, `split-member`, `merge-nodes`, `delete-entities`, `rename-entity`, `renumber-entities`, grupos, `restore-ifc-entity`, `generate-structure`) mantendo `applyStructuralCommand` retrocompatível.
   - `command-bar.ts` e `interaction.ts`: aliases estáveis, autocomplete multilíngue, máquina de estados formal e preview dinâmico não mutante.
   - `model.ts`, `query.ts` e `serialization.ts`: extensão retrocompatível de `schemaVersion: 1` com `groups`, `modifications` (edição controlada sobre IFC) e `modeling` (`cplane`, `grid`, `polarIncrementDeg`).
2. **Viewport e interface (`aks/src/features/viewer/`):**
   - `structural-workspace.ts`: integração completa de histórico, multi-seleção, CPlane, grid, OSNAP, máquina de estados, Command Bar e índice incremental.
   - `structural-scene.ts`, `structural-layer.ts`, `viewport.tsx`: inversa exata `modelPosition`/`modelDirection`, grid de CPlane, preview/rubber-band temporário, multi-seleção destacada e raycast de autoria sem alterar dimensões do canvas na troca de vistas.
   - `structural-modeler-ui.tsx`, `structural-project.tsx`, `viewer.tsx`, `structural-copy.ts`, `globals.css`: Toolbar de autoria, Command Bar, painel contextual, Status Bar, gestão de grupos, renumeração, badge e restauração de edições sobre IFC, 100% paridade PT-BR/EN/FR.
3. **Verificação, benchmarks e documentação:**
   - `tests/structural-modeler.test.mjs`, `scripts/benchmark-modeler.mjs`, `scripts/verify-modeler.mjs`.
   - `docs/STRUCTURAL_MODELER.md` (inclui `Future Section Engine — V0.3.1`), `docs/STRUCTURAL_COMMANDS.md`, `docs/STRUCTURAL_PRECISION_AND_SNAPPING.md`, `docs/STRUCTURAL_TRANSFORMATIONS.md`, `docs/STRUCTURAL_BENCHMARKS.md`, `docs/v03/TECHNICAL_REPORT.md`, `ARCHITECTURE.md`, `DATA_SCHEMA.md`, `ROADMAP.md`, `ADR.md`.

## Verificações executadas

- `npm run typecheck`: aprovado (0 erros).
- `npm run lint`: aprovado (0 erros, 0 avisos).
- `npm test`: **87/87** aprovados (76 V0.1/V0.2 + 11 suítes cobrindo todos os 28 casos obrigatórios da V0.3.0).
- `npm run benchmark:modeler`: aprovado (`docs/v03/evidence/modeler-benchmark.json`); índice incremental `0,032 ms` p50 vs `19,467 ms` rebuild completo em 10.000 nós/barras (~608× mais rápido).
- `npm run build` e `GEOGEN_STATIC_EXPORT=1 npm run build`: ambos aprovados.
- `npm run test:aks`, `npm run test:structural:browser`, `npm run test:modeler:browser` e `AKS_TEST_STATIC=1 node scripts/verify-modeler.mjs`: todos aprovados com 0 erros de console/página e 0 violações Axe WCAG 2.2 AA.

## Limitações conhecidas e bloqueios externos

- `npm run test:ifc-reference`: bloqueado antes das comparações porque o oráculo externo `test-results/v012/corpus/oracle/2x3-architecture.json` e o corpus associado não existem no checkout (não fabricado).
- Validação em tablet físico segue pendente (verificado via emulação touch 768×1024 no Playwright).
- A camada WebGL principal (`LineSegments2`/`Points`) ainda reconstrói buffers ao confirmar um commit; o preview em tempo real utiliza camada temporária dedicada.

## Próximo passo

1. Revisão humana e decisão sobre commit/push das etapas V0.2.0 + V0.3.0 em `febragga/aks`.
2. Iniciar **V0.3.1 — Section Engine** (perfis paramétricos, catálogos versionados, cálculo de propriedades geométricas e extrusão derivada sobre os contratos preservados em `model.ts`).
