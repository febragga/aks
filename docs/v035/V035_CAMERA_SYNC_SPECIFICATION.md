# AKS V0.3.5 — Camera Synchronization Specification

Defines exact mathematical framing, zero-drift synchronization, aspect-ratio compensation, and interaction rules for `viewport-cameras.ts` and `camera-state.ts` across `Physical`, `Analytical`, `Overlay`, and `Split` modes.

---

## 1. Canonical Camera Pose Representation

Preserve `CameraPose` in `camera-state.ts:20-27` (Three.js Y-up viewport coordinates):
```ts
export interface CameraPose {
  position: Vec3;
  target: Vec3;
  up: Vec3;
  projection: "perspective" | "orthographic";
  height: number;          // World-space vertical span at target plane (m)
  verticalFovDeg?: number; // Default 50°
}
```

---

## 2. Aspect-Ratio-Preserving Framing Across Unequal Panes

When Pane A (`aspect_A = w_A / h_A`) drives linked Pane B (`aspect_B = w_B / h_B`), naively copying `source` directly clips the structure horizontally whenever `aspect_B < aspect_A` (e.g., `splitRatio = 0.70` leaving a narrow `0.30` pane).

### Mathematical Framing Rule (`fitAspectScale`)
Define the canonical framing height $H_{\text{ref}}$ normalized against unit square framing:
$$H_{\text{eff}}(H, a) = H \cdot \frac{\min(1, a_{\text{src}})}{\min(1, a_{\text{dst}})}$$
- **Orthographic peer:**
  - Copy `target`, viewing direction $\hat{\mathbf{v}} = \frac{\mathbf{p}_{\text{src}} - \mathbf{t}_{\text{src}}}{\|\mathbf{p}_{\text{src}} - \mathbf{t}_{\text{src}}\|}$, and `up`.
  - Set `height_dst = H_eff(source.height, a_src, a_dst)`.
  - Half-height $h/2 = \text{height\_dst} / 2$; frustum `left = -h/2 * a_dst`, `right = +h/2 * a_dst`, `top = +h/2`, `bottom = -h/2`, `zoom = 1`.
  - When `a_src === a_dst`, scale factor is identically `1.0` (exact parity).
- **Perspective peer:**
  - Preserve `verticalFovDeg` ($\theta_v = \text{source.verticalFovDeg} ?? 50^\circ$).
  - Compute target world height `height_dst = H_eff(source.height, a_src, a_dst)`.
  - Compute exact camera distance $d_{\text{dst}} = \frac{\text{height\_dst}}{2 \tan(\theta_v / 2)}$.
  - Set $\mathbf{p}_{\text{dst}} = \mathbf{t}_{\text{src}} + d_{\text{dst}} \cdot \hat{\mathbf{v}}$, `up = source.up`.
  - **Fixes existing bug in `viewport-cameras.ts:224`** where `viewHeightAtDistance(1)` ignored non-default `verticalFovDeg`.

---

## 3. Loop Prevention, Zero Drift & Zero React Re-Renders Per Frame

1. **Imperative-only sync inside `OrbitControls` `"change"` listener:**
   - Guard peer updates with a re-entrancy lock `let syncingSlot: number | null = null`.
   - When slot `index` fires `"change"`: if `syncingSlot !== null` return immediately; set `syncingSlot = index`, update peers directly via `configure(...)`, clear `syncingSlot = null`, and call R3F `invalidate()` once.
   - **Zero `useDualView.setState()` or React `setState()` calls per orbit/pan/zoom frame.** Pose persistence into store happens only on `"end"` (pointer release / wheel settle) or explicit save/preset.
2. **Eliminate accumulated floating-point drift:**
   - Always compute `peer.pose` directly from `source.pose` (absolute source-to-peer projection), **never** by adding incremental deltas $(\Delta\mathbf{p}, \Delta q)$ onto `peer.pose`!
   - Normalize $\hat{\mathbf{v}}$ and orthogonalize $\mathbf{u}' = \text{normalize}(\mathbf{u} - (\mathbf{u}\cdot\hat{\mathbf{v}})\hat{\mathbf{v}})$ before `lookAt` to prevent gimbal skew across repeated rotations.

---

## 4. Command, Navigation Cube & Link-Toggle Semantics

| Trigger | `cameraSync === "linked"` | `cameraSync === "independent"` |
|---|---|---|
| **Orbit / Pan / Zoom in Pane `i`** | Updates Pane `i` and mirrors framed pose to peer pane instantaneously. | Updates Pane `i` only. |
| **Projection toggle (`Persp` ↔ `Ortho`)** | Switches active pane and mirrors projection to peer pane (preserving `height`). | Switches active pane only. |
| **Navigation Cube click / drag / `rotate90` / `Home`** | Drives `activePane` and syncs peer during each transition frame (`slots[index].transition`). | Drives `activePane` only; Navigation Cube displays `activePane`'s live quaternion. |
| **Predefined views (`Top`, `Front`, `Right`, `Axonometric`)** | Applies smoothly to `activePane` and syncs peer. | Applies to `activePane` only. |
| **`Fit All` / `Fit Selection`** | Computes union bounding sphere of visible/selected entities across the active pane (or bridged IDs if linked) and frames both panes cleanly. | Frames `activePane` only. |
| **Clipping Plane (`shared` vs `independent`)** | In `shared` clipping mode, both panes receive identical `Plane[]` slice; in `independent`, each pane applies its own `PaneClippingState`. | Same (clipping sync is configurable independently of camera link). |
| **Toggling `independent` → `linked`** | **Active pane wins:** immediately runs a single smooth transition (or instant snap under `prefers-reduced-motion: reduce`) aligning the inactive pane's camera to `activePane`'s pose. | — |
| **Toggling `linked` → `independent`** | Both panes freeze at their current poses with zero camera jump; subsequent interactions affect only the interacted pane. | — |
