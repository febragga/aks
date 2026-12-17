# AKS V0.4.3 — Baseline Audit (`Load Transfer Engine`)

- **Data:** 16/12/2026
- **Branch de desenvolvimento:** `feat/load-transfer-engine`
- **Commit-base (`main`):** `61829e1ee66e9d9d0aa104f285aba8496e38d91a` (`release: finalize AKS v0.4.2 roadmap and homepage for main`)
- **Versão do pacote na baseline:** `aks@0.4.2`
- **Working tree na abertura:** limpo (sem alterações locais não commitadas descartadas)

---

## 1. Resultados Reproduzidos da Baseline (`V0.4.2`)

| Verificação | Comando | Resultado | Detalhe |
|---|---|---|---|
| Lint | `npm run lint` | **PASS** | `0` erros, `0` avisos |
| TypeScript | `npm run typecheck` | **PASS** | `0` erros (`tsc --noEmit`) |
| Suíte unitária | `npm test` | **PASS** | **`217/217`** testes em `30` arquivos (`2,81 s`) |
| Build Next.js | `npm run build` | **PASS** | `8` páginas estáticas geradas (`Next.js 16.4.6`) |

---

## 2. Inventário Técnico da Infraestrutura Herdada

### 2.1 Modelo Canônico & Persistência (`model.ts`, `serialization.ts`, `transactions.ts`)
- `StructuralProject` permanece em `schemaVersion: 1`, `units: "SI"`, `coordinateSystem: "right-handed-z-up"`.
- `StructuralModel` possui `nodes`, `members`, `surfaces` (`LegacyStructuralSurface | PlanarStructuralSurface`), `surfaceSections` (`family: "homogeneous-constant"`), `sections`, `materials`, `connections`, `rigidLinks`, `supports`, `releases`, `loadCases`, `loads`, `combinations`, `groups`, `modifications`.
- `StructuralLoadAction` já inclui uma variante inicial `{ type: "surface"; pressurePa: Vector; regionM?: readonly Vector[] }`, atualmente marcada como `"load-unsupported"` em `loads/query.ts:115`.
- `StructuralLoad` já inclui `caseId`, `target: { kind: "node" | "member" | "surface" | "model"; id }`, `frame: "global" | "local" | Frame`, `sourceActionId`, `notes` e `declared`.
- `StructuralChangeSet` em `transactions.ts` já suporta reversibilidade completa para `loads`, `loadCases`, `combinations`, `surfaces` e `surfaceSections`.

### 2.2 Superfícies Analíticas (`surfaces/geometry.ts`, `surfaces/engine.ts`)
- Contornos planares orientados (`outer` CCW, `openings` CW), referencial local ortonormal dextrógiro (`frame`), `surfaceToWorld`/`surfaceToLocal`, `evaluateSurfaceGeometry` (área bruta/líquida, centroide local/global, inclinação, azimute), `evaluateSurfaceSection` (espessura, densidade, massa e peso superficial informativo) e `evaluateSurfaceConnection` (vínculos `node`/`member`/`surface` com `domain`, `memberInterval`, `eccentricityM`, `continuity`, `confirmation`).
- **Limitações herdadas da V0.4.2 relevantes para a V0.4.3:**
  1. `SurfaceSection` suporta apenas `family: "homogeneous-constant"` (sem camadas múltiplas declaradas para `LTR-06`).
  2. `surfaces/geometry.ts` possui teste ponto-em-polígono e interseção de segmentos, mas **não** possui clipping booleano 2D polígono–polígono, subtração de aberturas para regiões parciais, recorte de segmentos contra domínios com furos nem decomposição em triângulos para integração analítica de pressões lineares/constantes.
  3. `loads/query.ts` rejeita `action.type === "surface"` com `load-unsupported` e `self-weight` aceita apenas escopo de membros (`all-members` / `members`).
  4. `validation/readiness.ts` mantém `loadTransferReady: input.hasSurfaces ? false : "not-applicable"` com bloqueio fixo `"surface-load-transfer-pending-v043"`.

### 2.3 Cargas, Conectividade, Validação e Visualização
- `loads/resultants.ts`: `pointResultant`, `lineResultant` e `sumResultants` (somatório compensado de Neumaier em 6 componentes `[Fx, Fy, Fz, Mx, My, Mz]`). Reutilizável diretamente para verificação de conservação!
- `connectivity/`: grafo topológico 0D–1D–2D (`graph.ts`), fingerprints granulares (`computeTopologicalFingerprint`, `computeKinematicFingerprint`, `computeMechanicalFingerprint` em `validation/fingerprint.ts`).
- `validation/`: `ValidationEngine` com **`67` regras modulares** (`REF`, `GEO`, `SEC`, `MAT`, `BND`, `LOD`, `IFC`, `CON`, `SRF`) e `Readiness Gate` mantendo `meshReady: false`, `numericalStabilityVerified: false`, `solverReady: false`.
- `features/viewer/`: `surface-layer.ts`, `load-layer.ts`, `load-graphics-cache.ts`, `viewport.tsx`, `surface-workspace.tsx`, `load-workspace.tsx`, `structural-project.tsx` e `dual-view.ts` (`reservedLayers`).

---

## 3. Pré-requisitos e Bloqueadores

- **Nenhum bloqueador fundamental encontrado:** a V0.4.2 entregue em `61829e1` fornece superfícies planares validadas, aberturas passantes, conexões `member`/`node`/`surface` confirmadas, Material Engine e Load Cases/Combinations funcionais.
- **Extensões aditivas necessárias na V0.4.3 (sem quebra de compatibilidade):**
  1. Evolução aditiva de `StructuralLoad`, `StructuralLoadAction`, `SurfaceSection` (multilayer opcional) em `model.ts` e `serialization.ts` preservando `schemaVersion: 1`.
  2. Novo motor puro `aks/src/lib/aks/structural/load-transfer/` desacoplado de React/Three.js.
  3. Extensão dos comandos de carga (`loads/commands.ts`), `ValidationEngine` (`LTR-001`–`LTR-008`), `ValidationReadiness` (5 novos gates + `loadTransferReady` real) e camada visual + workspace (`LTR-15`).
