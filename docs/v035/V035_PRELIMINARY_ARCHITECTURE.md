# AKS V0.3.5 — Dual View System: Preliminary Architecture

> **Phase A Consolidation Notice:** This preliminary draft has been audited, refined, and superseded by the canonical Phase A specifications: [V035_AUDIT.md](V035_AUDIT.md), [V035_RESEARCH.md](V035_RESEARCH.md), [V035_RENDERER_CONTRACT.md](V035_RENDERER_CONTRACT.md), [V035_DUAL_VIEW_CONTRACT.md](V035_DUAL_VIEW_CONTRACT.md), and [V035_CODEX_HANDOFF.md](V035_CODEX_HANDOFF.md). The multi-viewport divergence with `V035_RENDERER_ARCHITECTURE_COMPARISON.md` is formally resolved in `V035_RESEARCH.md` §2 (`Option B + C*`: single `WebGLRenderer`, scissor multi-viewport, single canonical scene + `Layers 0..11` + per-pass pre-compiled materials/attributes, without adding `@react-three/drei`).

- **Target milestone:** `V0.3.5 — Dual View System`
- **Upstream baseline:** `V0.3.4 — Loads & Supports` (`Approved with limitations`)
- **Design rule:** `StructuralProject` remains the sole canonical source of truth. Dual View is strictly a **view, visual synchronization, inspection, and rendering-performance layer** — it introduces zero solver equations, zero duplicate domain models, and zero destructive mutations to imported IFC geometry.

---

## 1. Architectural Goals

1. **Four first-class visualization modes:**
   - **Physical Only:** Extruded structural sections (`physical-sections-layer`), imported IFC physical meshes, material/category shading, wireframe/monochrome toggles.
   - **Analytical Only:** Nodes, centerlines, local triads, supports (6 DOFs), end releases, loads, rigid offsets, and clear-span indicators.
   - **Unified Overlay:** Physical + Analytical simultaneously in a single viewport with independent per-layer opacity, ghosting (`X-ray` physical envelope over crisp analytical lines), and depth bias.
   - **Split View (Side-by-Side / Stacked):** Dedicated Physical pane and Analytical pane rendered simultaneously with configurable split orientation (horizontal on desktop, vertical/tabbed toggle on tablet/mobile) and resizable divider (`react-resizable-panels`).
2. **Synchronized inspection across representations:**
   - **Camera sync toggle:** `linked` (orbit/pan/zoom mirrored between panes with identical target & quaternion) vs `independent` (separate camera rigs per pane).
   - **Cross-selection & cross-hover:** Selecting or hovering an analytical member (`memberId`), node (`nodeId`), or physical IFC element (`physicalId`) highlights all linked counterparts in both views using `StructuralProject` provenance maps (`physicalAnalyticalLinks`).
   - **Synchronized clipping / section planes:** Shared global clipping plane state (or per-pane override) so engineers can slice physical and analytical models at identical elevations.
3. **Physical-Analytical Discrepancy Inspection:**
   - Visualizes existing `StructuralProject` provenance and diagnostics (e.g., `FIX-M08` physical material without analytical counterpart, unmapped IFC physical elements, eccentricity/end-offset deltas between physical centroid and analytical axis, missing sections).
4. **Future-ready extension hooks (without implementing them in V0.3.5):**
   - Declarative slot contracts for `V0.4.0` validation overlays, `V0.6.0` deflected shapes & force diagrams ($N, V, M, T$), `V0.7.0` FEM surface meshes, and `V0.7.1–V0.7.4` MEP federation / clash / opening overlays.

---

## 2. High-Level System Architecture

```text
                StructuralProject (Single Source of Truth)
                                   │
           ┌───────────────────────┼───────────────────────┐
           ▼                       ▼                       ▼
   Geometry / Mesh Cache    Analytical Layer Cache   Discrepancy Query
 (Definition + Revision)   (Nodes/Lines/Loads/DOF)  (Provenance & Offsets)
           │                       │                       │
           └───────────────────────┼───────────────────────┘
                                   ▼
                 DualViewState (Zustand UI-only store)
        [layoutMode, cameraSync, paneConfigs, layerOpacity, clip]
                                   │
                                   ▼
          Single WebGLRenderer + Scissor / Multi-Viewport Host
                 ┌─────────────────┴─────────────────┐
                 ▼                                   ▼
         Pane A (Physical)                  Pane B (Analytical)
     [Shared Scene + LayerMask]        [Shared Scene + LayerMask]
```

- **Recommended renderer topology:** **Single `WebGLRenderer` with scissor/multi-viewport rendering over a shared scene + Three.js `Layers` bitmask** (full comparative analysis in `V035_RENDERER_ARCHITECTURE_COMPARISON.md`).
- **Why UI-only state:** Layout mode, split ratio, opacity, wireframe, camera link, and clipping planes belong exclusively in the viewer Zustand store (`dual-view-workspace.ts`) — **never** in Undo/Redo structural authoring history or `StructuralProject` domain state.

---

## 3. Layer Taxonomy & Bitmask Assignment

| Three.js Layer | Semantic Group | Default in Physical Pane | Default in Analytical Pane | Overlay Default |
|---|---|---|---|---|
| `0` | Reference grid, axes, gizmo helpers | Visible | Visible | Visible |
| `1` | Extruded physical member prisms (`InstancedMesh`) | Visible (`opacity: 1.0`) | Hidden | Ghosted (`opacity: 0.25`) |
| `2` | Imported IFC physical reference meshes | Visible (`opacity: 0.85`) | Hidden | Ghosted (`opacity: 0.20`) |
| `3` | Analytical nodes, centerlines, clear spans | Hidden | Visible (`opacity: 1.0`) | Visible (`opacity: 1.0`) |
| `4` | Supports (6 DOFs) & member end releases | Hidden | Visible | Visible |
| `5` | Active load case / combination graphics & labels | Hidden | Visible | Visible |
| `6` | Local coordinate triads & section orientation cues | Optional | Optional | Optional |
| `7` | Discrepancy & selection highlights (cross-view) | Visible | Visible | Visible |
| `8–11` | Reserved slots (`V0.4` validation, `V0.6` results, `V0.7` FEM, `V0.7.1+` MEP) | — | — | — |
