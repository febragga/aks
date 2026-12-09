# AKS V0.3.4 — Release Assessment

- **Repository:** `https://github.com/febragga/aks`
- **Branch published:** `feat/loads-supports` (base `main`: `f88320c`; V0.3.3 fix checkpoint: `2184181`)
- **Package version:** `aks@0.3.4` (`schemaVersion: 1`, `solverReady: false`)
- **Published site note:** `https://aks.fernandobragaportfolio.com.br/` tracks `main` and has **not** been automatically merged or deployed from `feat/loads-supports`. Local build/test evidence does not replace post-merge production smoke testing.

---

## 1. Dual Independent Verdicts

| Milestone | Independent Verdict | Blocking Issues | Key Conditions / Limitations |
|---|---|---|---|
| **V0.3.3 — Material Engine** (Post-Fix) | **`Approved with limitations`** | `0` Critical, `0` High | `FIX-M01`..`FIX-M04` and `FIX-M06`..`FIX-M09` verified; `FIX-M05` formally deferred to **V0.3.5**; linear isotropic only; IFC4.3 experimental. |
| **V0.3.4 — Loads & Supports** (Phase C) | **`Approved with limitations`** | `0` Critical, `0` High | `FIX-L01`..`FIX-L04` applied and verified (`168/168` unit tests); `solverReady: false`; IFC load/support verification uses synthetic STEP fixtures (`REV-L05` conservative `$` rejection documented); tablet/mobile verified in emulation only. |

---

## 2. Verification Gate Summary

- **Static checks:** `npm run lint` (`0` errors), `npm run typecheck` (`0` errors).
- **Automated unit & contract suites:** `npm test` — **`168/168` PASS** (including Phase C regression test and `roadmap.test.mjs` 19-milestone parity).
- **IFC reference suites:** `npm run test:ifc-reference` (`5/5` buildingSMART vs IfcOpenShell `0.8.5` PASS), `npm run test:loads-ifc-reference` (`5/5` PASS), plus 6 independent Phase C IFC audit cases.
- **Independent Python 3.15.2 mathematical & metamorphic oracles:** All V0.3.3 & V0.3.4 numerical and physical invariant checks pass to $\le 1.64\times 10^{-15}$ (and theoretical conditioning bound $1.19\times 10^{-7}$ at $\nu = 0.5 - 10^{-9}$).
- **Builds:** Standard Next.js `npm run build` (`PASS`) and static export `GEOGEN_STATIC_EXPORT=1 npm run build` (`PASS`).
- **Browser & Accessibility (Playwright + Axe):** `test:aks`, `test:structural:browser`, `test:modeler:browser`, `test:sections:browser`, `test:custom-sections:browser`, `test:materials:browser` (normal+static), `test:roadmap:browser` (normal+static), `test:loads:browser` (normal+static), `test:supports:browser` (normal+static) — **ALL PASS**, `0` console/page/HTTP errors, `0` Axe violations in audited states.
- **Benchmarks:** Linear $O(N)$ scaling independently confirmed across `100`, `1,000`, and `10,000` members.

---

## 3. Non-Certification & Scope Boundaries

1. **Not certified for structural design or analysis:** AKS V0.3.4 computes applied static resultants and thermal free strains/curvatures only. It does **not** compute support reactions, displacements, internal diagrams ($N, V, M, T$), global stability, buckling, or norm compliance.
2. **Not homologated for commercial BIM round-trips:** IFC load/support import has not been homologated against proprietary Revit/Robot/RFEM/Tekla/Archicad exports.
3. **Not hardware-verified on physical tablets:** Touch ergonomics were tested under Playwright emulation; physical iPad/Android tablet testing remains pending.
4. **Not merged to `main`:** `feat/loads-supports` is pushed to origin for human review and merge approval.
