# AKS V0.3.5 — Physical–Analytical Selection Bridge Specification

Defines deterministic, provenance-backed bidirectional selection and hover mapping across the 3D viewport(s), Project Explorer, Inspector, and Discrepancy Inspector.

---

## 1. Non-Negotiable Epistemic Rules

1. **Explicit identity only:** Associations are resolved **exclusively** from:
   - `StructuralModel.physicalAssociations` (`PhysicalAssociation`: `analyticalId`, `physical: SourceReference`, `relation: SourceReference`, `method: "ifc-explicit"`),
   - `Entity.provenance.references` (`SourceReference`: `sourceId`, `expressId`, `globalId`),
   - `IfcSceneInfo.expressToComponent` (`Map<number, string>`),
   - Derived prism identity (a derived `InstancedMesh` prism instance directly carries `member.id`, so its identity IS the canonical analytical `memberId`!).
2. **No silent guessing:** The bridge must **never** match physical IFC elements to analytical members by string label similarity, proximity, or bounding-box overlap.
3. **Explicit distinction:** Every resolved link carries `associationKind: "direct-same-entity" | "ifc-explicit" | "derived-prism" | "unassociated"`.

---

## 2. TypeScript Contract (`aks/src/lib/aks/structural/selection-bridge.ts`)

```ts
export type SelectionDomain =
  | "analytical-node"
  | "analytical-member"
  | "analytical-load"
  | "analytical-support"
  | "analytical-release"
  | "derived-prism"
  | "ifc-physical";

export type BridgeCardinality = "1:1" | "1:N" | "N:1" | "M:N" | "unassociated";

export interface SelectionRef {
  readonly domain: SelectionDomain;
  readonly id: string;                 // Canonical structural entity ID or IFC component ID
  readonly expressId?: number;
}

export interface BridgedSelectionResult {
  readonly primary: readonly SelectionRef[];
  readonly analyticalIds: readonly string[];     // Highlighted in Analytical & Overlay
  readonly derivedPrismMemberIds: readonly string[]; // Highlighted in Physical Prisms
  readonly ifcComponentIds: readonly string[];   // Highlighted in IFC Physical Scene
  readonly cardinality: BridgeCardinality;
  readonly unassociatedIds: readonly string[];   // Selected items with no counterpart
  readonly incompleteLinks: readonly {
    readonly analyticalId: string;
    readonly missingExpressId: number;
    readonly reason: "source-unavailable" | "no-geometry-component";
  }[];
}
```

---

## 3. Resolution Matrix Across All Cardinalities & Entity Types

| User Selects | Primary Target | Analytical Highlight | Derived Prism Highlight | IFC Physical Highlight | Notes |
|---|---|---|---|---|---|
| **Analytical Member (`1:1` IFC)** | `memberId` | `memberId` | `memberId` (if section valid) | `componentId` via `getPhysicalAssociations(memberId)` | `cardinality: "1:1"` |
| **Analytical Member (`1:N` IFC)** | `memberId` | `memberId` | `memberId` | All `N` linked `componentId`s | e.g., segmented physical wall/beam associated with 1 analytical member (`1:N`) |
| **IFC Physical Element (`N:1` Analytical)** | `componentId` | All `N` linked `analyticalId`s via `getAnalyticalAssociations(sourceId, expressId)` | All `N` linked `memberId`s | `componentId` | e.g., continuous physical column split into `N` storey analytical members (`N:1`) |
| **Derived Physical Prism** | `memberId` (`derived-prism`) | `memberId` | `memberId` | Any `ifc-explicit` linked `componentId`s | Same canonical `memberId` (`associationKind: "derived-prism"`) |
| **Analytical Node / Support / Load / Release** | `entityId` | `entityId` (+ subtle host `memberId`/`nodeId` context cue) | Host `memberId` (if load/release targets member) | Host physical counterparts if explicitly linked | Clicking a load/support never clears member context unexpectedly; Inspector focuses the clicked load/support. |
| **Unassociated IFC Element** | `componentId` | None (empty) | None | `componentId` | `cardinality: "unassociated"`; Inspector shows *"Sem associação analítica explícita"* without fabricating links. |
| **Unassociated Analytical Member** | `memberId` | `memberId` | `memberId` (if section valid) | None | Manual/parametric member; `cardinality: "unassociated"` for IFC. |
| **Incomplete IFC Reference** | `memberId` | `memberId` | `memberId` | None (`incompleteLinks` recorded) | Happens when `*.aks.json` is reopened without its external `.ifc` file or when IFC element has no mesh component. |

---

## 4. Hover, Explorer, Inspector & Multi-Selection Behavior

- **Hover bridging:** When `inspection.highlightLinkedOnHover === true`, hovering a member in Pane 1 (Analytical) highlights its derived prism and linked IFC physical mesh in Pane 0 (Physical) in real time via imperative hover highlight layer (zero React tree churn for the whole app).
- **Multi-select (`Shift`/`Ctrl`/Box):** Union of bridged sets across all `primary` selections; `toggle` removes/adds cleanly by canonical ref.
- **Explorer & Inspector sync:** Selecting from `ProjectExplorer`, `IfcExplorer`, `ProjectInspector`, or `DiscrepancyInspector` routes through the exact same `resolveSelectionBridge()` function so all panes stay 100% consistent.
