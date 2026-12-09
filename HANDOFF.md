# HANDOFF — AKS (`Architecture, Knowledge & Structures`)

- **Estado atual** `V0.3.3 — Material Engine` (pacote `aks@0.3.3`) — **Phase C concluída com parecer `Requires corrections`** (2 achados `High`, 5 `Medium`, 2 `Low`; ver [`V033_FIX_LIST.md`](docs/v033/V033_FIX_LIST.md)).
- **Workspace** `C:/Site-AKS`, branch `feat/material-engine` sobre `d7b4826b8642d43c427d45fc22336dc5e868b271`.
- **Relatórios técnicos e revisão** [V0.2.0](docs/v02/TECHNICAL_REPORT.md) · [V0.3.0](docs/v03/TECHNICAL_REPORT.md) · [V0.3.1](docs/v031/TECHNICAL_REPORT.md) · [V0.3.2](docs/v032/TECHNICAL_REPORT.md) · [Phase C V0.3.2](docs/v032/V032_REVIEW.md) · [V0.3.3](docs/v033/TECHNICAL_REPORT.md) · [Phase C V0.3.3](docs/v033/V033_REVIEW.md) · [Fix List V0.3.3](docs/v033/V033_FIX_LIST.md)

## O que mudou na V0.3.3 — Phase C (Gemini — Auditoria Independente & Preparação V0.3.4)

- **Reprodução independente da baseline Phase B:** `npm run lint` (0 erros), `npm run typecheck` (0 erros), `npm test` (`146/146`, 0 falhas), `npm run test:ifc-reference` (`5/5` amostras buildingSMART com oráculo IfcOpenShell 0.8.5), builds normal e estático (`GEOGEN_STATIC_EXPORT=1`) e todas as suítes Playwright + Axe (`test:materials:browser`, `test:roadmap:browser`, `test:aks`, `test:sections:browser`, `test:custom-sections:browser`, mais testes estáticos de materiais e roadmap) passaram com `0` erros de console/página e `0` violações Axe.
- **Auditoria matemática, corpus IFC de 13 casos e benchmarks:** Produzidos [V033_REVIEW.md](docs/v033/V033_REVIEW.md), [V033_MATHEMATICAL_VERIFICATION.md](docs/v033/V033_MATHEMATICAL_VERIFICATION.md) (oráculos independentes + 13 cenários STEP IFC2x3/IFC4/IFC4X3_ADD2) e [V033_FIX_LIST.md](docs/v033/V033_FIX_LIST.md) (com plano verificado de expansão do catálogo brasileiro/internacional).
- **Parecer Phase C: `Requires corrections` (V0.3.3 mantida em `pending-review`, não aprovada):**
  - `REV-M01` (**High**): `evaluateMemberStiffness` (`member.ts:5-14`) ignora `section.placement?.rotationRad` (perfis IFC rotacionados via `IfcParameterizedProfileDef.Position`), trocando silenciosamente $EI_y \leftrightarrow EI_z$ em divergência com a extrusão 3D.
  - `REV-M02` (**High**): `interpretIfcMaterial` (`ifc-material.ts:71-85`) bloqueia 100% dos materiais IFC2x3 com `IfcMechanicalMaterialProperties` (pois IFC2x3 não tem `IfcMaterial.Category`) e categorias descritivas/localizadas IFC4 (`"Structural Steel"`, `"Concreto"`, etc.) como `constitutiveModel: "unspecified"` / `analysis.ePa = undefined`.
  - `REV-M03`–`REV-M07` (**Medium**): `material.appearance.colorHex` ignorado na viewport (`physical-sections-layer.ts:30-35`); ruído numérico `EIyz = -3,64e-9 N·m²` exibido em perfil `I` simétrico; rebuild integral de buffers WebGL de prismas em edições apenas de material/cor (`viewport.tsx:862-869`); pares `(E, K)` e `(K, ν)` ausentes + status `"incomplete"` em aviso de inconsistência (`0,5% < δ ≤ 5%`); catálogo limitado a 3 materiais (zero normas brasileiras) e melhorias de UX no editor e gráfico linear.
- **Preparação arquitetônica preliminar da V0.3.4 — Loads & Supports:** Criados [V034_PRELIMINARY_ARCHITECTURE.md](docs/v034/V034_PRELIMINARY_ARCHITECTURE.md), [V034_LOADS_DATA_CONTRACT_DRAFT.md](docs/v034/V034_LOADS_DATA_CONTRACT_DRAFT.md) e [V034_DEPENDENCY_MATRIX.md](docs/v034/V034_DEPENDENCY_MATRIX.md) (nenhum código de produção da V0.3.4 implementado).
- **Próximo passo:** Codex aplicar [`docs/v033/V033_FIX_LIST.md`](docs/v033/V033_FIX_LIST.md) (`FIX-M01`–`FIX-M07`) e revalidar para aprovar a `V0.3.3` antes de iniciar a `V0.3.4`.

## O que mudou na V0.3.3 — Phase B

- A Material Engine avalia elasticidade isotrópica e calcula propriedades de barras prismáticas com as seções existentes. Materiais têm definições compartilhadas, revisão, histórico e evidência IFC. O arquivo de projeto permanece no schema 1, e a biblioteca portátil tem formato próprio.
- IFC2x3 e IFC4 preservam unidade e valor de origem, associações e composições. IFC4.3 permanece experimental. A biblioteca em PT-BR, EN e FR inclui editor, comparação, gráfico elástico, atribuição múltipla e persistência local. A vista por material cobre linhas analíticas e prismas derivados.
- O oráculo sintético correto de rigidez axial é `4e9 N`. O benchmark cobre 100, 1.000 e 10.000 membros. [Matemática](docs/v033/V033_MATHEMATICAL_VERIFICATION.md) · [Benchmark](docs/MATERIAL_BENCHMARKS.md)
- Lint, TypeScript, 146 testes unitários, builds normal e estático e cinco referências IFC passaram. A verificação em navegador cobriu AKS, núcleo estrutural, modelador, seções, DXF, materiais e Roadmap. [Comandos e resultados](docs/v033/TECHNICAL_REPORT.md#verificações)
- A Phase C deve revisar limites numéricos, casos IFC e comportamento em tablet físico. A V0.3.4 pode consumir massa e peso de barra para gerar cargas explícitas, com uma política de gravidade, offsets e identidade de cargas. [Handoff](docs/v033/V033_GEMINI_REVIEW_HANDOFF.md)

## O que mudou na V0.3.3 — Phase A (Gemini)

- **Auditoria, pesquisa e especificação completa (9 documentos em `docs/v033/`):** `V033_AUDIT.md`, `V033_RESEARCH.md`, `V033_IMPLEMENTATION_PLAN.md`, `V033_MATERIAL_DATA_CONTRACT.md`, `V033_MATHEMATICAL_SPECIFICATION.md`, `V033_IFC_COMPATIBILITY_MATRIX.md`, `V033_UI_SPECIFICATION.md`, `V033_ACCEPTANCE_TESTS.md` e `V033_CODEX_HANDOFF.md`. Núcleo matemático da Material Engine não foi implementado nesta fase (responsabilidade do Codex na Phase B).
- **Roadmap oficial atualizada e Roadmap UI no site:** [ROADMAP.md](ROADMAP.md) e [aks/src/lib/aks/roadmap.ts](aks/src/lib/aks/roadmap.ts) unificados com verificação automática 1:1 ([aks/tests/roadmap.test.mjs](aks/tests/roadmap.test.mjs)), incorporando as 5 macrofases e 19 etapas (incluindo `V0.7.1`–`V0.7.4` coordenação MEP/aberturas e `V0.8.0` intercâmbio IFC/BCF). Modal nativo `<dialog>` acessível (`RoadmapDialog`) acionado pela navegação e por acesso direto `/#roadmap`, traduzido em PT-BR/EN/FR, temas claro/escuro e responsivo.
- A especificação original da Phase A permanece em [V033_CODEX_HANDOFF.md](docs/v033/V033_CODEX_HANDOFF.md).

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
