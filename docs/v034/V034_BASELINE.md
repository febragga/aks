# AKS V0.3.4 — Baseline Técnica Reproduzível

- **Versão-alvo:** `V0.3.4 — Loads & Supports`
- **Data da coleta:** `2026-12-09`
- **Repositório:** `https://github.com/febragga/aks.git` (`C:/Site-AKS`)
- **Commit base (`main` / `origin/main`):** `f88320c` (`docs(aks): document V0.3.3 Material Engine, Phase C review, fix list, and V0.3.4 preliminary architecture`)
- **Branch de trabalho Phase A:** `feat/loads-supports` (criada limpa a partir de `f88320c`)
- **Pacote da aplicação:** `aks@0.3.3` (`C:/Site-AKS/aks/package.json`)

---

## 1. Estado do histórico Git verificado

```text
f88320c docs(aks): document V0.3.3 Material Engine, Phase C review, fix list, and V0.3.4 preliminary architecture
69f83e8 test(materials): add V0.3.3 material, IFC, and roadmap unit, browser/Axe, and benchmark suites
f3a27aa feat(materials): add V0.3.3 Material Engine, IFC material extraction, Material Library, and Roadmap UI
d7b4826 docs(aks): document V0.3.1/V0.3.2 sections, Phase C audit, verification, and evidence
3bcf3d3 test(sections): add V0.3.1/V0.3.2 unit, browser/Axe, benchmark suites and DXF examples
```

- Working tree na entrada da Phase A: **limpo** (zero modificações pendentes).
- Roadmap oficial: **19 marcos** em **5 macrofases** sincronizados 1:1 entre `ROADMAP.md` e `aks/src/lib/aks/roadmap.ts`.
- Estado real da `V0.3.3 — Material Engine`: **`pending-review`** (`Requires corrections` na Phase C — **não promovida a aprovada**).
- Estado real da `V0.3.4 — Loads & Supports`: **`planned`** (**nenhum código de produção implementado nesta fase**).

---

## 2. Reprodução empírica da baseline na entrada da Phase A

Comandos executados diretamente em `C:/Site-AKS/aks` sobre `f88320c`:

| Verificação | Comando | Código de saída | Resultado observado |
|---|---|---:|---|
| Lint | `npm run lint` | `0` | 0 erros, 0 avisos |
| TypeScript | `npm run typecheck` | `0` | 0 erros (`tsc --noEmit`) |
| Testes unitários | `npm test` | `0` | **`146/146` aprovados** (`0` falhas, `0` pulados, `6,053 s`) |
| Corpus IFC de referência *(executado em `f88320c`)* | `npm run test:ifc-reference` | `0` | `5/5` amostras buildingSMART (`mismatches: []`, IfcOpenShell 0.8.5 oracle) |
| Builds normal e estático *(executados em `f88320c`)* | `npm run build` · `GEOGEN_STATIC_EXPORT=1 npm run build` | `0` | Next.js 16.4.6 Turbopack, 8 rotas estáticas |
| Suítes Playwright + Axe *(executadas em `f88320c`)* | `test:materials:browser`, `test:roadmap:browser`, `test:aks`, `test:sections:browser`, `test:custom-sections:browser` (+ estáticos) | `0` | 0 erros de console/página, 0 violações Axe WCAG 2.2 AA |

---

## 3. Dependências e infraestrutura relevantes

- **Runtime / Framework:** Next.js `16.4.6`, React `19`, TypeScript estrito, Three.js `0.187.0`, `web-ifc 0.0.81`, Zustand, `@base-ui/react`, `lucide-react`.
- **Núcleo estrutural independente de UI/WebGL:** `aks/src/lib/aks/structural/` (`model.ts`, `geometry.ts`, `query.ts`, `commands.ts`, `transactions.ts`, `history.ts`, `serialization.ts`, `ifc-adapter.ts`, `sections/`, `materials/`).
- **Schema nativo vigente:** `StructuralProject` com `schemaVersion: 1`, unidades internas **SI**, sistema global **Z-up dextrógiro**.

---

## 4. Documentos de entrada auditados

- Governança e arquitetura: `ROADMAP.md`, `HANDOFF.md`, `ARCHITECTURE.md`, `ADR.md`, `DATA_SCHEMA.md`.
- Domínio estrutural: `docs/STRUCTURAL_CORE.md`, `docs/STRUCTURAL_PROJECT_FORMAT.md`, `docs/STRUCTURAL_COMMANDS.md`, `docs/SECTION_ENGINE.md`, `docs/CUSTOM_SECTION_ENGINE.md`, `docs/MATERIAL_ENGINE.md`, `docs/MATERIAL_CONSTITUTIVE_MODELS.md`, `docs/MATERIAL_VALIDATION.md`, `docs/IFC_MATERIAL_INTERPRETATION.md`, `docs/AKS_SOLVER_ARCHITECTURE.md`.
- Evidências V0.3.3: `docs/v033/TECHNICAL_REPORT.md`, `docs/v033/V033_REVIEW.md`, `docs/v033/V033_FIX_LIST.md`, `docs/v033/V033_MATHEMATICAL_VERIFICATION.md`.
- Rascunhos preliminares V0.3.4 (consolidados e criticados nesta Phase A): `docs/v034/V034_PRELIMINARY_ARCHITECTURE.md`, `docs/v034/V034_LOADS_DATA_CONTRACT_DRAFT.md`, `docs/v034/V034_DEPENDENCY_MATRIX.md`.
