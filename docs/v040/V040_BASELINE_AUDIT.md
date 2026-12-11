# AKS V0.4.0 — Structural Validation Engine: Baseline Audit

- **Data da auditoria:** 11/12/2026
- **Commit de referência na `main`:** `e84a4eb` (`feat(ui): update homepage, viewer preset launch, and roadmap to V0.3.5`)
- **Branch de trabalho:** `feat/structural-validation-engine` (preservando correções locais de UI em commit isolado sem alterar `main`)
- **Versão efetiva de baseline:** `aks@0.3.5` (`V0.3.5 — Dual View System`, `schemaVersion: 1`, `solverReady: false`)
- **Ambiente verificado:** Windows / Node.js `>=22.14.0` / Next.js `16.4.6` / React `19.3.0` / Three.js `0.187.0` / `web-ifc 0.0.81`

---

## 1. Reprodução real da suíte de baseline

Todos os comandos abaixo foram executados diretamente antes de qualquer implementação da `V0.4.0`:

| Verificação | Comando | Resultado reproduzido |
|---|---|---|
| TypeScript | `npm run typecheck` | **PASS** (`0` erros) |
| ESLint | `npm run lint` | **PASS** (`0` erros) |
| Testes unitários | `npm test` | **PASS** (`184` aprovados, `0` reprovados, `0` ignorados em `27` arquivos) |
| Referência IFC (buildingSMART + IfcOpenShell 0.8.5) | `npm run test:ifc-reference` | **PASS** (`5/5`: `2x3-architecture`, `4-opening`, `4-structural`, `4-hvac`, `43-bridge`; `0` mismatches) |
| Referência IFC de carregamentos | `npm run test:loads-ifc-reference` | **PASS** (`5/5` aprovados) |
| Build de produção Next.js | `npm run build` | **PASS** (rotas `/`, `/viewer` geradas sem erros) |
| Regressão browser AKS | `npm run test:aks` | **PASS** (`0` erros, `0` violações Axe, `0px` overflow) |
| Regressão browser Modeler | `npm run test:modeler:browser` | **PASS** (`0` erros, `0` violações Axe) |
| Regressão browser Dual View | `npm run test:dual-view:browser` | **PASS** (`0` erros, `0` violações Axe) |

---

## 2. Auditoria da arquitetura existente (`StructuralProject`)

### 2.1 Núcleo canônico (`aks/src/lib/aks/structural/`)

- **Modelo canônico (`model.ts`):** `StructuralProject` (`schemaVersion: 1`, `units: "SI"`, `coordinateSystem: "right-handed-z-up"`, `toleranceM: 1e-8`) com `nodes`, `members`, `surfaces` (contrato 2D reservado), `sections`, `materials`, `connections`, `supports`, `releases`, `loadCases`, `loads`, `combinations`, `physicalAssociations`, `retained`, `importDiagnostics`, `groups` e `modifications`.
- **Geometria e indexação (`geometry.ts`, `spatial-index.ts`):** Álgebra vetorial SI Z-up, frames dextrógiros (`memberGeometry`), projeção ponto–segmento, distância mínima segmento–segmento (`segmentSegmentClosestPoints`) e índice espacial incremental 3D (`IncrementalStructuralIndex`) com buckets de nós e AABBs de barras.
- **Section Engine (`sections/engine.ts`, `sections/geometry.ts`, `sections/dxf-*.ts`):** 13 famílias paramétricas + importador DXF ASCII em Web Worker, validação de contornos/vazios (`validateContours`), integração compensada, eixos principais e torção Saint-Venant nas famílias verificadas. Empenamento ($C_w$), áreas efetivas de cisalhamento e módulos plásticos permanecem explicitamente indisponíveis.
- **Material Engine (`materials/engine.ts`, `materials/member.ts`, `materials/ifc-material.ts`):** Motor isotrópico de 6 pares elásticos ($E, G, \nu, K$), validação de consistência elástica ($\le 0{,}5\%$ info, $\le 5\%$ warning, $> 5\%$ error), relação $\gamma = \rho g$, dilatação térmica, resistências declaradas e rigidezes de barras ($EA, EI_y, EI_z, EI_{yz}, GJ$) considerando `section.placement?.rotationRad` e `member.sectionRotationRad`.
- **Vínculos e carregamentos (`supports/conditions.ts`, `loads/query.ts`, `loads/span.ts`, `loads/resultants.ts`):** Apoios 6-GDL (fixo, livre, mola, orientados), liberações nas extremidades (`start`/`end`), cargas pontuais, distribuídas (com projeção opcional), térmicas e peso próprio declarativo, casos e combinações lineares com resultantes (soma de Neumaier).
- **Comandos, transações e persistência (`commands.ts`, `transactions.ts`, `history.ts`, `serialization.ts`):** Command Bus unificado com `StructuralChangeSet` reversível, rollback atômico, pilha Undo/Redo de 100 níveis e serialização estrita `*.aks.json` (`schemaVersion: 1`).
- **Adaptador IFC e Dual View (`ifc-adapter.ts`, `discrepancies.ts`, `selection-bridge.ts`, `dual-view.ts`):** Preserva `SourceReference` (`sourceId`, `className`, `expressId`, `globalId`), `PhysicalAssociation` (relações N:M permitidas), inspeção de discrepâncias físico–analíticas (`inspectDiscrepancies`) e `reservedLayers.validation = 20` pronta para consumo na viewport.

### 2.2 Validações existentes antes da V0.4.0 e lacunas identificadas

O módulo `query.ts` (`getDiagnostics()`) já executava verificações básicas dispersas (posição não finita, nós coincidentes/isolados, barras curtas/duplicadas, frame inválido, seção/material ausentes ou inválidos), mas **sem**:

1. Engine centralizada com registro modular de regras (`ValidationRuleRegistry`), perfis de validação, estados explícitos (`passed` / `failed` / `not-applicable` / `not-executed` / `inconclusive`) e IDs determinísticos independentes da ordem das entidades.
2. Política centralizada de tolerâncias (`ValidationTolerance`) distinguindo barra degenerada (`GEO-003`) de barra curta legítima (`GEO-004`), sobreposição parcial/colinear (`GEO-006`), interseções 3D sem conexão (`GEO-007`), inconsistência de escala (`GEO-010`) e verificação explícita de ortogonalidade/normalização/dextrogiro do referencial local (`GEO-008`).
3. Verificação formal do tensor de inércia ($I_y I_z - I_{yz}^2 > 0$) e regras de seção condicionadas à formulação do elemento (ex.: barra `truss` não invalidada por ausência de $J$ ou flexão).
4. Auditoria unificada de condições de contorno (`BND-*`), carregamentos/casos/combinações (`LOD-*`), integridade referencial completa (`REF-*`, incluindo IDs duplicados, referências órfãs em apoios/liberações/cargas/grupos/combinações/associações) e consistência IFC físico–analítica (`IFC-*`).
5. Infraestrutura de correções transacionais controladas (`ValidationFix`) com prévia, verificação de precondições/revisão, Undo/Redo e revalidação automática.
6. Gate formal de prontidão (`modelValid` separado de `solverReady: false`) e painel dedicado de validação na interface com filtros, inspector de ocorrências e estados (`up-to-date` / `outdated`).

---

## 3. Verificação do FIX-M05

- **Status confirmado:** **Encerrado e verificado na baseline `V0.3.5`**.
- **Evidência reproduzida em código e testes:** `aks/tests/instance-updates.test.mjs` (`1/1` PASS em `npm test`) valida diretamente `createPhysicalSectionsLayer`: alterações de cor atualizam exclusivamente `instanceColor` com `0` reconstruções de geometria (`geometryBuilds` constante), `0` escritas de `instanceMatrix` (`matrixWrites` constante) e `determinant > 0`, além de `geometries === 0` após `dispose()`.
- **Impacto na V0.4.0:** Nenhum bloqueio remanescente para a Validation Engine; manter a suíte `instance-updates.test.mjs` intacta como guarda de regressão.

---

## 4. Limitações conhecidas herdadas (não bloqueantes para V0.4.0)

- `solverReady` permanece `false` (solver linear pertence à `V0.5.0`; conectividade/mecanismos completos à `V0.4.1`; superfícies/lajes à `V0.4.2`).
- `IFC4.3` permanece experimental.
- Primeira ativação fria de peso próprio em `10k` barras (`66,30 ms` p50) e FPS de Split View medidos sob ANGLE SwiftShader; validação em GPU dedicada e tablet físico permanece pendente.
- Nenhum bloqueio arquitetural impede o início imediato da `V0.4.0 — Structural Validation Engine`.
