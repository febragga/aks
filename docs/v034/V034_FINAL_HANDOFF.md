# AKS V0.3.4 — Final Handoff to V0.3.5 (Dual View System)

- **Completed milestone:** `V0.3.4 — Loads & Supports` (`Approved with limitations`, `solverReady: false`)
- **Revalidated milestone:** `V0.3.3 — Material Engine` (`Approved with limitations`, `FIX-M05` routed to `V0.3.5`)
- **Next milestone:** **`V0.3.5 — Dual View System`**
- **Published branch:** `feat/loads-supports` (pending human review & merge to `main`)

---

## 1. What Is Ready for V0.3.5

1. **Unified Structural Core (`StructuralProject`, `schemaVersion: 1`):** Nodes, straight frame members, parametric & custom DXF sections, verified material catalog & constitutive engine, 6-DOF nodal supports, member end releases, mechanical/thermal/self-weight loads, load cases, and linear combinations are all canonical, transactional, undoable, and persisted.
2. **Physical + Analytical Geometry Coexistence:** Both physical extruded member prisms (`physical-sections-layer.ts`), imported IFC physical reference geometry, and analytical nodes/lines/loads/supports (`structural-layer.ts`, `load-layer.ts`) already read from the same `StructuralProject` identities and provenance links.
3. **168 Automated Tests + Independent Oracles:** Solid regression harness across math, IFC, serialization, roadmap parity, Next.js + static builds, and Playwright/Axe accessibility.
4. **V0.3.5 Preliminary Blueprint (`docs/v035/`):** Complete Phase A-ready architecture, contract draft, GPU performance plan (absorbing `FIX-M05`), renderer architecture comparison, UX benchmark research, and dependency matrix.

---

## 2. Explicit Inputs Carried Into V0.3.5

| Item | Origin | Action Required in V0.3.5 |
|---|---|---|
| `FIX-M05` | V0.3.3 | Replace full physical prism buffer rebuilds on color/emphasis updates with dirty-flagged `InstancedMesh` + `instanceColor` updates (`docs/v035/V035_RENDERING_PERFORMANCE_PLAN.md`). |
| `147.25 ms` 10k-member load-case switch | V0.3.4 | Cache per-case/combination load `BufferGeometry` or swap pre-built visibility layers instead of rebuilding CPU line buffers on every tab click. |
| `REV-L07` | V0.3.4 | Stagger / declutter overlapping midpoint load sprite pills with LOD toggles. |
| Physical vs. analytical discrepancy inspection | V0.2.0 / V0.3.3 (`FIX-M08`) | Surface material/section/offset/geometry mismatches visually between physical and analytical views. |

---

## 3. Recommended Immediate Next Steps

1. Human review and merge of `feat/loads-supports` into `main`, followed by production smoke check on `https://aks.fernandobragaportfolio.com.br/#roadmap`.
2. Start **V0.3.5 — Dual View System** Phase A/B from `docs/v035/V035_PRELIMINARY_ARCHITECTURE.md` on a clean `feat/dual-view-system` branch.
3. Keep `V0.4.0 — Structural Validation Engine` cleanly downstream once visual physical/analytical inspection is complete.
