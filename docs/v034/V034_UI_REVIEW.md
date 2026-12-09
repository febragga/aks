# AKS V0.3.4 — UI/UX, Symbology & Accessibility Review

Evaluated from the perspective of an experienced structural engineer using Autodesk Robot, SAP2000, RFEM, SCIA Engineer, and AltoQi Eberick, while enforcing AKS's **Vermelho Mineral** CAD/CAE identity, PT-BR/EN/FR parity, and WCAG 2.2 AA accessibility.

---

## 1. Visual Identity & Brand Audit

- **Issue detected (`REV-L01`) & fixed (`FIX-L01`):** Load workspace active tabs, fieldset borders, and hover badges initially retained AKG blue tokens (`#124c84`, `#dbeafe`, `#a7bace`, `#edf5fe`, `#1e3551`) in `aks/app/globals.css`. Replaced with **AKS Vermelho Mineral** (`#9E3B3E` light / `#E5B2B3` dark) and neutral surfaces while keeping error/warning semantic colors distinct from brand accent.
- **Example beam orientation (`REV-L02`) & fixed (`FIX-L02`):** Built-in load examples (`loads/examples.ts`) previously set `referenceZ: [0, 1, 1]`, tilting horizontal beams $45^\circ$ sideways in the physical preview. Fixed to upright `[0, 0, 1]` (non-vertical) and `[1, 0, 0]` (vertical), confirmed visually in `docs/v034/evidence/loads-desktop-physical-pt.png`.

---

## 2. 3D Symbology & Viewport Clarity

- **Issue detected (`REV-L03`) & fixed (`FIX-L03`):** Load arrowheads and support icons in `load-layer.ts` originally rendered flat single-plane geometry that vanished edge-on during 3D orbit. Upgraded to orthogonal dual-plane arrowheads (`fin2`) and 4-edge 3D pyramid / cross-plate support symbology.
- **Visual distinction of physical entities:** Forces, moments, distributed envelopes, thermal indicators, fixed/pinned/roller/spring supports, and end-release markers remain visually distinguishable against both light and dark neutral backgrounds.
- **Remaining minor UX polish (`REV-L07`):** When multiple loads overlap on the same member span (`loads-desktop-physical-pt.png`), canvas sprite pills can stack near the midpoint. Scheduled for screen-space staggering and LOD toggling in **V0.3.5**.

---

## 3. Professional Workflow & Ergonomics

- **Strengths:**
  - Compact modal/drawer workflow integrated directly into the workspace without cluttering the 3D viewport.
  - Explicit separation of **Supports (6 DOFs)**, **Member End Releases**, **Load Cases**, **Load Actions**, **Self-Weight**, and **Linear Combinations**, with clear SI/engineering unit selectors (`kN`, `kN/m`, `kN·m`, `tf`, `kip`, `°C`, `°F`).
  - Live preview before committing transactions (`loads-desktop-trapezoid-pt.png`) and full Undo/Redo descriptions.
  - Explicit **static applied resultant summary** with clear disclaimer that reactions, internal forces, and stability are **not** computed yet (`solverReady: false`).
  - 12 built-in reproducible examples accessible via the **Examples** menu and `/viewer/?load-example=<id>`.

---

## 4. Accessibility, Responsiveness & Localization

| Suite | Viewport & Locale | Theme | Next.js | Static Export | Axe Violations | Console/Page/HTTP Errors |
|---|---|---|---|---|---|---|
| `test:loads:browser` | Desktop PT-BR, Tablet EN (emulated), Mobile FR (emulated) | Light + Dark | **PASS** | **PASS** | `0` | `0` |
| `test:supports:browser` | Desktop PT-BR, Tablet EN (emulated), Mobile FR (emulated) | Light + Dark | **PASS** | **PASS** | `0` | `0` |
| `test:roadmap:browser` | Desktop/Mobile, PT-BR/EN/FR, `#roadmap` fragment | Light + Dark | **PASS** | **PASS** | `0` | `0` |
| `test:materials:browser` | Desktop/Tablet, PT-BR/EN/FR | Light + Dark | **PASS** | **PASS** | `0` | `0` |

- **Caveat:** Tablet and mobile checks were executed in Playwright device emulation, not on physical tablet hardware.
- **Evidence refreshed post-fixes:**
  - `docs/v034/evidence/loads-desktop-trapezoid-pt.png`
  - `docs/v034/evidence/loads-desktop-physical-pt.png`
  - `docs/v034/evidence/supports-tablet-en-dark.png`
  - `docs/v034/evidence/supports-mobile-fr-light.png`
