# AKS V0.3.5 — Dual View Contract Draft

> **Phase A Consolidation Notice:** Superseded by the canonical Phase A contracts: [V035_DUAL_VIEW_CONTRACT.md](V035_DUAL_VIEW_CONTRACT.md) (including separate `DualViewPreferencesV1` persistence), [V035_RENDERER_CONTRACT.md](V035_RENDERER_CONTRACT.md), [V035_SELECTION_BRIDGE_SPECIFICATION.md](V035_SELECTION_BRIDGE_SPECIFICATION.md), and [V035_DISCREPANCY_SPECIFICATION.md](V035_DISCREPANCY_SPECIFICATION.md).

Draft TypeScript contracts for the Dual View viewport, layer visibility, camera synchronization, cross-selection, and discrepancy inspection layers. These contracts live strictly in viewer/workspace UI state and **do not** bump `StructuralProject.schemaVersion` (`1`).

---

## 1. Layout, Camera & Pane Contracts

```ts
export type DualViewLayoutMode =
  | "physical"
  | "analytical"
  | "overlay"
  | "split-horizontal"
  | "split-vertical";

export type CameraSyncMode = "linked" | "independent";

export type PhysicalShadingMode =
  | "by-material"
  | "by-section"
  | "monochrome"
  | "wireframe";

export interface PaneCameraState {
  position: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
  projection: "perspective" | "orthographic";
  fovDeg?: number;
  zoom: number;
}

export interface LayerVisibilityConfig {
  physicalPrisms: { visible: boolean; opacity: number; shading: PhysicalShadingMode };
  ifcReference: { visible: boolean; opacity: number };
  analyticalMembers: { visible: boolean; opacity: number };
  analyticalNodes: { visible: boolean };
  supports: { visible: boolean };
  releases: { visible: boolean };
  loads: { visible: boolean; showLabels: boolean; labelLod: "auto" | "all" | "none" };
  localAxes: { visible: boolean };
  offsets: { visible: boolean };
  discrepancies: { visible: boolean };
}

export interface ViewportPaneConfig {
  id: "primary" | "secondary";
  role: "physical" | "analytical" | "overlay";
  layers: LayerVisibilityConfig;
  camera: PaneCameraState;
}
```

---

## 2. Synchronization & Cross-Selection Contracts

```ts
export interface ClippingPlaneState {
  enabled: boolean;
  axis: "x" | "y" | "z" | "custom";
  normal: [number, number, number];
  constantM: number;
  applyTo: "both" | "primary-only" | "secondary-only";
}

export interface CrossSelectionState {
  selectedEntityIds: string[];          // Canonical node/member/load/support/physical IDs
  hoveredEntityId: string | null;
  resolvedLinkedIds: {
    analyticalMemberIds: string[];
    analyticalNodeIds: string[];
    physicalElementIds: string[];
  };
}

export interface DualViewWorkspaceState {
  layoutMode: DualViewLayoutMode;
  splitRatio: number;                   // Clamped [0.25, 0.75], default 0.5
  cameraSync: CameraSyncMode;
  activePaneId: "primary" | "secondary";
  panes: {
    primary: ViewportPaneConfig;
    secondary: ViewportPaneConfig;
  };
  clipping: ClippingPlaneState;
}
```

---

## 3. Physical–Analytical Discrepancy Inspection Contract

```ts
export type DiscrepancyKind =
  | "physical-without-analytical"
  | "analytical-without-physical"
  | "material-mismatch"                 // Connects directly to FIX-M08
  | "section-missing"
  | "eccentric-offset-blocked"          // Connects directly to V0.3.4 offset diagnostics
  | "geometry-axis-deviation";

export interface ModelDiscrepancyItem {
  id: string;
  kind: DiscrepancyKind;
  severity: "info" | "warning";
  memberId?: string;
  physicalId?: string;
  deltaM?: number;
  messageKey: string;
}
```

---

## 4. Future Extension Slot Contract (Reserved Only)

```ts
export interface ViewportOverlaySlot {
  slotId: "validation" | "results" | "fem-surface" | "mep-coordination";
  layerIndex: 8 | 9 | 10 | 11;
  enabledInPanes: Array<"physical" | "analytical" | "overlay">;
}
```

None of these slots render live analysis or MEP data in V0.3.5; they reserve Three.js layer indices and UI toggle placement cleanly for V0.4.0–V0.7.4.
