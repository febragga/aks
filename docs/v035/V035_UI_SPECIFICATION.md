# AKS V0.3.5 — Dual View UI/UX Specification

Preserves AKS's authentic CAD/CAE engineering aesthetic, **Vermelho Mineral** brand tokens (`#9E3B3E` light / `#E5B2B3` dark), `@base-ui/react` + pure CSS `light-dark()`, `react-resizable-panels`, `vaul`, WCAG 2.2 AA accessibility, and full **PT-BR / EN / FR** localization.

- **Non-destructive visual wireframes:** [dual-view-wireframes.html](mockups/dual-view-wireframes.html) (Desktop `1440×900`, Tablet `768×1024`, Mobile `375×812`, interactive light/dark theme toggle).

---

## 1. Layout & Viewport Controls

### 1.1 Compact Dual View Toolbar (Integrated into `.aks-view-strip`)
Replaces the binary `Physical | Analytical` switch in `viewer.tsx:848-851` with a compact, single-row CAD/CAE control bar:
1. **4-Mode Segmented Switch (`role="group"`):** `Physical` (`1`) · `Analytical` (`2`) · `Overlay` (`3`) · `Split` (`4`) — active button uses Vermelho Mineral (`#9E3B3E` / `#E5B2B3`) with accessible contrast $\ge 4.5:1$ and visible focus ring.
2. **Split Orientation & Camera Link (visible in `Split`):**
   - Orientation toggle: Horizontal (`Columns2`) / Vertical (`Rows2`).
   - Camera Sync toggle (`L`): `Linked` (`Link2`, pressed) / `Independent` (`Unlink2`).
3. **Layers & Opacity Popover (`@base-ui/react` Popover, non-blocking):**
   - Scoped to the **active pane** (with clear badge `Pane 1 · Physical` or `Pane 2 · Analytical`).
   - Grouped toggles: Physical Prisms (+ opacity slider `5%–100%`), IFC Original (+ opacity slider `5%–100%`), Shading (`By Material`, `By Section`, `By Element Type`, `Monochrome`, `Wireframe`), Analytical Nodes/Members/Offsets/Local Axes/CPlane, Supports/Releases, Loads, Clipping Plane (`Shared` vs `Pane Only`).
   - Overlay-only controls: `Analytical On Top` depth toggle & `Pick Priority` (`Analytical first` / `Physical first`).
4. **Label LOD Cycle / Menu:** `Auto` · `All` · `None` (`REV-L07`), displaying visible vs total count (e.g., `Labels: Auto (24/180)`).
5. **Discrepancy Inspector Button:** Shows numeric count badge separated by epistemic priority (`3` divergences / total) and opens the right-hand Discrepancy tab/drawer.

### 1.2 Active Pane Indicator, Maximize & Accessible Split Divider
- **Active Pane Frame:** Subtle `2px` inner outline in AKS Vermelho Mineral (`var(--aks-accent)`) + compact top-left pill (`PANE 1 · PHYSICAL · ACTIVE` vs neutral `PANE 2 · ANALYTICAL`), ensuring state is never carried by color alone (text + border + `aria-pressed`).
- **Per-Pane Quick Actions (top-right of pane header):** Projection badge (`PERSP` / `ORTHO`), Role switcher (`Physical` / `Analytical` / `Overlay`), and `Maximize / Restore` button (`M` or double-click header).
- **Accessible Split Divider:** Uses `react-resizable-panels` (`Separator`) or ARIA `role="separator"` (`aria-orientation`, `aria-valuenow`, `aria-valuemin="25"`, `aria-valuemax="75"`, `tabIndex={0}`) supporting pointer drag AND keyboard `ArrowLeft`/`ArrowRight` (`ArrowUp`/`ArrowDown` in vertical split) in `5%` steps, plus `Home`/`End`/`Enter` (reset to `50%`).

### 1.3 Legends & Discrepancy Inspector Panel
- **Compact Collapsible Legend:** When `By Material`, `By Section`, or `By Element Type` is active, displays color swatches with click-to-filter inside the Layer Popover or optional bottom-left pane chip (never blocking 3D workspace).
- **Discrepancy Inspector:** Filter pills (`All`, `Divergences`, `Absences`, `Not Evaluated`), clear epistemic tags (`Proven divergence`, `Absence — not necessarily an error`, `Not evaluated`), metric display in project units (`mm`/`cm`/`m`), and click-to-bridge-and-frame action.

---

## 2. Responsive Breakpoints

| Breakpoint | Default Split Behavior | Layer Manager & Discrepancy UI | Touch & Accessibility |
|---|---|---|---|
| **Desktop (`≥ 1024 px`)** | `Split Horizontal` (side-by-side `50/50`, resizable `25%–75%`) | Floating `@base-ui/react` popover + docked right Inspector tab | Full keyboard shortcuts (`1–4`, `L`, `W`, `M`, `Arrow` divider) |
| **Tablet (`768–1023 px`)** | `Split Vertical` (stacked top/bottom) or `Overlay` | Compact popover + slide-over right panel | Minimum `44×44 px` touch hit targets, `0 px` horizontal overflow |
| **Mobile (`< 768 px`)** | Single/Overlay mode (`Physical | Analytical | Overlay`); if `Split` was active, exposes `Pane 1 / Pane 2` fast pill | `vaul` bottom sheet with tabs (`Layers`, `Discrepancies`, `Inspector`) | `0 px` horizontal overflow, respects `prefers-reduced-motion` |

---

## 3. Keyboard Shortcuts & Localization (PT-BR / EN / FR)

All shortcuts fire **only** when focus is outside `<input>`, `<textarea>`, `<select>`, and `CommandBar`:

| Key | Action | PT-BR | EN | FR |
|---|---|---|---|---|
| `1` | Physical preset | Físico | Physical | Physique |
| `2` | Analytical preset | Analítico | Analytical | Analytique |
| `3` | Overlay preset | Sobreposição | Overlay | Superposition |
| `4` | Split View preset | Vista dividida | Split View | Vue divisée |
| `L` | Toggle Camera Link | Vincular câmeras | Link cameras | Lier les caméras |
| `W` | Toggle Wireframe (active pane) | Aramado | Wireframe | Filaire |
| `M` | Maximize / Restore active pane | Maximizar painel | Maximize pane | Agrandir le panneau |

**Prohibited UI elements:** Zero fake buttons or placeholders simulating V0.4.0 validation pass/fail, V0.5.0 "Run Analysis", V0.6.0 deformed shape/diagrams, or V0.7.1 MEP clash buttons. Reserved layer slots (`Layers 8–11`) remain code-only contracts until their milestones are implemented.
