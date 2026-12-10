# AKS V0.3.5 — Multi-Viewport Renderer Contract

Defines the exact runtime contract between `DualViewWorkspaceState`, the single `WebGLRenderer` scissor loop (`viewport-cameras.ts`), GPU resource pools, `SceneDisplay`, `InspectionScene`, and picking.

---

## 1. Canonical Three.js Layer Bitmask Allocation (`0..11`)

Every renderable root in the single canonical R3F `THREE.Scene` is assigned one fixed layer index (and recursively applied to its descendants):

| Layer | Constant Name | Owner Module | Default Visibility by Pane Role (`P` = Physical, `A` = Analytical, `O` = Overlay) |
|---|---|---|---|
| `0` | `LAYER_HELPERS` | `viewport.tsx` (`cadAxes`, `grid`, `cplaneGridLayer`) | `P: opt`, `A: on`, `O: on` |
| `1` | `LAYER_PHYSICAL_PRISMS` | `PhysicalPrismController` (`physical-sections-layer.ts`) | `P: on (1.0)`, `A: off`, `O: on (0.25–0.58)` |
| `2` | `LAYER_IFC_PHYSICAL` | `loaded.model.scene` + `SceneDisplay` | `P: on (1.0)`, `A: off`, `O: on (0.20)` |
| `3` | `LAYER_ANALYTICAL_FRAME` | `structural-layer.ts` (nodes, members, clear spans, offsets) | `P: off`, `A: on`, `O: on` |
| `4` | `LAYER_SUPPORTS_RELEASES` | `load-layer.ts` (6-DOF supports, member end releases) | `P: off`, `A: on`, `O: on` |
| `5` | `LAYER_LOADS` | `load-layer.ts` (forces, moments, distributed, thermal) | `P: off`, `A: on`, `O: on` |
| `6` | `LAYER_LOCAL_AXES` | `structural-layer.ts` (local triads, section orientation) | `P: off`, `A: opt`, `O: opt` |
| `7` | `LAYER_HIGHLIGHTS` | Cross-selection, hover, preview, discrepancy markers | `P: on`, `A: on`, `O: on` |
| `8` | `LAYER_SLOT_VALIDATION` | Reserved (`V0.4.0` validation overlays) | Disabled (`0`) in V0.3.5 |
| `9` | `LAYER_SLOT_RESULTS` | Reserved (`V0.6.0` deformed shape & diagrams) | Disabled (`0`) in V0.3.5 |
| `10` | `LAYER_SLOT_FEM` | Reserved (`V0.7.0` surface & FEM meshes) | Disabled (`0`) in V0.3.5 |
| `11` | `LAYER_SLOT_MEP` | Reserved (`V0.7.1–V0.7.4` MEP clash & openings) | Disabled (`0`) in V0.3.5 |

---

## 2. Per-Pane Render Pass Contract

```ts
export type PaneRole = "physical" | "analytical" | "overlay";

export interface PaneRenderDescriptor {
  readonly slot: 0 | 1;
  readonly role: PaneRole;
  readonly region: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly layerMask: number;
  readonly physicalShading: "by-material" | "by-section" | "by-element-type" | "monochrome" | "wireframe";
  readonly physicalPrismOpacity: number;   // [0.05, 1.0]
  readonly ifcPhysicalOpacity: number;     // [0.05, 1.0]
  readonly analyticalOpacity: number;      // [0.1, 1.0]
  readonly depthMode: "standard" | "analytical-on-top";
  readonly clippingPlanes: readonly import("three").Plane[];
  readonly pickPriority: "physical-first" | "analytical-first" | "loads-first";
}
```

### Mandatory Scissor Pass Invariants
Inside `viewport-cameras.ts` `render(delta)`:
1. Compute `regions` from `(layoutMode, splitRatio, maximizedSlot, width, height)` in CSS pixels.
2. Set `gl.setScissorTest(true)` and `gl.info.autoReset = false`; reset `gl.info.reset()` once per frame.
3. For each visible `PaneRenderDescriptor`:
   - Convert to bottom-left WebGL viewport Y: `y = height - region.y - region.height`.
   - `gl.setViewport(region.x, y, region.width, region.height)` and `gl.setScissor(region.x, y, region.width, region.height)`.
   - Set `camera.layers.mask = descriptor.layerMask`.
   - Call `beforePanePass(descriptor)`:
     - Binds pre-compiled `Material` and `InstancedBufferAttribute` on `PhysicalPrismController` (**zero** `BufferGeometry` allocation, **zero** shader recompilation).
     - Applies per-pane `SceneDisplay` state for `LAYER_IFC_PHYSICAL` only if `LAYER_IFC_PHYSICAL` bit is enabled in `descriptor.layerMask`.
     - Syncs `LineMaterial.resolution.set(region.width, region.height)` on `structuralLayer`, `cplaneGridLayer`, `previewLayer`, `highlight`, and `sceneDisplay`.
     - Sets `gl.clippingPlanes = descriptor.clippingPlanes` (saving previous array).
   - Clear color + depth inside scissor rect (`gl.clear(true, true, false)`) and execute `gl.render(scene, camera)` (or `displayPipeline.draw` when an effect applies to that pane).
   - Render 2D screen-space label & inspection SVG overlay strictly clipped to `region` bounds.
   - In `finally`: restore `gl.clippingPlanes` and `camera.layers.mask`.
4. After all panes complete: restore `gl.setScissorTest(false)`, `gl.setViewport(0, 0, width, height)`, `gl.info.autoReset = true`.
5. Dispatch `geogen-camera-frame` with per-pane `renderMetrics` (`frameMs`, `draws`, `triangles`, `geometries`, `textures`, `prismRebuilds`, `loadCacheHit`).

---

## 3. Raycasting & Picking Contract Per Viewport

1. Pointer `(clientX, clientY)` maps via `cameras.pick(clientX, clientY, ndc)` to the exact `PaneRenderDescriptor` containing the cursor.
2. Raycaster sets `raycaster.layers.mask = descriptor.layerMask` and `raycaster.setFromCamera(ndc, camera)`.
3. **Picking priority order:**
   - `role === "physical"`: `physicalPrisms` → `ifcPhysical` (clipped by `descriptor.clippingPlanes`).
   - `role === "analytical"`: `loads/supports/releases` → `analyticalNodes` → `analyticalMembers`.
   - `role === "overlay"`: obeys `descriptor.pickPriority` (default `"analytical-first"`: `loads/supports/releases` → `analyticalNodes/Members` → `physicalPrisms` → `ifcPhysical`; user-switchable to `"physical-first"`).
4. **Hover raycast performance guard:** For `InstancedMesh` batches with `count > 500`, pre-filter candidate members using the existing `IncrementalStructuralIndex` spatial grid / ray-AABB coarse pass before triangle intersection so pointer hover stays `< 4 ms` on `10,000`-member models.

---

## 4. WebGL Context Loss, Restoration & Deterministic Disposal

- Register both `webglcontextlost` (`event.preventDefault(); markContextLost(true)`) and `webglcontextrestored` (`invalidateAllGpuPools(); markContextLost(false); invalidate()`) on `gl.domElement`.
- Every GPU resource pool (`SectionPrismGeometryPool`, `PhysicalPrismController`, `LoadGeometryCache`, `SceneDisplay`, `InspectionScene`) implements `dispose(): void` and `stats(): { geometries: number; textures: number; estimatedBytes: number }`.
- Unmounting or swapping models must return `gl.info.memory.geometries === 0` and `gl.info.memory.textures === 0` (excluding persistent global shared unit helpers if any, explicitly accounted for).
