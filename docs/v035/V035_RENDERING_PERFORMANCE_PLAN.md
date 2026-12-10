# AKS V0.3.5 — Rendering & Performance Plan (Incorporating `FIX-M05`)

> **Phase A Consolidation Notice:** Expanded and formalized with exact `three@0.187.0` internals (`addUpdateRange`, `SectionPrismGeometryPool`, `PhysicalPrismController`, Load LRU Cache, `REV-L07` screen-space decluttering, and `InstancedBatchManager` translucent fix) in [V035_CACHE_INVALIDATION_SPECIFICATION.md](V035_CACHE_INVALIDATION_SPECIFICATION.md), [V035_AUDIT.md](V035_AUDIT.md), and [V035_ACCEPTANCE_TESTS.md](V035_ACCEPTANCE_TESTS.md).

- **Scope:** Eliminates full WebGL buffer rebuild bottlenecks inherited from V0.3.3 (`FIX-M05`) and V0.3.4 (`147.25 ms` 10k-member active-case switch), while supporting simultaneous Physical + Analytical rendering in Dual View.

---

## 1. Baseline Bottlenecks Carried Into V0.3.5

| Bottleneck | Origin | Measured Cost (10,000 Members) | Root Cause |
|---|---|---|---|
| **`FIX-M05`** — Physical prism rebuild on appearance/material edit | V0.3.3 (`physical-sections-layer.ts`) | Full mesh/geometry reconstruction on color or highlight change | `physicalLayer` rebuilds geometry/attributes instead of mutating `InstancedMesh.instanceColor` in place. |
| **Load-case switch buffer rebuild** | V0.3.4 (`load-layer.ts` + `viewport.tsx`) | `147.25 ms` p50 in browser (`82.04 ms` CPU `graphicBuffers`) | Switching active load case regenerates all line vertices and re-uploads buffers from scratch. |
| **Dense sprite pill overhead (`REV-L07`)** | V0.3.4 (`load-layer.ts`) | Overlapping midpoint pills + draw calls per load | Individual `THREE.Sprite` objects allocated per load without LOD culling or collision staggering. |

---

## 2. Core Optimization Architecture

### 2.1 Section-Definition `BufferGeometry` Cache (`definitionId + revision`)
- Extruded unit prism geometry (`z ∈ [0, 1]`, normalized cross-section) depends **only** on `(sectionId, sectionRevision)`.
- Cache one unit `BufferGeometry` per unique section definition; dispose old entry strictly when its revision changes or refcount drops to `0`.
- Each member referencing that section becomes one instance slot in an `InstancedMesh` bucket keyed by `(sectionId, materialTransparencyBucket)`.

### 2.2 Incremental `InstancedMesh` Dirty Flags (Resolving `FIX-M05`)
Separate geometry topology from per-instance attributes using explicit revision counters:
- `geometryRevision`: incremented only on section profile/topology edits → rebuilds unit `BufferGeometry`.
- `transformRevision`: incremented only on node move / member add / delete / offset / section angle edit → updates affected `instanceMatrix` slices (`needsUpdate = true`).
- `colorRevision`: incremented on material color edit, shading-mode switch (`by-material`, `by-section`, `monochrome`), selection, hover, or discrepancy highlight → updates **only** `instanceColor` (`mesh.instanceColor.needsUpdate = true`) with **zero** geometry allocation or draw-call reconstruction.

### 2.3 Per-Case Load Geometry Cache & Swap
- Cache built `BufferGeometry` (lines + 3D arrowheads) per `(loadCaseId | combinationId, loadStateRevision)`.
- Switching the active load case becomes a visibility toggle (`group.visible = true/false`) or cached buffer swap — reducing 10k-member active-case switching from `147.25 ms` toward `< 16 ms` once warmed.
- Evict least-recently-used cached case buffers beyond a configurable GPU budget (e.g., `8` active cases) with explicit `.dispose()`.

### 2.4 On-Demand Rendering & Frustum Culling
- Use R3F `frameloop="demand"` (invalidate only on camera motion, selection/hover change, resize, or revision increment) so idle Dual View panes consume **0% GPU** on laptops and tablets.
- Maintain tight bounding spheres on every `InstancedMesh` bucket and load layer for accurate Three.js frustum culling.
- Cap label sprites via distance/density LOD (`auto`: show labels for selected/hovered members or when visible loaded members ≤ `40`; `all` / `none` overrides) and stagger midpoint offsets vertically along member normal (`REV-L07`).

### 2.5 Deterministic GPU Resource Disposal
- Track every allocated `BufferGeometry`, `Material`, and `CanvasTexture` in a scoped registry; assert `renderer.info.memory.geometries === 0` and `textures === 0` after model unload/switch in automated browser tests.

---

## 3. Target Performance Budgets (10,000 Members)

| Interaction | V0.3.4 Baseline | V0.3.5 Target (p50) | Verification Method |
|---|---|---|---|
| Shared material color edit (`FIX-M05`) | Full geometry rebuild | `< 16 ms` (`instanceColor` only, `0` geometry reallocs) | Playwright + `renderer.info.memory.geometries` invariant |
| Active load-case switch (warmed) | `147.25 ms` | `< 16 ms` (cache hit) / `< 50 ms` (cold) | `AKS_TEST_LARGE=1` Playwright benchmark |
| Split View orbit frame pacing | N/A | `≥ 30 FPS` desktop (`≤ 33 ms/frame`) | Two scissor passes over shared scene |
| Model swap GPU memory leak | Manual check | `0` leaked geometries/textures | Automated disposal check |
