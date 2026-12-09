# AKS V0.3.4 — Independent IFC Review (Loads & Supports)

- **Audited modules:** `aks/src/lib/aks/structural/ifc-adapter.ts`, `aks/src/lib/aks/structural/loads/ifc-load.ts`, `aks/src/lib/aks/structural/supports/conditions.ts`, `aks/tests/loads-ifc.test.mjs`, `aks/scripts/verify-ifc-reference.mjs`
- **Schemas evaluated:** `IFC2X3`, `IFC4`, `IFC4X3_ADD2` (experimental)
- **Interoperability disclaimer:** Commercial BIM interoperability (Revit, Robot, RFEM, Tekla, Archicad) is **NOT** declared homologated; load/support verification relies on synthetic STEP fixtures plus the 5-file buildingSMART geometry/inventory corpus verified against IfcOpenShell `0.8.5`.

---

## 1. Existing Corpus & Reference Verification

| Suite | Scope | Origin | Result |
|---|---|---|---|
| `npm run test:ifc-reference` | 5 real buildingSMART reference samples vs IfcOpenShell `0.8.5` oracles | External open buildingSMART corpus (recovered locally) | **PASS (5/5)** |
| `npm run test:loads-ifc-reference` | 5 Codex synthetic STEP cases covering IFC2x3/IFC4/IFC4.3 actions, boundary conditions, combinations | Synthetic STEP fixtures | **PASS (5/5)** |
| Phase C Independent Corpus (`IFC-L01`..`IFC-L06`) | 6 targeted adversarial STEP cases created independently in Phase C | Independent synthetic STEP fixtures | **Audited (6/6)** |

---

## 2. Independent 6-Case IFC Audit Matrix

| Case ID | Schema | Scenario Tested | Observed AKS Behavior | Assessment |
|---|---|---|---|---|
| `IFC-L01` | `IFC4` | `IfcStructuralLoadSingleForce` with `ForceX=$, ForceY=$, ForceZ=-10000` (omitted optional `$` components) | Emits `warning:partial-conditions`; does **not** fabricate `0` for omitted components. | **Intentional strictness (`REV-L05`)** — safe against silent assumptions, but commercial BIM exporters frequently omit optional `$` components. |
| `IFC-L02` | `IFC4` | `IfcStructuralLoadSingleForce` with explicit `(0, 0, -10000)` | Imports `point` force `[0, 0, -10000]` in `global` frame; `0` diagnostics. | **PASS** |
| `IFC-L03` | `IFC4` | `IfcStructuralLoadTemperature` with `DEGREE_CELSIUS` unit (`DeltaT = 25°C`, `DeltaZ = 10°C`) | Converts **interval** correctly to `changeK: 25`, `deltaZ: 10` (does **not** add `273.15` absolute offset!); `0` diagnostics. | **PASS (Critical temperature-interval check verified)** |
| `IFC-L04` | `IFC4X3_ADD2` | `IfcStructuralCurveAction` with `PROJECTED_LENGTH`: unidirectional vertical vs ambiguous oblique vector | Unidirectional imports cleanly with `projectionAxis: "global-z"`; ambiguous oblique vector emits `warning:ambiguous-projected-load` and refuses silent guess. | **PASS** |
| `IFC-L05` | `IFC2X3` | `IfcBoundaryNodeCondition` (`-1` fixed, `0` free, `$` unknown) + `IfcStructuralLoadGroup` (`LOAD_CASE`) | Maps `tx/ty: fixed`, `tz/ry/rz: free`, `rx: unknown` (`warning:partial-conditions`); imports `Dead2x3` (`PERMANENT_G`) and `PA1` `[0,0,-5000]`. | **PASS** |
| `IFC-L06` | `IFC4` | `IfcStructuralLoadCase` with `SelfWeightCoefficients = (0,0,-1)` and omitted `Coefficient = $` + `IfcRelAssignsToGroupByFactor` (`1.4`) | Imports declarative `self-weight` `[0, 0, -9.80665]` and combination `ULS (1.4 × G)`, while marking load case `unavailable: 1` with `warning:ambiguous-assignment` due to omitted `Coefficient = $`. | **Intentional strictness (`REV-L05`)** — explicitly unit-tested by Codex (`loads-ifc.test.mjs:143-149`); document for V0.8.0 real-exporter alignment. |

---

## 3. Provenance & Safety Audit

- **Preservation of IFC provenance:** Every imported support, load case, load action, and combination factor preserves `sourceId`, `className`, `expressId`, and `globalId`.
- **No silent fabrication:** Missing boundary DOFs become `unknown` rather than `free` or `fixed`; ambiguous projected loads and eccentric IFC end offsets emit structured diagnostics rather than guessed numbers.
- **Limitation (`REV-L05`):** Before claiming broad IFC4 analytical import from commercial tools in **V0.8.0**, add an explicit, standards-cited policy (or opt-in user confirmation dialog) for omitted optional `$` load components and `IfcStructuralLoadCase.Coefficient = $`, validated against real exports from Revit, Robot, and RFEM.
