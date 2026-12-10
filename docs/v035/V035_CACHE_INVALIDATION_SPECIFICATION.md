# AKS V0.3.5 — GPU Cache, Incremental Updates & Label LOD Specification

Addresses three mandatory V0.3.5 performance pillars: **`FIX-M05`** (incremental physical prisms), **Load Cache** (`147.25 ms` → `< 16 ms` warm / `< 50 ms` cold on `10,000` members), and **`REV-L07`** (screen-space label decluttering & LOD).

---

## 1. `FIX-M05` — Section Prism Geometry Pool & Incremental `InstancedMesh` Controller

### 1.1 Reference-Counted `SectionPrismGeometryPool` (`section-prism.ts`)
- **Cache key:** `prismKey = "${section.id}|r${section.revision ?? 0}|ref${reflected ? 1 : 0}|p${placementHash}|o${useSourceOrigin ? 1 : 0}"`.
  - Captures **every** geometric input that alters the unit prism: `section.id`, `section.revision`, `reflected` (`false` vs `true`, preserving positive determinant winding without negative instance scale!), `section.placement` (`originM`, `rotationRad`), `section.insertionM`, and `section.useSourceOrigin`.
- **Stored payload:** Ready-to-render non-indexed `THREE.BufferGeometry` (with precomputed vertex normals, `boundingBox`, and `boundingSphere`), `refCount`, and `estimatedBytes`.
- **Lifecycle:** `acquire(section, reflected)` increments `refCount` and returns the shared `BufferGeometry`; `release(key)` decrements `refCount` and calls `geometry.dispose()` when `refCount === 0` (or on model switch / context loss).

### 1.2 `PhysicalPrismController` Dirty-Flag State Machine (`physical-sections-layer.ts`)
Replaces full teardown (`buildPhysicalSectionsLayer`) with persistent `InstancedMesh` batches per `prismKey` (`DynamicDrawUsage`) and four orthogonal dirty flags:

| Dirty Flag | Triggered By | GPU Operation Performed | Forbidden Operation |
|---|---|---|---|
| `topologyDirty` | Member added/deleted, member `sectionId` or `sectionReflected` changed, section filter changed, section geometry `revision` changed | Re-bucket affected `prismKey` batch(es) only; reallocate `InstancedMesh` only if `requiredCount > capacity` (grow with `1.25×` headroom, update `mesh.count`). Recompute `boundingSphere` + `boundingBox`. | Never re-triangulate unchanged sections; never rebuild `analyticalLayer`. |
| `transformDirty` | Node moved, member `rollRad` / `referenceZ` / `sectionRotationRad` changed | Write updated `Matrix4` only for affected slot indices; call `instanceMatrix.clearUpdateRanges(); addUpdateRange(minIdx * 16, span * 16); instanceMatrix.needsUpdate = true;`. Recompute `boundingSphere`. | **Zero** triangulation, **zero** `BufferGeometry` allocation. |
| `colorDirty` | Material `appearance.colorHex` edited, member `materialId` changed, shading mode (`by-material` / `by-section` / `by-element-type` / `monochrome`) changed, selection/hover highlight | Write RGB into affected `InstancedBufferAttribute` slots (`addUpdateRange(minIdx * 3, span * 3); needsUpdate = true`). | **Zero** triangulation, **zero** `BufferGeometry` allocation, **zero** `instanceMatrix` upload, **zero** `computeBoundingSphere()`. |
| `materialDirty` | Opacity slider, wireframe toggle, dark/light theme | Update uniforms/properties on pre-compiled material slots (`solid`, `ghost`, `wireframe`, `mono`) or swap active material pointer in `beforePanePass()`. | **Zero** geometry or matrix rebuilds. |

- **Negative scale invariant:** Every instance matrix is constructed from right-handed orthonormal basis `[x * length, rotatedY, rotatedZ]` ($\det = \text{length} > 0$). Reflected sections strictly use the `reflected = true` `BufferGeometry` from `SectionPrismGeometryPool`.
- **Dual-pane color divergence safety:** `PhysicalPrismController` owns any secondary `InstancedBufferAttribute` color buffer separately from `InstancedMesh`; before calling `mesh.dispose()`, it resets `mesh.instanceColor = null` so shared/owned buffers are never double-disposed.
- **IFC `InstancedBatchManager` fix (`instancing.ts:244`):** Remove `opacity < 1` and `mode === "xray"` from the `originalPath` fallback condition so large IFC models remain GPU-instanced when rendered translucent in `Overlay` mode.

---

## 2. Load Geometry LRU Cache (`aks/src/features/viewer/scene/load-cache.ts`)

### 2.1 Why Baseline Took `147.25 ms` on 10,000 Members
In V0.3.4 (`viewport.tsx:873-875`), changing the active load case or combination destroys the previous `loadLayer` and runs `buildLoadLayer(...)` from scratch (CPU vertex packing `44.82–82.04 ms` + VBO upload + up to 60 `CanvasTexture` creations + React commit = `147.25 ms` p50).

### 2.2 Composite Cache Key & Deterministic Invalidation
Every cached `LoadLayerBuffers` entry (holding the 6 color-bucketed `BufferGeometry` objects + segment-to-ID pick arrays + label anchor descriptors) is keyed by a deterministic fingerprint:
```ts
export interface LoadCacheKeyParts {
  readonly projectId: string;
  readonly modelId: string;
  readonly modelContentStamp: string;   // Monotonic revision bumped on node/member/section/material/load/support/release/gravity mutation
  readonly targetKind: "case" | "combination" | "all";
  readonly targetId: string;
  readonly scaleBucket: number;         // Quantized displayScale (e.g., Math.round(scale * 100))
  readonly modelSpanBucket: number;     // Quantized modelSpan
  readonly dark: boolean;
}
```
- **What invalidates the cache (exact, zero stale graphics):**
  - Any mutation to `nodes`, `members` (including offsets/frames), `sections` (area/contour), `materials` (density/$\alpha$), `loads`, `supports`, `releases`, `loadCases`, `combinations`, or global gravity increments `modelContentStamp`, cleanly evicting stale entries and calling `.dispose()` on their GPU buffers.
  - Editing `loadingPreview` (live interactive dialog preview) renders in a tiny dedicated `previewLoadGroup` overlay — **never** invalidating the 10k-member cached base case!
  - Changing `labels` (`Auto | All | None`) updates only the 2D screen-space label overlay — **zero** 3D line-buffer rebuild!

### 2.3 Bounded LRU Memory Budget
- **Default limits:** `maxEntries = 8` cached cases/combinations **AND** `maxEstimatedBytes = 64 MiB` (configurable).
- For `10,000` loaded members (~`5` arrows × `5` segments = ~`250,000` segments = `1.5M` floats = ~`6 MB` per case), `8` cases fit comfortably inside `~48 MB` and evict LRU entries deterministically with `geometry.dispose()`.
- **Performance targets (same `Intel Core 7 240H` / `Node v22.14.0` + Playwright methodology):**
  - **Warm cache switch (10k members):** `p50 < 16 ms` (target `~1–4 ms`, pointer swap + visibility toggle).
  - **Cold cache build (10k members):** `p50 < 50 ms` (eliminating `CanvasTexture` creation from `buildLoadLayer` and pre-sizing `Float32Array` typed buffers instead of `number[].push()`).

---

## 3. `REV-L07` — Screen-Space Load Label Decluttering & LOD

Replaces `load-layer.ts:169-189` (up to 60 overlapping `288×40` WebGL `CanvasTexture` `Sprite`s) with a pure **per-pane screen-space label layout engine** (`label-declutter.ts`) rendered into the pane's clipped 2D SVG/HTML overlay (same zero-VRAM pattern as `InspectionScene`):

1. **Candidate Collection:** Every active evaluated load, support, and release contributes a lightweight anchor `{ id, worldPos, text, category, color, magnitude, isSelected, isHovered, isDiagnostic }` (no DOM/WebGL allocation).
2. **Mode Behavior:**
   - `none`: 0 labels drawn (3D load arrows, envelopes, supports, and releases remain **100% visible**!).
   - `auto` (default): applies priority ranking, distance/density LOD, semantic grouping, screen-space AABB collision rejection, and `maxVisibleLabels` cap (`default 40`).
   - `all`: relaxes density LOD up to safety cap (`200`) while keeping collision staggering active to remain readable.
3. **Deterministic Priority Score:**
   `Tier 0: hovered` > `Tier 1: selected` > `Tier 2: active diagnostic / discrepancy` > `Tier 3: supports & releases (if visible)` > `Tier 4: loads sorted by normalized magnitude descending`.
4. **Semantic Grouping & Screen-Space Collision Avoidance:**
   - Multiple uniform loads acting on the same member midpoint within `12 px` merge into a compact stacked/grouped badge (e.g., `G: -10 kN/m · Q: -5 kN/m` or `-15 kN/m (+1)`), showing a subtle badge count so hidden labels are never mistaken for missing loads.
   - Each projected pill tests an occupied 2D screen-space AABB grid (`4px` padding); if blocked, tries up to 2 vertical offset candidates (`+22px`, `-22px`) before suppressing the label.
   - **Invariant:** Suppressing a label **never** suppresses or hides the 3D load arrow/envelope/support geometry, and hovering any 3D load immediately promotes its label to `Tier 0`!
