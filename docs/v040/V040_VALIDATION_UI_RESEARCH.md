# AKS V0.4.0 — Validation Inspector UI/UX Research

Design blueprint for the **Validation Inspector**, reusing V0.3.5's Dual View renderer (`reservedLayers.validation = 20`), `structuralSelectionBridge`, `@base-ui/react` popovers/tabs, `vaul` mobile bottom sheet, and **AKS Vermelho Mineral** CAD/CAE visual grammar.

---

## 1. Industry Patterns Synthesized (Robot, RFEM, SAP2000, SCIA, Solibri)

- **RFEM / Robot "Model Check" Dialog:** Categorized tree (`Topology`, `Properties`, `Supports/Releases`, `Loads`, `Kinematics`) with immediate count badges and 1-click "Select & Zoom" without closing the diagnostic list.
- **SCIA / Solibri Issue Isolation:** Clicking a finding isolates or dims the rest of the structure (`ghosted` physical context in Overlay/Split) while highlighting only the implicated nodes/members and their linked IFC physical elements.
- **Mechanism Mode Visualization (RFEM / SAP2000 Instability Inspector):** When SVD detects a `KinematicModeWitness`, render a subtle animated/static directional displacement vector overlay on Layer `20` (respecting `prefers-reduced-motion` with static arrows!) so the engineer immediately *sees* which joint rotates or translates freely.

---

## 2. Planned Inspector Layout & Ergonomics

1. **Six-Gate Readiness Strip (top of Validation Inspector):** Compact horizontal status chips (`Integrity · Topology · Properties · Compatibility · Kinematics · Solver [V0.5]`) using icon + text + semantic tone (never color alone!).
2. **Filterable Findings List:**
   - Filter by **Severity** (`Blocker`, `Warning`, `Info`) and **Domain** (`Topology`, `Properties`, `Boundary`, `Loads`, `Kinematics`, `Interoperability`).
   - Each card displays: stable code, localized plain-language explanation, implicated entity chips, provenance link (IFC `GlobalId`/`ExpressId` when applicable), non-destructive suggested fix hints, and three compact actions: **`Select`**, **`Fit`**, **`Isolate`**.
3. **Exportable Validation Report (JSON / Markdown):** Read-only structured snapshot containing revision ID, tolerance, gate statuses, and findings list for engineering review logs.
4. **Full PT-BR / EN / FR parity & WCAG 2.2 AA:** Keyboard navigable list, zero fake "Run Solver" buttons, and mobile access via the existing `vaul` bottom sheet tab architecture.
