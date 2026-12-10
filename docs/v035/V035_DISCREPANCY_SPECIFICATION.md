# AKS V0.3.5 — Physical–Analytical Discrepancy Inspector Specification

Defines a pure, read-only inspection engine (`aks/src/lib/aks/structural/discrepancies.ts`) that surfaces proven divergences, missing links, and unverified relationships between the Physical and Analytical models — strictly separated from V0.4.0 structural validation (stability, mechanisms, solver readiness).

---

## 1. Three-Tier Epistemic Classification

Every discrepancy item MUST carry an explicit `epistemicStatus` so users never confuse missing information with a modeling error:

| Epistemic Status | Meaning | Badge / Tone | Example |
|---|---|---|---|
| **`proven-divergence`** | Both representations provide explicit data that objectively disagree. | Warning (`#9c5611` / `#f2b46d`) | Physical IFC element has material `C30`, analytical member has `A572` or no material (`FIX-M08`); eccentric non-collinear `endOffsetsM` blocked; section orientation mismatch. |
| **`absence`** | One representation lacks an explicit counterpart or assignment. **Not automatically a structural error.** | Info (`#1e5c8a` / `#8ac5ee`) | Architectural IFC element (`IfcWall`/`IfcBeam`) with no explicit analytical link; manual analytical member with no external IFC source; member with unassigned section. |
| **`not-evaluated`** | Source geometry/reference is missing or unsupported, so equivalence cannot be checked. | Neutral (`muted`) | Reopened `*.aks.json` whose external `.ifc` file is not loaded; IFC element with unsupported profile or incomplete `SourceReference`. |

---

## 2. Canonical Discrepancy Taxonomy (`9` Categories)

```ts
export type DiscrepancyCategory =
  | "physical-without-analytical"      // Absence (info): IFC physical element has 0 explicit analytical associations
  | "analytical-without-physical"      // Absence (info): analytical member/node has 0 IFC physical associations
  | "material-divergence"              // Proven-divergence (warning): physical IFC material differs from or is missing on linked analytical member (FIX-M08)
  | "section-missing-or-divergent"     // Absence or Proven-divergence: missing section or IFC profile differs from analytical section
  | "orientation-mismatch"             // Proven-divergence (warning): incompatible local frame / section rotation vs physical extrusion axis
  | "end-offset-present"               // Info: collinear rigid endOffsetsM active (centerline ≠ clear span)
  | "eccentricity-blocked"             // Proven-divergence (warning): non-collinear/eccentric or overlapping endOffsetsM blocking derived span
  | "geometric-axis-deviation"         // Proven-divergence (warning): measurable centroid/axis distance > toleranceM between linked physical mesh bounds & analytical centerline
  | "incomplete-ifc-reference";        // Not-evaluated (info): SourceReference points to unloaded/missing IFC entity

export interface ModelDiscrepancyItem {
  readonly id: string;                 // Deterministic hash of (category, analyticalId, physicalExpressId)
  readonly category: DiscrepancyCategory;
  readonly epistemicStatus: "proven-divergence" | "absence" | "not-evaluated";
  readonly analyticalId?: string;
  readonly physicalComponentId?: string;
  readonly physicalExpressId?: number;
  readonly metricM?: number;           // Optional measured offset/eccentricity/deviation in SI meters
  readonly evidence: readonly (string | number)[];
  readonly summaryKey: string;         // i18n key (PT-BR / EN / FR)
}
```

---

## 3. Scope Guardrails (What V0.3.5 Discrepancy Inspector Must NOT Do)

1. **No V0.4.0 stability/solver claims:** Do **not** diagnose kinematic mechanisms, insufficient supports, global instability, disconnected solver components, or `solverReady` gates here.
2. **No auto-fixing / silent mutation:** The Discrepancy Inspector is strictly read-only. Clicking an item highlights both representations via the Selection Bridge and (when `autoFrameOnDiscrepancyClick` is enabled) frames the linked entities in both panes; it never silently creates associations or mutates materials/offsets.
3. **Honest metric computation:** `geometric-axis-deviation` is emitted **only** when the external IFC physical mesh is loaded and explicitly associated (`ifc-explicit`) AND its bounding centerline deviates from the analytical axis beyond `Math.max(toleranceM, 0.01 m)`. When the IFC file is absent, emit `incomplete-ifc-reference` (`not-evaluated`) instead.
