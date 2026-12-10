# AKS V0.3.5 — Renderer Architecture Comparison

> **Phase A Resolution Notice:** During Phase A direct code audit (`V035_AUDIT.md`, `V035_RESEARCH.md` §2), two preliminary assumptions below were corrected: (1) `@react-three/drei` is **not** installed in `aks/package.json` and will not be added because `viewport-cameras.ts` already implements native Three.js scissor rendering; (2) mounting `loaded.model.scene` across two separate `THREE.Scene` roots violates Three.js's single-parent `Object3D` invariant. The final adopted architecture in [V035_RENDERER_CONTRACT.md](V035_RENDERER_CONTRACT.md) is **Option B + C\*** (single `WebGLRenderer`, scissor multi-viewport, single canonical scene + `Layers 0..11` + per-pass pre-compiled material and `InstancedBufferAttribute` binding + explicit shared GPU geometry pools).

Objective engineering trade-off analysis of the four candidate architectures for rendering Physical and Analytical views simultaneously in React Three Fiber / Three.js.

---

## 1. Candidate Architectures Evaluated

1. **Option A — Two Independent `WebGLRenderer` (`<Canvas>`) Instances:** Each pane owns its own WebGL2 context, scene graph, and GPU buffers.
2. **Option B — Single `WebGLRenderer` with Scissor / Multi-Viewport (`setViewport` + `setScissor` / drei `<View>`):** One WebGL2 context renders Pane A and Pane B into clipped canvas sub-rectangles inside one animation frame.
3. **Option C — Shared Scene with Three.js `Layers` Bitmask + Per-Pane Material Overrides (paired with Option B):** Single `THREE.Scene` holding all canonical GPU buffers once; Pane A camera enables layers `{0, 1, 2, 7}` and Pane B camera enables `{0, 3, 4, 5, 7}`.
4. **Option D — Partially Shared Scene (Shared Geometry Buffers + Distinct Pane Scene Roots):** One `WebGLRenderer`, shared `BufferGeometry` cache, but two lightweight `THREE.Scene` roots so per-pane opacity/wireframe/clipping never mutate materials mid-frame.

---

## 2. Comparative Engineering Matrix

| Criterion | Option A: 2 Renderers | Option B + C: 1 Renderer + Single Scene (`Layers`) | Option B + D: 1 Renderer + Shared Geometry / 2 Scene Roots (**Recommended**) |
|---|---|---|---|
| **GPU VRAM Footprint (10k members)** | **2×** (WebGL contexts cannot share `BufferGeometry` or `Texture` VBOs) | **1×** (zero buffer duplication) | **1×** (VBOs/geometries shared natively inside 1 WebGL context) |
| **WebGL Context Loss & Limits** | High risk on iPad/Safari & Chromium (strict 8–16 context cap, double context-loss recovery) | **Single context** — lowest risk | **Single context** — lowest risk |
| **Per-Pane Opacity / Wireframe / Ghosting** | Trivial (separate meshes/materials) | Fragile: requires mutating `material.opacity` / `wireframe` between scissor passes every frame | **Clean:** lightweight `Mesh`/`InstancedMesh` wrappers reference the *same* `BufferGeometry` with independent lightweight `Material` per pane |
| **Per-Pane Clipping Planes** | Trivial | Requires toggling `renderer.clippingPlanes` between passes | Cleanly sets `renderer.clippingPlanes` per pane pass before `renderer.render(paneScene, paneCamera)` |
| **Independent vs Linked Cameras** | Trivial | Native (two `Camera` instances, synced via Zustand ref) | Native (two `Camera` instances, synced via zero-React-rerender ref listener) |
| **Cross-Selection & Raycasting** | Requires duplicating BVH/raycast setup across 2 scenes | Single raycast layer mask per hovered pane | Raycast against active pane's scene; highlights sync via `instanceColor` in both scenes |
| **React Three Fiber Compatibility** | Native (`2 × <Canvas>`) | Well-supported (`<View>` from `@react-three/drei` or custom `useFrame` priority `1` scissor pass) | Well-supported via custom scissor pass or `@react-three/drei` `<View>` with explicit `BufferGeometry` registry |
| **Implementation Complexity** | Low initially, high memory/sync bugs at scale | Medium (material state mutation hazards) | **Medium** (clean separation, zero mid-frame material mutation) |

---

## 3. Recommendation

**Adopt Option B + D: Single `WebGLRenderer` using scissor/multi-viewport rendering over a shared `BufferGeometry` cache and two lightweight `THREE.Scene` roots (`physicalScene` and `analyticalScene`, composed together in `overlay` mode).**

- **Key justification:**
  1. Halves GPU memory on `10,000+` member models and eliminates multi-context crashes on tablets/iOS Safari.
  2. Avoids fragile per-frame material mutation when Physical is rendered solid in Pane A (`opacity: 1.0`) while Overlay mode needs ghosted Physical (`opacity: 0.25`) behind Analytical lines.
  3. Directly unifies with `FIX-M05` (`InstancedMesh` + `instanceColor` dirty flags) and `frameloop="demand"`.
- **Fallback rule:** If a specific mobile browser shows scissor-clipping glitches with HTML sprite overlays, fall back to Overlay/Toggle mode on viewports `< 768 px` (where side-by-side split is already ergonomically inferior).
