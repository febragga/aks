# AKS V0.4.0 — Validation Data Contract Draft

Pure TypeScript read-only contract draft (`aks/src/lib/aks/structural/validation/types.ts`). Zero fields persist into `StructuralProject` (`schemaVersion: 1` remains untouched); validation reports are derived on demand and cached by `(model, toleranceM, targetAnalysisProfile)`.

---

## 1. Severity, Domain & Actionability Taxonomy

```ts
export type ValidationDomain =
  | "integrity"       // Orphan refs, NaN/Inf, invalid enums
  | "topology"        // Coincident nodes, duplicates, crossings, isolated components
  | "properties"      // Missing/invalid section, material, constitutive model, J/G/alpha/rho
  | "boundary"        // Supports, springs, releases, unknown IFC DOFs
  | "loads"           // Blocked loads, missing units, eccentric spans, invalid factors
  | "kinematics"      // Rigid-body modes, local/global mechanisms, inactive DOFs
  | "interoperability"; // Partially interpreted IFC / unresolved connections

export type ValidationSeverity =
  | "blocker"         // Prevents target solver execution (must be resolved)
  | "warning"         // Potential modeling flaw or degraded accuracy; user review required
  | "info";           // Informational observation (e.g. inactive DOF, collinear offset)

export type AnalysisProfileId =
  | "frame-3d-linear-isotropic"
  | "truss-3d-linear-isotropic"
  | "frame-2d-xz-linear-isotropic";
```

---

## 2. Diagnostic Record & Mechanism Witness Contract

```ts
export interface KinematicModeWitness {
  readonly modeIndex: number;
  readonly singularValue: number;            // Dimensionless scaled σ_i
  readonly threshold: number;                // Explicit numerical rank cutoff
  readonly scope: "global-rigid-body" | "component-rigid-body" | "local-mechanism" | "inactive-dof";
  readonly affectedNodeIds: readonly string[];
  readonly affectedMemberIds: readonly string[];
  /** Unit-normalized modal DOF amplitudes [ux, uy, uz, Lc*rx, Lc*ry, Lc*rz] per affected node */
  readonly nodeVectors: Readonly<Record<string, readonly [number, number, number, number, number, number]>>;
}

export interface ValidationFinding {
  readonly id: string;                       // Deterministic hash (code + entityIds)
  readonly code: string;                     // Stable machine code (e.g. "val.kin.rigid-body-mode")
  readonly domain: ValidationDomain;
  readonly severity: ValidationSeverity;
  readonly entityIds: readonly string[];     // Canonical node/member/load/support/section/material IDs
  readonly componentIndex?: number;          // Connected component ID if applicable
  readonly provenance?: readonly import("../model").SourceReference[];
  readonly metrics?: Readonly<Record<string, number | string>>;
  readonly witness?: KinematicModeWitness;
  readonly explanationKey: string;           // Localized explanation (PT-BR / EN / FR)
  readonly suggestedActionKeys: readonly string[]; // Non-destructive guidance keys
}
```

---

## 3. Aggregate Report & Readiness Summary

```ts
export type ReadinessGateState = "ready-for-solver-handoff" | "blocked" | "not-evaluated";

export interface ValidationGateResult {
  readonly gate: "data-integrity" | "element-compatibility" | "property-completeness" | "topology" | "kinematics" | "solver-support";
  readonly state: "pass" | "fail" | "not-evaluated";
  readonly blockerCount: number;
  readonly warningCount: number;
}

export interface ValidationReport {
  readonly modelId: string;
  readonly profile: AnalysisProfileId;
  readonly toleranceM: number;
  readonly evaluatedAtRevision: string;
  readonly findings: readonly ValidationFinding[];
  readonly gates: readonly ValidationGateResult[];
  readonly overallReadiness: ReadinessGateState;
  /** Explicitly false until V0.5.0 solver integration exists and validates input */
  readonly solverAvailable: false;
}
```
