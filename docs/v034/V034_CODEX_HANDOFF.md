# AKS V0.3.4 — Handoff Executável para o Codex (Phase B)

- **Projeto:** `AKS — Architecture, Knowledge & Structures` (`C:/Site-AKS`)
- **Branch de trabalho:** `feat/loads-supports` (base `main` em `f88320c`, pacote `aks@0.3.3`)
- **Responsabilidade do Codex (Phase B):**
  1. Executar integralmente o **Gate de Correções da V0.3.3** (`FIX-M01`–`FIX-M09`, com adiamento formal documentado apenas de `FIX-M05` para `V0.3.5`).
  2. Implementar o núcleo computacional, comandos, adaptador IFC, camada 3D, UI/UX, testes e benchmarks da **V0.3.4 — Loads & Supports**.
  3. Deixar `V0.3.4` em `pending-review` (para auditoria independente Phase C do Gemini) e entregar `docs/v034/TECHNICAL_REPORT.md` + `docs/v034/V034_GEMINI_REVIEW_HANDOFF.md`.

> **Este handoff é autocontido.** Leia os documentos consolidados de `docs/v034/` listados abaixo; não depende de recuperação do histórico de conversa.

---

## 1. Mapa de Especificação Consolidada (`docs/v034/`)

| Documento | Conteúdo obrigatório para implementação |
|---|---|
| [`V034_BASELINE.md`](V034_BASELINE.md) | Baseline reproduzida (`f88320c`, `146/146` testes, `lint=0`, `typecheck=0`). |
| [`V034_AUDIT.md`](V034_AUDIT.md) | Inventário de arquivos existentes e 6 correções sobre os rascunhos preliminares. |
| [`V034_V033_CORRECTION_GATE.md`](V034_V033_CORRECTION_GATE.md) | Matriz completa `FIX-M01`–`FIX-M09` + **Política de 3 níveis para `FIX-M02`** (proibido inferir isotropia silenciosa em IFC2x3 sem `Category`!). |
| [`V034_RESEARCH.md`](V034_RESEARCH.md) | Benchmarking CAE (Robot, SAP2000, RFEM, SCIA, CYPE, Eberick, PyNite, OpenSees, Code_Aster, FreeCAD) + ABNT NBR 8681:2025, NBR 6120:2019, NBR 6123:2023. |
| [`V034_LOADS_DATA_CONTRACT.md`](V034_LOADS_DATA_CONTRACT.md) | Contratos TypeScript retrocompatíveis (`schemaVersion: 1`, `tx..rz`, `unknown`, `Support`, `MemberRelease`, `LoadCase`, `StructuralLoad`, `LoadCombination`, `StructuralChangeSet`). |
| [`V034_COORDINATE_CONVENTIONS.md`](V034_COORDINATE_CONVENTIONS.md) | 4 sistemas de coordenadas, independência `L` vs `S`, **reflexão polar vs axial (forças vs momentos)**, `lengthMetric` projetado explícito e políticas por comando. |
| [`V034_MATHEMATICAL_SPECIFICATION.md`](V034_MATHEMATICAL_SPECIFICATION.md) | Decomposição axial/excêntrica de `endOffsetsM`, Self-Weight Engine (`q=ρ·A·g·f`), resultantes fechadas trapezoidais, deformação térmica livre (sem forças térmicas) e anti-duplicação. |
| [`V034_IFC_COMPATIBILITY_MATRIX.md`](V034_IFC_COMPATIBILITY_MATRIX.md) | Entidades IFC2x3/IFC4/IFC4.3, `convertInterval` p/ `DEGREE_CELSIUS`, `ProjectedOrTrue`, `IfcRelAssignsToGroupByFactor`, preservação de `unknown` e `retained`. |
| [`V034_UI_SPECIFICATION.md`](V034_UI_SPECIFICATION.md) | Paleta semântica (sem colisão com `#9E3B3E`), simbologia 3D, painéis, managers, Self-Weight Inspector, Command Bar PT-BR/EN/FR e isolamento de `useMemo` da camada 3D. |
| [`V034_IMPLEMENTATION_PLAN.md`](V034_IMPLEMENTATION_PLAN.md) | Ordem exata das Fases 0 a 6. |
| [`V034_ACCEPTANCE_TESTS.md`](V034_ACCEPTANCE_TESTS.md) | Oráculos independentes e critérios objetivos de aceite. |

---

## 2. Regras Invioláveis de Engenharia (Zero Compromisso)

1. **Gate V0.3.3 primeiro:** Resolva `FIX-M01`–`FIX-M04`, `FIX-M06`–`FIX-M09` antes de iniciar a V0.3.4. Em `FIX-M02`, **NUNCA** inferir `linear-isotropic` para material IFC sem categoria apenas por conter $E, \nu$ escalares (aplicar confirmação explícita do usuário + `warning:unconfirmed-constitutive-model`).
2. **Sem quebra de `schemaVersion: 1`:** Manter `DegreeOfFreedom = "tx" | "ty" | "tz" | "rx" | "ry" | "rz"`, `{ type: "unknown" }` e compatibilidade total com arquivos `*.aks.json` das versões `V0.2.0`–`V0.3.3`.
3. **Sem solver nem forças nodais equivalentes:** Proibido implementar matriz de rigidez global, condensação de liberações, forças nodais equivalentes de engastamento perfeito, reações, esforços internos, deslocamentos, análise de estabilidade global por rank, não linearidade, gerador automático de vento, tabelas normativas automáticas ou cargas de superfície FEM.
4. **Polares vs Axiais sob espelhamento:** Força $\vec{F}' = R\vec{F}$ (local: $(f_x, -f_y, f_z)$); Momento $\vec{M}' = -R\vec{M}$ (local: $(-m_x, +m_y, -m_z)$).
5. **Eixos da barra ≠ rotação da seção:** Girar `sectionRotationRad` **nunca** gira cargas `frame: "local"` nem `MemberRelease`.
6. **Projeção explícita:** `lengthMetric: { kind: "projected", projectionAxis }` sempre desacoplado de `frame`; nunca inferir direção de projeção de vetor variável; emitir `warning:projected-load-parallel-to-member` quando $\kappa_{\text{proj}} \le 10^{-8}$.
7. **Offsets excêntricos bloqueados:** Nunca usar $\|\mathbf{P}'_B - \mathbf{P}'_A\|$ para offsets não colineares; bloquear `clear-span` e emitir `warning:unsupported-eccentric-offset`.
8. **Temperatura em `°C`:** Usar `convertInterval` (ignorando `siOffset: 273.15`) para $\Delta T$; nunca somar força térmica fictícia ao equilíbrio estático externo.
9. **Peso próprio declarativo:** Persistir `SelfWeightAction`, derivar `DerivedMemberSelfWeight` sob demanda; `error` para duplicação intra-caso, `warning` para sobreposição em combinação, e **nunca** erro automático por coexistir com carga permanente manual `dead`.
10. **Roadmap de 19 marcos preservada:** Manter sincronização 1:1 entre `ROADMAP.md` e `aks/src/lib/aks/roadmap.ts` (verificada por `tests/roadmap.test.mjs`). Manter as 4 etapas MEP (`V0.7.1`–`V0.7.4`) como `planned`.
11. **Zero dependências externas desnecessárias e sem modificações fora de `C:/Site-AKS`.**

---

## 3. Comandos obrigatórios de verificação na conclusão da Phase B

```powershell
cd C:\Site-AKS\aks
npm run lint
npm run typecheck
npm test
npm run test:ifc-reference
npm run build
npm run test:loads:browser
npm run test:materials:browser
npm run test:roadmap:browser
npm run test:aks
npm run test:sections:browser
npm run test:custom-sections:browser
$env:GEOGEN_STATIC_EXPORT="1"; npm run build
$env:AKS_TEST_STATIC="1"; npm run test:loads:browser; npm run test:materials:browser; npm run test:roadmap:browser
node --experimental-strip-types scripts/benchmark-loads-supports.mjs
```

Ao finalizar, produzir `docs/v034/TECHNICAL_REPORT.md` e `docs/v034/V034_GEMINI_REVIEW_HANDOFF.md` e atualizar `HANDOFF.md` (deixando `V0.3.4` em `pending-review` até a auditoria independente da Phase C).
