# AKS V0.3.5 — Dual View UI/UX Industry Research

> **Phase A Consolidation Notice:** Consolidated into [V035_UI_SPECIFICATION.md](V035_UI_SPECIFICATION.md), [V035_RESEARCH.md](V035_RESEARCH.md) §3, and interactive non-destructive wireframes [mockups/dual-view-wireframes.html](mockups/dual-view-wireframes.html).

Benchmarking physical-analytical synchronization and dual-viewport workflows across leading structural engineering and OpenBIM platforms to ground AKS V0.3.5 in authentic CAD/CAE ergonomics (avoiding generic SaaS bloat).

---

## 1. Comparative Platform Analysis

| Platform | Physical / Analytical Presentation | Strengths to Adopt in AKS | Pitfalls to Avoid |
|---|---|---|---|
| **Autodesk Robot Structural Analysis** | Single viewport toggle (`Section Shapes` on/off) + multi-window MDI views | Instant keyboard/toolbar toggle between wireframe analytical axis and extruded 3D profile; clear load/support clarity over stick model. | Legacy MDI window clutter; separate windows desynchronize easily and overwhelm tablet viewports. |
| **Autodesk Revit (Analytical Model 2023+)** | Decoupled Analytical Members linked via explicit association to Physical Elements; side-by-side tiled views | Explicit physical-to-analytical link status and association inspector; clear visual highlighting of unassociated or offset elements. | Heavy modal view-template dialogs (`Visibility/Graphics` buried 3 menus deep). |
| **Dlubal RFEM 6** | Unified rendering modes (`Wireframe`, `Solid`, `Transparent Solid`) + Navigator Display tree | **Transparent Solid (`X-ray`) overlay** is the gold standard: engineers inspect loads, releases, and supports *inside* semi-transparent extruded sections. | Overly deep checkbox trees without quick presets (`Physical`, `Analytical`, `Overlay`, `Split`). |
| **CSI SAP2000 / ETABS** | Tiled 2–4 viewports (`Extrude View` toggle per window, `Shrink Objects` to expose releases/connectivity) | Per-pane display options + optional **member shrink** cue to visually separate end releases and node connectivity. | Synchronizing camera orbit across tiled panes requires manual commands instead of a 1-click link toggle. |
| **SCIA Engineer** | `Structure` vs `Analysis Model` toggle with color-coded structural alignment checks | Explicit highlighting of eccentricities and analytical alignment deltas directly in 3D. | Dense icon ribbons that degrade below `1280 px`. |
| **Tekla Structural Designer** | `Structural View` vs `Solver View` tabs with unified selection across views | Seamless cross-selection: clicking a beam in Physical highlights its analytical axis, end releases, and supports immediately. | Tab-only switching prevents side-by-side comparison without opening extra windows. |
| **Speckle Web Viewer** | WebGL single-canvas ghosting, section box, isolated selection, clean floating toolbar | Fast web-native ghosting (`opacity`), lightweight floating viewport bar, smooth clipping plane controls. | Generic BIM viewer lacks structural analytical symbology (DOFs, releases, load envelopes). |
| **Solibri** | Issue/discrepancy list synchronized to 3D isolate + transparent context | Clicking a discrepancy item (`FIX-M08` material mismatch, eccentric offset) frames and isolates the exact pair of physical + analytical entities. | Heavy desktop-only layout unsuitable for touch tablets. |

---

## 2. Synthesized AKS V0.3.5 UX Principles

1. **Four one-click viewport presets** in the compact top viewport bar: `Physical` · `Analytical` · `Overlay` · `Split` (using **AKS Vermelho Mineral** active indicator).
2. **RFEM-style Ghosted Overlay default:** In `Overlay` mode, Physical prisms default to `25%` opacity neutral shading so analytical centerlines, supports, releases, and loads stay crisp without visual occlusion.
3. **One-click Camera Link (`Linked` / `Independent`)** in `Split` mode, defaulting to `Linked` so orbiting one pane synchronously orbits the counterpart.
4. **Compact Layer & Opacity Popover:** Single non-blocking popover (not a full-screen modal) for layer visibility, physical shading (`By Material`, `By Section`, `Monochrome`, `Wireframe`), opacity slider, and clipping plane.
5. **Responsive Touch Strategy:**
   - Desktop (`≥ 1024 px`): supports `Split Horizontal` (side-by-side) with draggable `react-resizable-panels` handle.
   - Tablet (`768–1023 px`): supports `Split Vertical` or `Overlay` with touch-sized `44×44 px` controls.
   - Mobile (`< 768 px`): defaults to `Physical` / `Analytical` / `Overlay` fast-switch pills (split disabled or stacked on demand to preserve viewport legibility).
6. **Full PT-BR, EN, FR parity & WCAG 2.2 AA:** Keyboard shortcuts (`1–4` view presets, `L` link cameras, `W` wireframe) with focus-safe handling outside inputs.
