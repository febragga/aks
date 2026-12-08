# HANDOFF — AKS (`Architecture, Knowledge & Structures`)

- **Estado atual** `V0.3.2 — Custom Sections`, pacote `aks@0.3.2`.
- **Workspace** `C:/Site-AKS`, consolidado em `main` (incluindo V0.3.1 — Section Engine, V0.3.2 — Custom Sections e correções pós-revisão Phase C `REV-01`–`REV-07`).
- **Relatórios técnicos e revisão** [V0.2.0](docs/v02/TECHNICAL_REPORT.md) · [V0.3.0](docs/v03/TECHNICAL_REPORT.md) · [V0.3.1](docs/v031/TECHNICAL_REPORT.md) · [V0.3.2](docs/v032/TECHNICAL_REPORT.md) · [Revisão Phase C](docs/v032/V032_REVIEW.md) · [Verificação matemática](docs/v032/V032_MATHEMATICAL_VERIFICATION.md)

## O que mudou na V0.3.2

- Importação DXF ASCII em worker, com unidade confirmada, transformação OCS/WCS, tesselação por flecha, seleção de camadas e entidades, diagnóstico topológico e reparo explícito de gaps.
- Seções personalizadas com proveniência, biblioteca pessoal, substituição transacional de geometria, atribuição, extrusão e persistência. [Fluxo e exemplos](docs/CUSTOM_SECTION_ENGINE.md)
- Revisão independente Phase C e correções `REV-01`–`REV-07`: tolerâncias baseadas estritamente em pontos sobre o contorno com retificação de `bulge` raso, preservação de orientação no plano XZ/vista Frontal, propriedades `yc`/`zc`/`I*,O` e marcador de preview referenciados à origem CAD (`referenceOriginM`), preservação de `VERTEX` Z em `POLYLINE` R12, tesselação adaptativa para placas multifuradas e compatibilidade DXF ampliada (`ansi_1252` case-insensitive, grupos `-5..-1`, `LWPOLYLINE` sem `90`, vértice de fechamento duplicado com `bulge`, `ARC 0°→360°`). Veredito pós-correção: **Approved with limitations**.
- A próxima etapa é V0.3.3 — Material Engine. A homologação com exportações reais de aplicações CAD e em tablet físico permanece aberta. [Revisão Phase C](docs/v032/V032_REVIEW.md) · [Fix list](docs/v032/V032_FIX_LIST.md)

### Verificações executadas na V0.3.2

- Lint, TypeScript e **130/130** testes aprovados (incluindo regressões `REV-01`–`REV-07` e probes matemáticos adversariais independentes). Builds Next.js normal e estático passaram.
- As regressões `test:aks`, `test:structural:browser`, `test:modeler:browser` e `test:sections:browser` passaram em Next.js. Os testes Structural, Modeler, Section Engine e Custom Sections passaram também no site estático. O fluxo DXF verificou seleção física e preservação de câmera e canvas, com zero violações de Axe em quatro estados. [Navegador normal](docs/v032/evidence/browser.json) · [Navegador estático](docs/v032/evidence/static-browser.json)
- As cinco comparações de IFC passaram, com 85 verificações de limites contra os oráculos IfcOpenShell 0.8.5 preservados localmente. O benchmark DXF mediu seis cenários, incluindo rejeição explícita acima do teto de vértices. [IFC independente](docs/v032/evidence/ifc-reference.json) · [Benchmark DXF](docs/CUSTOM_SECTION_BENCHMARKS.md)

## O que mudou na V0.3.1

- Núcleo TypeScript de seções com 13 famílias, subtração de vazios, integração poligonal, fórmulas analíticas, eixos principais, torção verificada por família e método individual por propriedade.
- Biblioteca, catálogo IPE, editor vetorial, atribuição múltipla, revisão compartilhada, rotação e biblioteca pessoal, integrados ao Explorer, Inspector e Undo/Redo.
- Prisma derivado no viewport com instâncias por definição. Preservação do modelo físico IFC original e exploração de perfis geométricos declarados.
- Testes unitários e fixtures independentes, Playwright com Axe e benchmark de quatro cenários. [Contratos e exemplos](docs/SECTION_ENGINE.md) · [Benchmark](docs/SECTION_BENCHMARKS.md)

### Verificações executadas na V0.3.1

- `npm run lint` e `npm run typecheck` passaram. `npm test` aprovou 99/99 testes.
- Builds Next.js normal e estático aprovados. Regressões `test:aks`, `test:structural:browser`, `test:modeler:browser` e integração `test:sections:browser` aprovadas. Modeler e Section Engine também testados com a exportação estática. [Navegador normal](docs/v031/evidence/browser.json) · [Navegador estático](docs/v031/evidence/static-browser.json)
- `npm run test:ifc-reference` comparou cinco modelos buildingSMART com os oráculos IfcOpenShell 0.8.5 recuperados do checkout local do AKG. Os hashes coincidem com os registrados na comparação original. O corpus e os oráculos estão no diretório ignorado `aks/test-results/v012/corpus/`. [Resultado da verificação independente](docs/v031/evidence/ifc-reference.json)

### Pendências da Section Engine

- A homologação em tablet físico continua aberta. Os ensaios de tablet e celular rodaram em emulação touch.
- Perfis IFC sem interpretação compatível conservam a evidência. Catálogo brasileiro, perfis compostos e métodos avançados de torção/cisalhamento precisam de fontes e validação próprias. Alterações da camada ainda recriam os buffers de instâncias.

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

## Verificações históricas da V0.3.0

- `npm run typecheck`: aprovado (0 erros).
- `npm run lint`: aprovado (0 erros, 0 avisos).
- `npm test`: **87/87** aprovados (76 V0.1/V0.2 + 11 suítes cobrindo todos os 28 casos obrigatórios da V0.3.0).
- `npm run benchmark:modeler`: aprovado (`docs/v03/evidence/modeler-benchmark.json`); índice incremental `0,032 ms` p50 vs `19,467 ms` rebuild completo em 10.000 nós/barras (~608× mais rápido).
- `npm run build` e `GEOGEN_STATIC_EXPORT=1 npm run build`: ambos aprovados.
- `npm run test:aks`, `npm run test:structural:browser`, `npm run test:modeler:browser` e `AKS_TEST_STATIC=1 node scripts/verify-modeler.mjs`: todos aprovados com 0 erros de console/página e 0 violações Axe WCAG 2.2 AA.

## Limitações registradas na V0.3.0

- `npm run test:ifc-reference`: bloqueado antes das comparações porque o oráculo externo `test-results/v012/corpus/oracle/2x3-architecture.json` e o corpus associado não existem no checkout (não fabricado).
- Validação em tablet físico segue pendente (verificado via emulação touch 768×1024 no Playwright).
- A camada WebGL principal (`LineSegments2`/`Points`) ainda reconstrói buffers ao confirmar um commit; o preview em tempo real utiliza camada temporária dedicada.
