# AKS V0.4.0 — Structural Validation Rule Catalog

Total registered modular rules: **49** across 7 categories (`integrity`, `geometry`, `section`, `material`, `boundary`, `loads`, `ifc`).

---

## 1. Referential Integrity (`REF-001` – `REF-008`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `REF-001` | `model`, all entities | `error` | Duplicate IDs within or across entity collections | Exact string equality | Duplicate ID, collection names, count | `none` | `18.6`, `18.7`, `18.8` | Does not silently rename entities |
| `REF-002` | `member` | `error` | `startNodeId` and `endNodeId` resolve to existing nodes | Exact ID match | Missing node ID(s) on member | `none` | `18.1`, `18.8` | Requires user geometry repair |
| `REF-003` | `member` | `error` | `sectionId` and `materialId` (when set) resolve to existing library items | Exact ID match | Broken `sectionId` or `materialId` | `none` | `18.2`, `18.3` | Does not auto-assign fallback properties |
| `REF-004` | `support` | `error` | Support `nodeId` resolves to an existing node | Exact ID match | Orphan `supportId` and missing `nodeId` | `safe-deterministic` (remove orphan support) | `18.4` | Removal requires explicit user approval |
| `REF-005` | `release` | `error` | Release `memberId` resolves to an existing member | Exact ID match | Orphan `releaseId` and missing `memberId` | `safe-deterministic` (remove orphan release) | `18.4` | Removal requires explicit user approval |
| `REF-006` | `load` | `error` | Load `loadCaseId` and target `nodeId`/`memberId` resolve to existing entities | Exact ID match | Missing case ID or target entity ID | `none` | `18.5` | Never silently drops loads |
| `REF-007` | `load-combination` | `error` | Every combination term `loadCaseId` resolves to an existing load case | Exact ID match | Missing `loadCaseId` in combination terms | `none` | `18.5` | Never silently strips terms |
| `REF-008` | `association` | `warning` | Physical–analytical association `analyticalId` and `sourceId` resolve cleanly | Exact ID match | Missing analytical ID or project source ID | `none` | `18.8` | Preserves IFC audit trace |

---

## 2. Geometry Validation (`GEO-001` – `GEO-010`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `GEO-001` | `node` | `error` | Coordinates finite (no `NaN`/`Infinity`), length 3, within `maxCoordinateAbsM` | `1e7 m` | Raw coordinates and invalid axis index | `none` | `18.1` | Does not clamp coordinates |
| `GEO-002` | `node` | `warning` | Distinct nodes within `coincidentNodeAbsM` using 3D spatial hash | `1e-3 m` (1 mm) | Node pair IDs and Euclidean distance (m) | `requires-engineering-decision` | `18.1`, `18.9` | Never auto-merges; deliberate links allowed |
| `GEO-003` | `member` | `error` | `startNodeId === endNodeId` or length `<= zeroLengthMemberM` | `1e-6 m` | Member ID, node IDs, measured length (m) | `none` | `18.1` | Requires user inspection |
| `GEO-004` | `member` | `warning` | Valid finite member shorter than `shortMemberAbsM` (or relative threshold) | `0.05 m` / `1e-4 × bbox` | Length (m) and threshold comparison | `none` | `18.1` | Advisory only; short links can be valid |
| `GEO-005` | `member` | `error` (exact) / `warning` (variant) | Same `(startNode, endNode)` or reversed `(endNode, startNode)`; distinguishes identical vs different properties | Exact topology match | Pair IDs, orientation match (`same`/`reversed`), property parity | `safe-deterministic` (only for identical duplicate) | `18.1`, `18.6`, Browser E2E | Reversed or property-distinct pairs require engineering review |
| `GEO-006` | `member` | `warning` | Broad-phase AABB + collinearity check for partial/full geometric overlap along distinct node pairs | `2e-3 m`, `1e-3 rad` | Member pair IDs, overlap length (m), collinear deviation | `requires-engineering-decision` | `18.1` | Advisory; composite/built-up layouts may overlap intentionally |
| `GEO-007` | `member` | `warning` | Spatial AABB broad-phase + exact 3D segment distance identifying interior crossings without shared node | `2e-3 m` | Member pair IDs, closest distance (m), parametric stations `(s, t)` | `requires-engineering-decision` | `18.1` | Diagnostic only; splitting/connectivity belongs to V0.4.1 |
| `GEO-008` | `member` | `error` | Member local frame orthogonality, unit length, right-handedness (`det = +1`), longitudinal axis alignment, finite rotation | `1e-3 rad`, `1e-12` | Frame basis vectors, determinant, orthogonality error | `none` | `18.1`, `18.9` | Validates declared and derived frames |
| `GEO-009` | `member`, `association` | `warning` / `info` | Compares declared physical–analytical discrepancy/eccentricity against intentional offsets | `0.25 m` | Offset distance (m), association metadata | `none` | `18.8` | Intentional offsets flagged as `info`, not error |
| `GEO-010` | `model` | `warning` | Detects extreme model bounding-box span or mean member length hinting unit-scale mismatch (e.g., mm imported as m) | `1e-2 m .. 1e4 m` | Bounding span (m), average member length (m) | `none` | `18.1` | Heuristic advisory; never auto-scales model |

---

## 3. Section Validation (`SEC-001` – `SEC-006`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `SEC-001` | `member` | `error` (full) / `warning` | Member missing `sectionId` assignment | N/A | Unassigned member ID and role | `none` | `18.2` | Respects formulation requirements |
| `SEC-002` | `section` | `error` | Section area finite and strictly positive (`A > 0`), finite centroid | `numericEpsilon` | Area (`m²`), centroid (`m`) | `none` | `18.2` | Uses canonical `evaluateSection()` |
| `SEC-003` | `section` | `error` | Inertia moments finite/positive (`Iy > 0`, `Iz > 0`) and positive-definite inertia tensor: `Iy * Iz - Iyz² > 0` | `numericEpsilon` | `Iy`, `Iz`, `Iyz`, tensor determinant | `none` | `18.2` | Skips bending/torsion requirement for pure axial truss members when applicable |
| `SEC-004` | `section` | `warning` / `info` | Torsion constant `J` and effective shear areas `Ay`, `Az` availability & positivity when declared | `numericEpsilon` | Declared/calculated `J`, `Ay`, `Az` status | `none` | `18.2` | Does not invalidate pure axial bars for missing `J` |
| `SEC-005` | `section` | `error` | Parametric dimension validity (positive widths/heights/radii, non-overlapping wall thickness) and finite rotation angle | `numericEpsilon` | Offending parameter name and value | `none` | `18.2` | Covers all 13 parametric families |
| `SEC-006` | `section` | `error` | Custom/DXF contour validation: closed outer loops, no self-intersections, voids inside outer boundary, no overlapping voids, winding orientation, positive net area | Section engine tolerances | DXF topology diagnostic codes, contour/void counts, net area | `none` | `18.2` | Preserves all V0.3.2 DXF engine diagnostics |

---

## 4. Material Validation (`MAT-001` – `MAT-006`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `MAT-001` | `member` | `error` / `warning` | Member missing `materialId` assignment | N/A | Unassigned member ID | `none` | `18.3` | Does not assign default material |
| `MAT-002` | `material` | `error` | Elastic modulus `E > 0`, Poisson ratio `-1 < ν < 0.5` (physical range warning for `ν < 0`), shear modulus `G > 0` when provided | `numericEpsilon` | `E (Pa)`, `G (Pa)`, `ν` | `none` | `18.3` | Differentiates invalid vs incomplete properties |
| `MAT-003` | `material` | `error` / `warning` | For `linear-elastic-isotropic` materials only: verifies `G = E / [2(1 + ν)]` within relative tolerance | `2%` (`0.02`) warn / `10%` error | Declared `G`, expected `G`, relative discrepancy | `none` | `18.3` | Skipped (`not-applicable`) for orthotropic/anisotropic models |
| `MAT-004` | `material` | `error` / `warning` | Density `ρ > 0` (required for self-weight), thermal expansion `α` finite (required when thermal loads apply), declared strengths finite & positive | `numericEpsilon` | `ρ (kg/m³)`, `α (1/K)`, strength fields | `none` | `18.3` | Category-aware bounds; does not apply concrete criteria to steel/timber |
| `MAT-005` | `material` | `warning` | Constitutive model compatibility (`linear-elastic-isotropic` supported vs planned orthotropic/nonlinear models) | Enum check | Declared `constitutiveModel` | `none` | `18.3` | Explicitly reports non-isotropic models as not yet solver-supported |
| `MAT-006` | `material` | `info` | Surfaces estimated/inferred provenance or low-confidence material properties | Provenance metadata | `provenance.origin`, `confidence`, property sources | `none` | `18.3` | Non-blocking engineering transparency |

---

## 5. Boundary Conditions Validation (`BND-001` – `BND-006`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `BND-001` | `support` | `error` | Support references an existing node (paired with `REF-004`) | Exact ID match | Support ID, missing node ID | `safe-deterministic` | `18.4` | Requires explicit confirmation |
| `BND-002` | `support` | `error` | All 6 DOFs (`dx, dy, dz, rx, ry, rz`) present with valid types (`fixed`, `free`, `spring`); positive finite spring stiffness `k > 0`; valid local orientation if oriented | `numericEpsilon` | DOF key, type, stiffness value, local basis error | `none` | `18.4` | Does not alter stiffness values |
| `BND-003` | `support` | `error` | Conflicting multiple supports on same node with incompatible DOF constraints | Exact DOF comparison | Node ID, conflicting support IDs, DOF keys | `none` | `18.4` | Requires engineering decision on intended restraint |
| `BND-004` | `support` | `warning` | Redundant identical duplicate supports on same node | Exact DOF parity | Node ID, duplicate support IDs | `safe-deterministic` (remove redundant copy) | `18.4` | Only offered when restraints are 100% identical |
| `BND-005` | `release` | `error` / `warning` | Release references valid member/ends, compatible with member role, flags all-DOF-free or both-ends-unrestrained torsional/axial mechanisms | Exact DOF check | Release ID, member ID, released DOFs | `none` | `18.4` | Does not auto-modify releases |
| `BND-006` | `model` | `warning` / `info` | Preliminary global support count / rigid-body restraint screening (`< 6` restrained DOFs in 3D or 0 supports) | Structural 3D count | Total supports, restrained translational/rotational DOF counts | `none` | `18.4` | Explicitly never declares global mathematical stability (deferred to V0.4.1 & solver) |

---

## 6. Load Validation (`LOD-001` – `LOD-008`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `LOD-001` | `load` | `error` | Finite load magnitudes (`Fx, Fy, Fz, Mx, My, Mz, q, ΔT`), finite direction vector, valid reference frame (`global`/`local`) | `numericEpsilon` | Load ID, offending field/value | `none` | `18.5` | Never silently zeroes invalid magnitudes |
| `LOD-002` | `load` | `error` | Target node/member exists and is compatible with load type (`nodal` on node, `member-*`/`thermal` on member) | Exact ID & kind match | Load ID, load kind, target ID | `none` | `18.5` | Prepared for future `surface`/`region` targets |
| `LOD-003` | `load` | `error` | Parametric interval / position along member within `[0, 1]` (or `[0, L]`) with `start < end` for distributed loads | `numericEpsilon` | Station/interval bounds, member length | `none` | `18.5` | Strict bounds validation |
| `LOD-004` | `load` | `error` | Thermal loads require valid material thermal expansion `α` (and section height `h` for thermal gradient) on target member | `numericEpsilon` | Member ID, missing `α` or section depth | `none` | `18.5` | Checks material & section coupling |
| `LOD-005` | `load-case` | `error` / `info` | Valid case ID, category, finite self-weight vector/factor/gravity, and detection of empty load cases | `numericEpsilon` | Load case ID, category, load count | `none` | `18.5` | Empty load case is `info`, not error |
| `LOD-006` | `load-combination` | `error` / `warning` | Existing referenced cases, finite factors (negative factors explicitly allowed!), duplicate case references within same combination, empty combination | `numericEpsilon` | Combination ID, offending terms | `none` | `18.5` | Does not generate code combinations |
| `LOD-007` | `load` | `info` / `warning` | Flags identical duplicate loads in the same load case on the same target (aware of origin/label) | Exact value + case + target | Duplicate load IDs and load case | `none` | `18.5` | Advisory only; intentional superposed loads allowed |
| `LOD-008` | `load-case`, `load` | `warning` | Potential self-weight double-counting (multiple active self-weight cases in same combination or explicit gravity load alongside self-weight) | Factor & case check | Combination ID, active self-weight case IDs | `requires-engineering-decision` | `18.5` | Never disables self-weight automatically |

---

## 7. IFC Physical–Analytical Consistency (`IFC-001` – `IFC-005`)

| Rule ID | Applicable Entities | Default Severity | Conditions Evaluated | Tolerance | Evidence Produced | Fix Available | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `IFC-001` | `node`, `member`, `support`, `section`, `material` | `warning` | Verifies IFC-originated entities preserve valid `GlobalId` references (manual entities explicitly exempt!) | Non-empty GlobalId | Entity ID, provenance origin | `none` | `18.8` | Manual analytical entities never penalized |
| `IFC-002` | `model`, `association` | `warning` | Detects unintentional duplicate IFC entities mapping to identical `(sourceId, expressId)` without many-to-many justification | Exact source ref | Source ID, expressId, entity IDs | `none` | `18.8` | Preserves legitimate 1:N physical-to-analytical links |
| `IFC-003` | `model` | `warning` / `info` | Checks IFC import diagnostics, declared SI/Z-up conversion consistency, and unmapped physical/retained items | Import metadata | Diagnostic codes, retained entity count | `none` | `18.8` | Non-destructive transparency |
| `IFC-004` | `section`, `material` | `info` | Flags inferred or incomplete IFC sections and materials requiring engineering confirmation | Provenance confidence | Entity ID, missing/inferred properties | `none` | `18.8` | Non-blocking advisory |
| `IFC-005` | `member`, `association` | `info` | Reports physical-only or unlinked analytical elements when an IFC physical source is loaded | Association map | Unlinked counts and sample IDs | `none` | `18.8` | Manual additions remain valid |
