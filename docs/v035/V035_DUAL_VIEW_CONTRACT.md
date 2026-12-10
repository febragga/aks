# AKS V0.3.5 — Dual View Workspace State & Preferences Contract

Defines the purely visual Zustand store (`useDualView`) and its separate, versioned local persistence schema. **Zero fields in this contract may enter `StructuralProject` (`schemaVersion: 1`) or `StructuralHistoryState` (Undo/Redo).**

---

## 1. Core Visual State Types

```ts
export type DualViewPreset = "physical" | "analytical" | "overlay" | "split";
export type SplitOrientation = "horizontal" | "vertical";
export type CameraSyncMode = "linked" | "independent";
export type PhysicalShadingMode =
  | "by-material"
  | "by-section"
  | "by-element-type"
  | "monochrome"
  | "wireframe";
export type LabelLodMode = "auto" | "all" | "none";
export type OverlayPickPriority = "analytical-first" | "physical-first";

export interface PaneLayerState {
  // Physical group
  physicalPrisms: boolean;
  physicalPrismOpacity: number;       // 0.05..1.0
  physicalShading: PhysicalShadingMode;
  ifcPhysical: boolean;
  ifcPhysicalOpacity: number;         // 0.05..1.0
  // Analytical group
  analyticalNodes: boolean;
  analyticalMembers: boolean;
  analyticalOpacity: number;          // 0.10..1.0
  localAxes: boolean;
  cplaneAndGrid: boolean;
  supports: boolean;
  releases: boolean;
  loads: boolean;
  offsetsAndClearSpan: boolean;
  identifiers: boolean;
  discrepancies: boolean;
  // Overlay depth & picking
  analyticalOnTop: boolean;
  pickPriority: OverlayPickPriority;
}

export interface PaneClippingState {
  mode: "shared" | "independent";
  enabled: boolean;
  axis: "x" | "y" | "z" | "custom";
  normal: readonly [number, number, number];
  positionM: number;
  inverted: boolean;
}

export interface DualViewPaneState {
  slot: 0 | 1;
  role: "physical" | "analytical" | "overlay";
  layers: PaneLayerState;
  labelLod: LabelLodMode;
  maxVisibleLabels: number;           // Default 40 (clamped 10..200)
  displayScale: number;               // Load/support symbol scale factor [0.25..4.0]
  clipping: PaneClippingState;
}

export interface DualViewInspectionPrefs {
  showDiscrepancyInspector: boolean;
  discrepancyFilter: "all" | "divergence" | "absence" | "not-evaluated";
  highlightLinkedOnHover: boolean;
  showPaneLegends: boolean;
  autoFrameOnDiscrepancyClick: boolean;
}

export interface DualViewWorkspaceState {
  preset: DualViewPreset;
  splitOrientation: SplitOrientation; // Default "horizontal" (>=1024px), "vertical" (768..1023px)
  splitRatio: number;                 // Clamped [0.25, 0.75], default 0.5
  activePane: 0 | 1;
  maximizedPane: 0 | 1 | null;
  cameraSync: CameraSyncMode;         // Default "linked" in Split
  panes: readonly [DualViewPaneState, DualViewPaneState];
  inspection: DualViewInspectionPrefs;
  // Future reserved layer slots (read-only disabled in V0.3.5)
  readonly reservedSlots: {
    readonly validation: false;       // Layer 8 (V0.4.0)
    readonly results: false;          // Layer 9 (V0.6.0)
    readonly femSurface: false;       // Layer 10 (V0.7.0)
    readonly mepCoordination: false;  // Layer 11 (V0.7.1–V0.7.4)
  };
}
```

---

## 2. Preset Behavior & Defaults

| Preset | Visible Slots | Pane 0 Role & Defaults | Pane 1 Role & Defaults | Camera Sync |
|---|---|---|---|---|
| **`physical`** | `[0]` | `physical`: prisms `1.0` (`by-material`), IFC `1.0`, analytical layers `off` | Hidden | N/A |
| **`analytical`** | `[0]` | `analytical`: nodes/members/supports/releases/loads/CPlane/offsets `on`, physical `off` | Hidden | N/A |
| **`overlay`** | `[0]` | `overlay`: prisms `0.28` (translucent), IFC `0.20`, analytical `1.0` (`analyticalOnTop: true`, `pickPriority: "analytical-first"`) | Hidden | N/A |
| **`split`** | `[0, 1]` | `physical` (solid `1.0`) — switchable to `overlay` | `analytical` (crisp nodes, members, 6-DOF, loads, offsets) | `linked` (default), toggleable to `independent` |

- **Maximize / Restore:** Double-clicking a pane header or pressing the maximize button sets `maximizedPane = slot` without losing `splitRatio` or the hidden pane's camera/layer settings. Restoring sets `maximizedPane = null`.
- **Responsive downgrade (`< 768 px`):** If `preset === "split"` on a mobile viewport `< 768 px`, the viewport renders the `activePane` full-bleed with a 1-tap `Pane 1 / Pane 2` pill switcher while preserving `preset` state if resized back to desktop.

---

## 3. Separate Versioned Visual Preferences Persistence

Visual preferences are persisted locally in `localStorage` under a dedicated versioned key — **never** inside `*.aks.json`:
- **Storage key:** `aks:v035:dual-view-prefs:v1:<projectScopeKey>`
- **Contract:**
```ts
export interface DualViewPreferencesV1 {
  readonly schema: "aks-dual-view-preferences";
  readonly version: 1;
  readonly preset: DualViewPreset;
  readonly splitOrientation: SplitOrientation;
  readonly splitRatio: number;
  readonly cameraSync: CameraSyncMode;
  readonly panes: readonly [DualViewPaneState, DualViewPaneState];
  readonly inspection: DualViewInspectionPrefs;
}
```
- Unknown keys or out-of-range numbers are clamped/sanitized on load; corrupt JSON falls back silently to defaults without affecting `StructuralProject`.
- **Authoring History Boundary:** Switching presets, resizing split ratio, orbiting, toggling layers, changing opacity/shading, or moving clipping planes **never** calls `pushHistoryRecord()` and **never** alters `canUndo`/`canRedo`.
