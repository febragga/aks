# AKS V0.3.5 — Implementation Plan (Phase B Blueprint for Codex)

Ordered, vertically-sliced execution roadmap for Codex on branch `feat/dual-view-system` (based on verified V0.3.4 commit `63892bc`). Every slice preserves `StructuralProject.schemaVersion: 1`, `solverReady: false`, PT-BR/EN/FR parity, and all 168 existing tests.

---

## Workstream 1 — Pure Domain & State Foundations (Zero WebGL)
1. **Dual View Visual Store (`aks/src/features/viewer/state/dual-view-store.ts`):**
   - Pure Zustand visual-only store (`DualViewWorkspaceState`), completely excluded from `StructuralHistoryState` (Undo/Redo).
   - Separate versioned local preference schema (`aks:v035:dual-view-prefs:v1`) via `local-preferences.ts` — never touches `StructuralProject.schemaVersion`.
2. **Selection Bridge (`aks/src/lib/aks/structural/selection-bridge.ts`):**
   - Pure, deterministic resolver handling `1:1`, `1:N`, `N:1`, unmapped, derived-prism, IFC physical, node, member, load, support, and release identities strictly from explicit `PhysicalAssociation` and `provenance.references` (zero name/proximity guessing).
   - Unit tests covering all cardinality and provenance edge cases.
3. **Discrepancy Engine (`aks/src/lib/aks/structural/discrepancies.ts`):**
   - Pure query deriving categorized `ModelDiscrepancyItem[]` (`absence`, `proven-divergence`, `not-evaluated`) from `StructuralModel`, `StructuralQuery`, `IfcSceneInfo`, and V0.3.4 offset/material diagnostics (`FIX-M08`).
   - Explicitly avoids V0.4.0 stability/mechanism/solver-readiness judgments.
   - Unit tests covering all 9 discrepancy categories.

## Workstream 2 — GPU Caching & Performance Core (`FIX-M05`, Load Cache, `REV-L07`)
4. **Shared Prism Geometry Pool & Incremental `InstancedMesh` Controller (`FIX-M05`):**
   - Upgrade `section-prism.ts` into a reference-counted `SectionPrismGeometryPool` keyed by `(sectionId, sectionRevision, reflected)` storing ready-to-bind non-indexed `BufferGeometry` (with normals & bounding sphere).
   - Refactor `physical-sections-layer.ts` into an incremental `PhysicalPrismController` with explicit dirty flags (`geometryDirty`, `transformDirty`, `colorDirty`, `materialDirty`), `DynamicDrawUsage`, `addUpdateRange()` partial uploads, pre-compiled material slots (`solid`, `ghost`, `wireframe`, `mono`), and per-pane `InstancedBufferAttribute` color switching.
   - Decouple `analyticalLayer` in `viewport.tsx` so it no longer depends on `physicalLayer` identity.
   - Fix `InstancedBatchManager` (`instancing.ts:244`) so `opacity < 1` / `xray` keeps GPU instancing active with a transparent material variant instead of falling back to unbatched `originalPath`.
5. **Load Geometry LRU Cache (`147.25 ms` → `< 16 ms` warm / `< 50 ms` cold):**
   - Create `aks/src/features/viewer/scene/load-cache.ts` keyed by `(projectId, modelId, modelRevisionHash, targetKey, gravityHash, scaleKey, dark)`.
   - Bounded LRU eviction (default 8 entries / configurable byte cap, explicit `.dispose()` on eviction).
   - Keep `buildLoadLayer` deterministic and expose cache hit/miss instrumentation for benchmarks.
6. **Screen-Space Load & Entity Label Decluttering (`REV-L07`):**
   - Replace `load-layer.ts`'s 60-canvas-sprite loop with a single shared screen-space SVG/HTML overlay renderer (reusing the proven `InspectionScene` per-region overlay pattern!) or pooled atlas with:
     - Priority order: `selected > hovered > active diagnostic > highest magnitude`.
     - 2D screen-space AABB collision rejection + vertical staggering.
     - Distance/density LOD + hard visible cap (`default 40`) + `Auto | All | None` user toggle.
     - Load arrows/envelopes remain 100% visible even when labels are suppressed.

## Workstream 3 — Multi-Viewport Scissor Renderer & Camera Sync
7. **Per-Pane Scissor Pipeline & Layer Bitmasks (`viewport-cameras.ts`, `viewport.tsx`, `camera-state.ts`):**
   - Extend `viewRegions()` to accept dynamic `splitRatio` (`[0.25, 0.75]`) for `split-horizontal` and `split-vertical`.
   - Replace global `isAnalytical()` with per-pane `PaneRenderDescriptor` (`physical | analytical | overlay`, `layerMask`, `opacity`, `shading`, `clippingPlanes`, `pickPriority`).
   - Enable `InspectionScene` clipping planes in Analytical, Overlay, and Split passes with strict `try/finally` restoration.
   - Sync `LineMaterial.resolution` to active scissor `(region.width, region.height)` on every pass.
   - Add `webglcontextlost` (`preventDefault()`) + `webglcontextrestored` cache recovery.
8. **Aspect-Aware Camera Sync (`camera-state.ts`, `viewport-cameras.ts`):**
   - Implement exact orthographic height & perspective distance framing compensation for mismatched pane aspect ratios, zero-drift quaternion/target sync, no React `setState` per frame, and explicit link/unlink transition semantics.
   - Wire `NavigationCube`, `Fit All`, `Fit Selection`, and predefined views to respect `activePaneId` + `cameraSync`.

## Workstream 4 — Dual View UI/UX, Accessibility & Benchmarks
9. **Dual View Workspace UI (`dual-view-toolbar.tsx`, `layer-manager-popover.tsx`, `discrepancy-inspector.tsx`):**
   - Compact CAD/CAE viewport toolbar (`Physical | Analytical | Overlay | Split`), Camera Link toggle (`L`), Layer & Opacity Popover, Label LOD selector, Discrepancy Inspector drawer/tab, active pane indicator, maximize/restore pane button, and accessible `react-resizable-panels` / keyboard-operable split divider.
   - Full PT-BR, EN, FR localization (`dual-view-copy.ts`), light/dark AKS Vermelho Mineral tokens, desktop (`≥1024px`), tablet (`768–1023px`), and mobile (`<768px` via `vaul` bottom sheet).
   - Reserved (non-rendered, non-button) overlay slot registrations (`Layers 8–11`) for V0.4.0–V0.7.4.
10. **Verification, Benchmarks & Evidence:**
    - Unit tests (Selection Bridge, Discrepancy Engine, Camera Sync math, Cache Invalidation & LRU, Label Decluttering, Dual View prefs persistence).
    - Benchmarks (`benchmark:dual-view` at `100`, `1,000`, `10,000` members measuring `FIX-M05`, warm/cold load cache, split-view frame time, and `gl.info.memory` disposal `=== 0`).
    - Playwright + Axe suites (`test:dual-view:browser` normal + static export) across desktop PT-BR, tablet EN dark, mobile FR light, plus all existing regression suites.
