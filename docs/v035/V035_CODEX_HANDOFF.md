# AKS V0.3.5 — Phase A → Phase B Handoff for Codex

- **From:** Gemini (Phase A — Technical Audit, Architecture & UI/UX Specification)
- **To:** Codex (Phase B — Production Renderer, Caching, Sync & UI Implementation)
- **Branch:** `feat/dual-view-system` (branched cleanly from verified V0.3.4 commit `63892bc` — **do not** rebase onto outdated `main` `f88320c` and **do not** merge `feat/loads-supports` into `main`)
- **Verified baseline on this branch:** `tsc --noEmit` (`0` errors), `npm test` (`168/168` PASS).

---

## 1. Critical Audit Discoveries Codex Must Respect

1. **No `@react-three/drei` installed — do not add it:** `aks/package.json` ships `three@0.187.0`, `@react-three/fiber@9.8.2`, `react-resizable-panels@4.24.3`, `zustand@5.1.0`, `@base-ui/react@1.9.0`, `vaul@1.1.2`. `viewport-cameras.ts` **already** implements single-context scissor rendering (`gl.setScissorTest(true)`, `setViewport`, `setScissor`). Extend it directly.
2. **Resolved Multi-Viewport Architecture (`B + C*`):** Single `WebGLRenderer` + Scissor Multi-Viewport + Single Canonical R3F Scene + Three.js `Layers` (`0..11`) + per-pass pre-compiled `Material` & `InstancedBufferAttribute` binding (`V035_RESEARCH.md` §2, `V035_RENDERER_CONTRACT.md`).
   - Respects `Object3D`'s single-parent invariant for `loaded.model.scene` and `InstancedMesh`.
   - Avoids double-disposing shared/owned `InstancedBufferAttribute`s (verified in `three@0.187.0/src/objects/InstancedMesh.js:396-415`: `mesh.dispose()` disposes `instanceColor`; detach `mesh.instanceColor = null` before disposing if externally owned).
   - Preserves `section-prism.ts`'s positive-determinant reflected geometry split (no negative scale on `InstancedMesh`).
3. **Hidden existing bugs discovered in Phase A audit (`V035_AUDIT.md`) to fix in Phase B:**
   - `viewport-cameras.ts:489`: global `isAnalytical()` prevents mixed Physical + Analytical panes and bypasses `InspectionScene` clipping in Analytical/Overlay/Split modes.
   - `viewport-cameras.ts:224`: `syncZoom` ignores custom `source.verticalFovDeg` and `syncOrientation` lacks aspect-ratio framing compensation (`V035_CAMERA_SYNC_SPECIFICATION.md`).
   - `viewport.tsx:876-877`: `analyticalLayer` depends on `physicalLayer` reference, causing cascade rebuilds when physical styling changes.
   - `structural-layer.ts:146`: `syncResolution(width, height)` is never called per scissor pass in `viewport.tsx`.
   - `instancing.ts:244`: `InstancedBatchManager` falls back to unbatched `originalPath` whenever `opacity < 1` or `xray`, hurting Overlay performance on large IFC models.
   - `viewport.tsx` + `viewport-cameras.ts`: missing `webglcontextrestored` recovery (`event.preventDefault()` on `webglcontextlost`).

---

## 2. Reading Order for Codex

1. [V035_BASELINE.md](V035_BASELINE.md) — Exact versions, branch lineage, baseline numbers.
2. [V035_AUDIT.md](V035_AUDIT.md) — File/line map of every existing renderer module and bottleneck.
3. [V035_RESEARCH.md](V035_RESEARCH.md) — Three.js `0.187.0` internals & `B + C*` resolution.
4. [V035_RENDERER_CONTRACT.md](V035_RENDERER_CONTRACT.md) — Layer bitmasks `0..11`, scissor pass lifecycle, picking, context loss.
5. [V035_DUAL_VIEW_CONTRACT.md](V035_DUAL_VIEW_CONTRACT.md) — Pure visual Zustand store & separate `DualViewPreferencesV1` schema.
6. [V035_CAMERA_SYNC_SPECIFICATION.md](V035_CAMERA_SYNC_SPECIFICATION.md) — Aspect-compensated framing, zero-drift imperative sync.
7. [V035_SELECTION_BRIDGE_SPECIFICATION.md](V035_SELECTION_BRIDGE_SPECIFICATION.md) — Provenance-only `1:1`/`1:N`/`N:1` bridging.
8. [V035_CACHE_INVALIDATION_SPECIFICATION.md](V035_CACHE_INVALIDATION_SPECIFICATION.md) — `FIX-M05`, Load LRU Cache, `REV-L07` screen-space decluttering.
9. [V035_DISCREPANCY_SPECIFICATION.md](V035_DISCREPANCY_SPECIFICATION.md) — 9 categories, 3-tier epistemic status (`proven-divergence` / `absence` / `not-evaluated`).
10. [V035_UI_SPECIFICATION.md](V035_UI_SPECIFICATION.md) + [dual-view-wireframes.html](mockups/dual-view-wireframes.html) — Desktop/Tablet/Mobile CAD/CAE UI, Vermelho Mineral, PT-BR/EN/FR.
11. [V035_IMPLEMENTATION_PLAN.md](V035_IMPLEMENTATION_PLAN.md) & [V035_ACCEPTANCE_TESTS.md](V035_ACCEPTANCE_TESTS.md) — Execution slices, benchmarks, and gates.

---

## 3. Hard Guardrails for Phase B

- Keep `StructuralProject.schemaVersion === 1` and `solverReady === false`.
- Never place visual viewport preferences or camera/layout mutations into `StructuralHistoryState` (Undo/Redo).
- Do **not** implement V0.4.0 stability/solver validation, V0.6.0 analysis results, V0.7.0 FEM, or V0.7.1–V0.7.4 MEP features — only keep `Layers 8–11` cleanly reserved with zero fake UI buttons.
- Do **not** mark V0.3.5 as `implemented` in `ROADMAP.md` / `roadmap.ts` before Phase C independent verification (Phase B may set `pending-review` with a `TECHNICAL_REPORT.md` and `V035_GEMINI_REVIEW_HANDOFF.md`).
- Do **not** push or merge to `main` automatically.
