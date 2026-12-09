# AKS V0.3.3 — Material Library UI & Viewport Specification

- **Design System:** AKS Structural Design System (`aks/app/globals.css`), Mineral Red institutional accent (`#9E3B3E` light / `#E5B2B3` dark), neutral architectural surfaces, `light-dark()` tokens, Geist + Geist Mono typography.
- **Languages:** Full parity in `PT-BR`, `EN`, and `FR` (`aks/src/features/viewer/material-copy.ts`).
- **Accessibility:** WCAG 2.2 AA (`0` Axe violations, native `<dialog>`, keyboard focus management, `0 px` horizontal overflow on `375 px` phone and `768 px` tablet).

---

## 1. Entry Points & Layout Coherence

The **Material Library** (`aks/src/features/viewer/components/material-library.tsx`) mirrors the proven layout and interaction model of `SectionLibrary` (`.gg-dialog.aks-section-dialog`):
- **Entry points:**
  1. Project Explorer (`structural-project.tsx`): button **Biblioteca de materiais** / **Material library** / **Bibliothèque de matériaux** directly alongside **Biblioteca de seções**.
  2. Member Inspector (`structural-project.tsx`): quick material badge + action button to open Material Library with current selection active, plus an inline **Stiffness summary** ($EA, EI_y, EI_z, GJ, m'$) when both section and material are assigned.
  3. Authoring defaults: optional **Active authoring material** selector (parallel to active authoring section) for newly created members/polylines/generators.

### 2-Column Workspace Layout (`.aks-section-workspace`)
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [AKS Mark] Biblioteca de materiais                                 [Fechar]│
├──────────────────────┬─────────────────────────────────────────────────────┤
│ [+ Novo material]    │ C30 · Concreto (ABNT NBR 6118:2023 ref.)  [MPa ▾]   │
│                      │                                                     │
│ Origem: [Projeto ▾]  │ ┌─ Propriedades & Proveniência ───────────────────┐ │
│   • Projeto          │ │ E   26.838 MPa     [Referência de catálogo]     │ │
│   • Biblioteca padrão│ │ ν   0,20           [Referência de catálogo]     │ │
│   • Importados IFC   │ │ G   11.183 MPa     [Derivado isotrópico]        │ │
│   • Biblioteca pess. │ │ K   14.910 MPa     [Derivado isotrópico]        │ │
│                      │ │ ρ   2.500 kg/m³    [Referência de catálogo]     │ │
│ Busca: [___________] │ │ γ   24,52 kN/m³    [Derivado ρ·g]               │ │
│ Categoria: [Todas ▾] │ │ αT  10,0×10⁻⁶ /K   [Referência de catálogo]     │ │
│                      │ │ fck 30,0 MPa       [Referência de catálogo]     │ │
│ ▸ C30 (4 barras)     │ └─────────────────────────────────────────────────┘ │
│ ▸ ASTM A36 (2 bar.)  │                                                     │
│ ▸ Custom Mat (0)     │ ┌─ Diagrama σ–ε (Linear Isotrópico) ─┐ ┌─ Comparar ┐│
│                      │ │  SVG linear σ = E·ε                │ │ [A36 ▾]   ││
│                      │ │  (marcadores de referência fc/fy)  │ │ ΔE, Δρ... ││
│                      │ └────────────────────────────────────┘ └───────────┘│
│                      │                                                     │
│                      │ Atribuição: 2 barras selecionadas                   │
│                      │ [Atribuir] [Duplicar] [Salvar pessoal] [Exportar]   │
└──────────────────────┴─────────────────────────────────────────────────────┘
```

---

## 2. Four Library Shelves

| Shelf | Behavior | Actions |
|---|---|---|
| **Project (`project`)** | Materials stored in `activeModel.materials` with usage count (`getMaterialMembers(id).length`) | Assign to selected members, Unassign, Edit (shared update with affected member count warning), Rename, Duplicate, Select assigned members, Isolate members by material, Save to personal library, Export `.aks.json`, Delete (with replacement selector if in use) |
| **Standard Library (`standard`)** | Curated reference materials (`materials/catalog.ts`) | Inspect properties/origin/limitations, Compare, Add to project, Add & assign to selected members, Derive editable copy |
| **IFC Imported (`ifc`)** | Materials parsed from active IFC model (both analytical and inspectable physical `IfcMaterial` records) | Inspect raw `declared` STEP references (`#expressId`, original units), Highlight missing/ambiguous properties, Incorporate copy into project, Duplicate to customize |
| **Personal (`personal`)** | Local browser storage (`aks-personal-materials-v1`, up to 100 entries) | Rename, Duplicate, Delete, Add to project, Add & assign |

---

## 3. Editor, Live Derivation & Unit Switching

- **Display unit selector** (presentation only; SI stored internally):
  - Stress / Modulus: `MPa` (default), `GPa`, `kPa`, `Pa`
  - Density / Weight: `kg/m³` + `kN/m³`
  - Thermal expansion: `10⁻⁶ /K` (`µm/m·K`)
- **Fields:**
  - Identity: Name (`required`), Category (`select` of 8 categories), Structural Class (optional string, e.g., `C30`, `A572 Gr.50`), Constitutive Model (`linear-isotropic` active; future models clearly marked `indisponível para cálculo`).
  - Elastic block: $E$, $\nu$, and optional $G$ / $K$ override checkboxes/fields. When $G$ or $K$ is left blank, the form displays the live derived isotropic value with badge `Derivado isotrópico`. When all three $(E, G, \nu)$ are entered, the form displays live discrepancy $\delta_G$ (`%`) and emits warning (`0.5%–5%`) or error (`> 5%`) with a one-click **"Recalcular G isotrópico"** button.
  - Physical & thermal: $\rho$ (derives $\gamma = \rho g_0$ live) or $\gamma$ (derives $\rho$), $\alpha_T$.
  - Strengths (optional): $f_c$, $f_t$, $f_y$, $f_u$ (validates $f_u \ge f_y$ when both filled).
  - Notes & display color swatch (optional, from accessible architectural palette).
- **Readiness & Diagnostic Indicators:**
  - Compact readiness strip: `Elástico linear 3D` (`✓` / `—`), `Peso próprio` (`✓` / `—`), `Térmico` (`✓` / `—`), `Resistências` (`✓` / `—`).
  - Clear inline `role="status"` / `role="alert"` banners for missing $E$, invalid $\nu \notin (-1, 0.5)$, inconsistent $E/G/\nu$, or unsupported constitutive model.

---

## 4. Stress–Strain Diagram (`material-chart.tsx`)

- Pure crisp SVG (`viewBox="0 0 280 185"`), `role="img"`, localized `aria-label`.
- Axes: horizontal strain $\varepsilon$ (`‰` or `×10⁻³`), vertical stress $\sigma$ (active display unit, e.g., `MPa`), origin crosshair `(0, 0)`.
- Plots **strictly the linear elastic line** $\sigma = E \cdot \varepsilon$ in AKS Mineral Red (`var(--gg-accent)`), annotated with slope label $E$ and optional hollow reference markers for declared $f_y$, $-f_c$, or $f_t$.
- Explicit caption: *"Modelo constitutivo: Elástico linear isotrópico (V0.3.3). Marcadores de resistência são apenas referência."*
- Never renders synthetic nonlinear or plastic curves.

---

## 5. Optional Viewport Visualization by Material

- Extend viewport color mode selector (`structural-workspace.ts`, `structural-layer.ts`, `physical-sections-layer.ts`):
  - `Default` (AKS neutral / Mineral Red selection)
  - `By Section` (existing `sectionColors`)
  - `By Material` (new `materialColors`: deterministic accessible palette per `materialId`, with subtle neutral gray for unassigned members and a compact legend chip in Explorer/toolbar; never uses error-danger crimson for ordinary materials).
- Switching color mode preserves camera pose, canvas element, and entity picking by ID.

---

## 6. Responsive & Accessibility Requirements

- Desktop (`1440×900`): 2-column modal (`min(calc(100dvw - 24px), 1040px)`), side-by-side chart & property table.
- Tablet (`768×1024`) & Phone (`375×812`): stacks cleanly into single column with `0 px` horizontal overflow.
- Contrast: all text, badges, chart labels, and table headers meet WCAG 2.2 AA (`>= 4.5:1` normal text, `>= 3:1` UI graphics) in both light and dark modes.
- Keyboard: Tab, Shift+Tab, Escape close, Enter form submit, native focus return on dialog close.
