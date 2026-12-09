# AKS V0.3.3 — Material Data Contract

- **Schema Version:** `schemaVersion: 1` (strictly backward-compatible with V0.2.0–V0.3.2 `*.aks.json` files)
- **Internal Units:** Strictly **SI** (`Pa` for moduli & strengths, `1` for Poisson's ratio, `kg/m³` for mass density, `N/m³` for derived unit weight, `1/K` for linear thermal expansion)
- **Primary File:** `aks/src/lib/aks/structural/model.ts` & `aks/src/lib/aks/structural/materials/types.ts`

---

## 1. Categories & Constitutive Models

```ts
export type MaterialCategory =
  | "concrete"
  | "structural-steel"
  | "rebar"
  | "timber"
  | "aluminum"
  | "masonry"
  | "generic"
  | "custom";

export type ConstitutiveModel =
  | "linear-isotropic"
  // Reserved for future releases (explicitly solverSupported: false in V0.3.3):
  | "linear-orthotropic"
  | "linear-anisotropic"
  | "nonlinear"
  | "composite"
  | "time-dependent";
```

- **Backward compatibility:** Older JSON files may contain arbitrary `category?: string` or `constitutiveModel?: string` from IFC (`IfcMaterial.Category`). `serialization.ts` must continue accepting legacy free-text IFC strings OR map unrecognized strings cleanly while preserving the raw IFC category in `ifcCategory` / `declared`! Specifically:
  - Keep `category?: MaterialCategory | string` or add `kind?: MaterialCategory` + preserve raw `ifcCategory?: string` — **recommended:** keep `category?: MaterialCategory` for canonical AKS categories and `ifcCategory?: string` for raw IFC `IfcMaterial.Category` strings (with `serialization.ts` accepting legacy `category: string` and normalizing in `evaluateMaterial` without breaking deserialization of V0.2–V0.3.2 files!).

---

## 2. Per-Property Provenance & Availability

Every evaluated material property carries individual method/provenance metadata (mirroring `sections/engine.ts` `PropertyValue`):

```ts
export type MaterialPropertyMethod =
  | "user-declared"
  | "catalog-reference"
  | "ifc-declared"
  | "derived-isotropic"
  | "derived-weight"
  | "experimental"
  | "unavailable";

export type MaterialPropertyKey =
  | "e"                 // Longitudinal elastic modulus E [Pa]
  | "g"                 // Shear modulus G [Pa]
  | "poisson"           // Poisson's ratio ν [1]
  | "bulk"              // Bulk modulus K [Pa]
  | "density"           // Mass density ρ [kg/m³]
  | "unitWeight"        // Specific weight γ = ρ·g [N/m³]
  | "thermalExpansion"  // Linear thermal expansion α_T [1/K]
  | "compression"       // Compressive strength fc / fck [Pa]
  | "tension"           // Tensile strength ft [Pa]
  | "yield"             // Yield strength fy / fyk [Pa]
  | "ultimate";         // Ultimate tensile strength fu [Pa]

export interface MaterialPropertyValue {
  readonly value: number | null;
  readonly unit: "Pa" | "1" | "kg/m^3" | "N/m^3" | "1/K";
  readonly method: MaterialPropertyMethod;
  readonly note?: string;
}
```

### Property Requirement Classification by Future Analysis Type

| Property | Axial/Bending Linear 3D | Torsion (3D Frame) | Self-Weight | Thermal Analysis | Strength / Code Check (Future) |
|---|---|---|---|---|---|
| $E$ | **Mandatory** | **Mandatory** | Optional | **Mandatory** | **Mandatory** |
| $\nu$ or $G$ | Optional (2D) / **Mandatory** (3D) | **Mandatory** | Optional | Optional | Optional |
| $K$ | Derived / Optional | Derived / Optional | Optional | Optional | Optional |
| $\rho$ / $\gamma$ | Optional | Optional | **Mandatory** | Optional | Optional |
| $\alpha_T$ | Optional | Optional | Optional | **Mandatory** | Optional |
| $f_c, f_t, f_y, f_u$ | Optional | Optional | Optional | Optional | **Mandatory** |

---

## 3. Extended `StructuralMaterial` Contract

```ts
export interface MaterialCatalogReference {
  readonly id: string;
  readonly standard: string;      // e.g. "ABNT NBR 6118:2023 (reference)"
  readonly edition: string;       // e.g. "2023"
  readonly region: string;        // e.g. "BR", "EU", "US", "INTL"
  readonly source: string;        // e.g. "AKS Engineering Reference"
  readonly modulusBasis?: string; // e.g. "Ecs (granite alpha_E=1.0)"
  readonly license: string;
  readonly notes?: string;
}

export interface StructuralMaterial extends Entity {
  readonly category?: MaterialCategory | string;
  readonly ifcCategory?: string;
  readonly structuralClass?: string; // e.g. "C30", "ASTM A572 Gr.50", "CA-50"
  readonly constitutiveModel?: ConstitutiveModel | string;
  readonly elastic?: Readonly<{
    ePa?: number;
    gPa?: number;
    poisson?: number;
    bulkPa?: number;
  }>;
  readonly strength?: Readonly<{
    compressionPa?: number;
    tensionPa?: number;
    yieldPa?: number;
    ultimatePa?: number;
  }>;
  readonly densityKgM3?: number;
  readonly unitWeightNPerM3?: number; // Optional explicit declaration; otherwise derived from densityKgM3
  readonly thermalExpansionPerK?: number;
  readonly propertyOrigin?: Readonly<Partial<Record<MaterialPropertyKey, MaterialPropertyMethod>>>;
  readonly declared?: Readonly<Record<string, DeclaredValue>>;
  readonly catalog?: MaterialCatalogReference;
  readonly colorHex?: string;         // Optional display tint (distinct from semantic status colors)
  readonly revision?: number;
  readonly notes?: string;
  /** Reserved for future non-isotropic / nonlinear parameters; never consumed by linear-isotropic engine. */
  readonly extendedParameters?: Readonly<Record<string, number | string | boolean>>;
}
```

### Related Entity Extensions
- `StructuralSurface`: add optional `readonly materialId?: string;` (future `V0.7.0` readiness).
- `EntitySnapshot` (`model.ts:279-288`): add optional `readonly materialAssignment?: Readonly<{ materialId?: string }>;` so editing an IFC member's material can be restored cleanly by `restore-ifc-entity`.
- `StructuralChangeSet` (`transactions.ts`):
  ```ts
  readonly materialsAdded?: readonly StructuralMaterial[];
  readonly materialsRemoved?: readonly StructuralMaterial[];
  readonly materialsUpdated?: readonly EntityUpdate<StructuralMaterial>[];
  ```

---

## 4. Transactional Commands (`commands.ts`)

| Command | Parameters | Validation & Policies |
|---|---|---|
| `create-material` | `{ type: "create-material"; material: StructuralMaterial }` | Unique non-empty `id` & `label`; `evaluateMaterial(material).status !== "invalid"`; initializes `revision: 1`. |
| `update-material` | `{ type: "update-material"; id: string; expectedRevision: number; label: string; patch?: ... }` | Optimistic concurrency (`expectedRevision === existing.revision`, else `stale-material`); increments `revision`; blocks destructive edit of read-only IFC material properties (must duplicate to customize, OR allow label-only rename while preserving `declared` IFC values). |
| `duplicate-material` | `{ type: "duplicate-material"; id: string; newId: string; label: string }` | Copies values to new `id`, `revision: 1`; strips IFC `GlobalId` references and records `provenance.method = "copy-from-ifc-material"` when duplicating an IFC material. |
| `delete-material` | `{ type: "delete-material"; id: string; replacementId?: string }` | Blocks (`has-dependencies`) if assigned to members without `replacementId`, or if referenced by `modifications[].original.materialAssignment`, or if replacing an IFC member's material silently violates policy (mirrors `delete-section`). |
| `assign-material` | `{ type: "assign-material"; memberIds: readonly string[]; materialId?: string }` | Assigns (or unassigns when `materialId === undefined`) to 1..N members in one atomic transaction; records `materialAssignment` snapshot for IFC members. |

---

## 5. Personal Library Persistence (`localStorage`)

- Storage key: `aks-personal-materials-v1`.
- Bounds: maximum `100` entries and `1 MiB` serialized UTF-8 payload.
- Validated on read and write via `isMaterialDocument(value)` in `serialization.ts`.
- Incorporating a personal or standard-catalog material into a project always mints a **new project-scoped `id`** and keeps the definition embedded in `*.aks.json` so projects open identically on any machine without external catalog dependencies.
