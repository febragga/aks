# AKS V0.3.5 — Dependency Matrix

> **Phase A Cross-Reference:** Verified against `aks/package.json` (`three@0.187.0`, `@react-three/fiber@9.8.2`, `react-resizable-panels@4.24.3`, `zustand@5.1.0`, no `@react-three/drei`) and synchronized with [V035_BASELINE.md](V035_BASELINE.md), [V035_IMPLEMENTATION_PLAN.md](V035_IMPLEMENTATION_PLAN.md), and [V035_CODEX_HANDOFF.md](V035_CODEX_HANDOFF.md).

Maps upstream contracts consumed by **V0.3.5 — Dual View System** and downstream milestones that will build directly on V0.3.5's viewport, rendering cache, and discrepancy inspection infrastructure.

---

## 1. Upstream Dependencies (Consumed by V0.3.5)

| Upstream Milestone | Asset / Module Consumed | Role in V0.3.5 | Readiness Status |
|---|---|---|---|
| **V0.1.0 — Foundation** | Viewer shell, camera controls, BVH picking, theme tokens (`#9E3B3E` / `#E5B2B3`), PT-BR/EN/FR i18n | Viewport host, accessible panels, brand consistency | **Implemented** |
| **V0.2.0 — Structural Analytical Core** | `StructuralProject`, `physicalAnalyticalLinks`, `structural-layer.ts`, `structural-workspace.ts` | Cross-selection mapping between physical IFC elements and analytical nodes/members | **Implemented** |
| **V0.3.0 — Structural Modeler** | Command Bus, interaction state machine, snapping, selection store | Authoring interaction works seamlessly in Analytical, Overlay, and Split modes | **Implemented** |
| **V0.3.1 / V0.3.2 — Section Engine & Custom Sections** | `section-prism.ts`, `physical-sections-layer.ts`, unit prism extrusion | Shared `BufferGeometry` cache keyed by `(sectionId, revision)` | **Implemented** |
| **V0.3.3 — Material Engine** | `material.appearance.colorHex` (`FIX-M03`), physical-analytical material mismatch diagnostic (`FIX-M08`), deferred `FIX-M05` | Shading by material, discrepancy inspection list, incremental `instanceColor` updates | **Implemented (with `FIX-M05` routed here)** |
| **V0.3.4 — Loads & Supports** | `load-layer.ts` (3D arrowheads & supports), per-case evaluation cache, `REV-L07` sprite overlap, `147.25 ms` 10k switch | Per-case cached load buffers, label LOD staggering, independent Analytical layer | **Implemented (with limitations)** |

---

## 2. Downstream Consumers (Unlocked by V0.3.5)

| Downstream Milestone | V0.3.5 Capability Consumed | Architectural Boundary (Not Implemented in V0.3.5) |
|---|---|---|
| **V0.4.0 — Structural Validation Engine** | Discrepancy inspector UI, reserved Layer `8` (`validation`), cross-view highlighting of mechanisms/disconnected components | V0.3.5 reports provenance/visual discrepancies only; V0.4.0 runs graph, DOF, and stability diagnostics. |
| **V0.5.0 — Structural Solver** | Clean decoupling confirms renderer never holds solver matrices or alters `StructuralProject` | Zero stiffness/solver code in V0.3.5. |
| **V0.6.0 — Structural Results** | Split View (`Undeformed Physical` vs `Deformed + Diagrams`), reserved Layer `9` (`results`), `InstancedMesh` color ramp updates | No internal forces, reactions, or displacements in V0.3.5. |
| **V0.7.0 — Surface & FEM Analysis** | Shared multi-viewport WebGLRenderer & clipping planes, reserved Layer `10` (`fem-surface`) | No shell/plate meshes in V0.3.5. |
| **V0.7.1–V0.7.4 — Multidisciplinary MEP Coordination** | Multi-layer ghosting (`X-ray` structure over MEP), reserved Layer `11` (`mep-coordination`), discrepancy-to-clash isolation pattern | No MEP federation, clash resolution, or openings in V0.3.5. |
| **V0.8.0 — Structural Interoperability** | Visual verification of imported/exported physical vs analytical IFC models | No BCF / commercial BIM export in V0.3.5. |
