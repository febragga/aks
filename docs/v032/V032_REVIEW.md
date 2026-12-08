# AKS V0.3.2 — Independent Technical Review (Phase C)

- **Product:** AKS — Architecture, Knowledge & Structures (`aks@0.3.2`)
- **Branch / Base:** `feat/custom-sections` (uncommitted working tree containing V0.3.1 + V0.3.2 over `534a319`)
- **Review Role:** Independent Software, Computational Geometry, CAD & Mechanics Auditor
- **Scope:** Full 30-point technical, mathematical, security, UI/UX, accessibility, regression, and acceptance-criteria audit of Codex's V0.3.2 Custom Sections (DXF) implementation
- **Initial Phase C Verdict:** `Requires corrections` (2 Critical, 2 High, 2 Medium, 2 Low, 1 Info)
- **Post-Fix Re-Verification Verdict:** **`Approved with limitations`** (`REV-01` through `REV-07` resolved and verified; `REV-08` UX polish and `REV-09` external Rhino/AutoCAD fixtures remain documented limitations)

> [!CAUTION]
> **Engineering Disclaimer:** AKS V0.3.2 is an experimental geometric/structural modeling environment. It is **NOT** validated or certified for professional structural engineering design, code checking, or structural analysis. All section properties are purely geometric approximations/integrations and omit Saint-Venant torsion ($J$), warping ($C_w$), shear areas ($A_y, A_z$), shear center ($y_s, z_s$), plastic moduli ($Z_y, Z_z$), and material stiffness for DXF custom sections.

---

## 1. Executive Summary

Codex's V0.3.2 implementation establishes a clean, modular, zero-dependency ASCII DXF pipeline (`dxf-parser.ts`, `dxf-geometry.ts`, `dxf-topology.ts`, `dxf-import.ts`, `dxf-worker.ts`) integrated into `StructuralProject`, `SectionLibrary`, `SectionDxfImport`, and `sectionPrism`, with strong engineering discipline in core areas:
- All existing automated checks pass (`eslint`, `tsc --noEmit`, `126/126` unit tests, `5/5` IFC reference corpus models with `0` mismatches, Next.js production build, `test:custom-sections:browser` with `0` console errors and `0` Axe WCAG 2.2 AA violations, and `test:sections:browser` V0.3.1 regression suite).
- Core Green's theorem polygonal integration (with Kahan compensated summation), principal-axis diagonalization, reflex/signed bulge mathematics, depth-3 nested loop classification, 3D prism mesh volume & `useCadOrigin` extrusion placement, serialization round-trip, Undo/Redo atomicity, and parser security bounds are solid.

However, **independent adversarial testing beyond Codex's test suite uncovered 2 Critical and 2 High silent geometric/mathematical defects** (plus 2 Medium, 2 Low, and 1 Informational finding) that invalidate silent-error guarantees and acceptance criteria:

| Severity | Count | Summary |
|---|---:|---|
| **Critical** | 2 | **`REV-01`:** Shallow bulge / large-radius arc inflates `sizeM`, `coincidenceToleranceM`, and `planarityToleranceM` via off-contour `centerM`/`radiusM`, allowing a **400 mm out-of-plane 3D hole** to pass planarity and a **4 mm open gap** to snap closed silently without repair confirmation.<br>**`REV-02`:** `canonicalNormal` flips the XZ / Front-elevation normal `(0,-1,0)` to `(0,+1,0)`, **silently mirroring asymmetric profiles**, inverting the sign of $I_{yz}$ and $\theta$ and swapping $W_z^+$ with $W_z^-$ (`3.21×` error on an L-section). |
| **High** | 2 | **`REV-03`:** `yc`, `zc`, `iyOrigin`, `izOrigin`, and `iyzOrigin` (plus `SectionPreview` origin marker) are computed about the arbitrary internal shift `originWcsM` rather than the CAD origin — producing `2.90×` wrong $I_{y,O}$, `2.41×` wrong $I_{z,O}$, and a spurious non-zero $I_{yz,O}$ on Codex's own centered `hollow-section.dxf`.<br>**`REV-04`:** R12 2D `POLYLINE` discards `VERTEX` group `30` (Z), **silently flattening** a 50 mm non-coplanar polygon and falsely rejecting valid R12 elevated polylines. |
| **Medium** | 2 | **`REV-05`:** Fixed minimum `224` segments per `CIRCLE` (`target <= radiusM * 1e-4`) causes realistic multi-hole plates (e.g., 37 bolt holes of `R = 5 mm`) to fail with `vertex-limit-exceeded`.<br>**`REV-06`:** Real-world DXF parser rejections on lowercase `$DWGCODEPAGE = ansi_1252`, valid negative group codes (`-3` XDATA), `LWPOLYLINE` omitting code `90`, and duplicate closing vertex carrying trailing bulge. |
| **Low** | 2 | **`REV-07`:** `ARC` with `0° → 360°` rejected as `invalid`.<br>**`REV-08`:** Collapsed `Entities` `<details>` UX friction on mixed layer `"0"`, and missing `estimatedAreaDeltaM2` in `DxfRepair`. |
| **Information** | 1 | **`REV-09`:** Intentional scope delta on 3D linear `POLYLINE`, absence of real Rhino/AutoCAD exported `.dxf` fixtures, and uncommitted working-tree state combining V0.3.1 + V0.3.2. |

Because `REV-01` through `REV-04` caused **silent numerical corruption or silent violation of planarity/repair invariants**, the initial Phase C audit returned **`Requires corrections`**.

> [!NOTE]
> **Post-Fix Re-Verification Update:** Following explicit user authorization, **`REV-01`, `REV-02`, `REV-03`, `REV-04`, `REV-05`, `REV-06`, and `REV-07`** were fixed directly in production code with regression tests added to [dxf-sections.test.mjs](file:///C:/Site-AKS/aks/tests/dxf-sections.test.mjs), and every verification suite (adversarial mathematical probes `M1`–`M10`, `lint`, `typecheck`, `130/130` unit tests, `5/5` IFC corpus, normal & static `next build`, and Next.js + static Playwright/Axe browser suites) was re-executed and passed cleanly. The updated verdict is **`Approved with limitations`** (limited to `REV-08` minor UX polish, `REV-09` addition of external Rhino/AutoCAD `.dxf` files and commit hygiene, and the standard non-certification disclaimer above).

---

## 2. Independent Verification Suites Executed

Every command below was executed directly during this review on `C:\Site-AKS\aks` (Windows, Node.js `v22.14.0`):

| Check | Command | Result | Notes |
|---|---|---|---|
| ESLint | `npm run lint` | **PASS** (0 errors) | Clean |
| TypeScript | `npm run typecheck` | **PASS** (0 errors) | Strict mode |
| Unit & Integration Suite | `npm test` | **PASS** (`130/130`, 5.22 s — post-fix; `126/126` pre-fix) | Includes 31 V0.3.2 tests (27 original + 4 `REV-01..REV-07` regression suites) |
| Independent IFC Corpus | `npm run test:ifc-reference` | **PASS** (`5/5` models, `0` mismatches) | `2x3-architecture`, `4-opening` (`vol 1.500000 m³`), `4-structural`, `4-hvac`, `43-bridge` |
| Production & Static Export Builds | `npm run build` & `GEOGEN_STATIC_EXPORT=1 npm run build` | **PASS** (both normal and static export, `worker.js` rebuilt) | Clean |
| V0.3.2 Browser + Axe Suite (Next.js & Static) | `npm run test:custom-sections:browser` (normal + `AKS_TEST_STATIC=1`) | **PASS** (`0` console/page/HTTP errors, `0` Axe WCAG 2.2 AA violations across PT-BR light, FR dark tablet, EN dark phone) | Evidence isolated; original `docs/v032/evidence/` untouched |
| V0.3.1 Browser Regression | `npm run test:sections:browser` | **PASS** | Zero regression on parametric/catalog/IFC sections |
| Adversarial Math & Fuzz Audit | `node --experimental-strip-types v032-adversarial-audit.mjs` & `v032-adversarial-audit-2.mjs` | **PASS POST-FIX** (all `REV-01..REV-07` probes resolved) | Before/after numerical evidence in `V032_MATHEMATICAL_VERIFICATION.md` |

---

## 3. 30-Point Technical Review Matrix

| # | Review Area | Status | Key Observation & Defect Reference |
|---:|---|---|---|
| 1 | Parsing DXF | **Needs fixes** | Zero-dep streaming ASCII parser is clean and safe, but rejects lowercase `$DWGCODEPAGE = ansi_1252`, negative group codes (`-1..-5`), `LWPOLYLINE` without `90`, and discards R12 `POLYLINE` `VERTEX` Z (`REV-04`, `REV-06`, `REV-07`). |
| 2 | Unidades e conversões dimensionais | **Pass** | `$INSUNITS` parsed explicitly, never guessed when absent/0; exact `dxfMetersPerUnit` (`in=0.0254`, `ft=0.3048`, `mm=1e-3`, `cm=1e-2`, `m=1`); explicit confirmation required in UI and API (`missing-units`). |
| 3 | OCS e WCS | **Critical defect** | `arbitraryAxes` matches Autodesk AAA spec, and opposite-normal coplanar entities transform to WCS cleanly; however `canonicalNormal` flips XZ normal `(0,-1,0)` to `(0,+1,0)`, silently mirroring XZ profiles (`REV-02`). |
| 4 | Transformações | **High defect** | Rigid 3D rotation/translation preserves centroidal invariants ($A, I_{\max}, I_{\min}, I_p$) to $10^{-16}$, but shifting coordinates by arbitrary `originWcsM` breaks CAD-origin-referenced properties (`REV-03`). |
| 5 | Planaridade | **Critical defect** | Analytic tilt bound `radiusM * |arc.normal × normal|` is clever, **but** `planarityToleranceM` scales with `sizeM` which includes faraway `centerM` & `radiusM`, letting a 400 mm 3D offset silently pass when `bulge = 1e-9` (`REV-01`); also R12 `POLYLINE` discards `VERTEX` Z (`REV-04`). |
| 6 | Reconstrução de contornos | **Pass** | Deterministic union-find + undirected cycle traversal + area-sorted nesting works cleanly on shuffled/reversed edges, multi-hole boxes, concave shapes, and depth-3 nested islands. |
| 7 | Tolerâncias | **Critical defect** | Coincidence and planarity tolerances explode proportionally to off-contour arc radius/center (`REV-01`). When no shallow arc is present, tolerances (`sizeM * 1e-10` / `1e-8`, bounded by `8 * EPSILON * worldMagnitude`) are well-calibrated. |
| 8 | Gaps | **Critical defect (under `REV-01`) / Pass (nominal)** | Nominal gap detection, hard 2 mm / 1% cap, midpoint-only opt-in repair, and raw-document immutability are sound; however `REV-01` lets a 4 mm gap snap silently via inflated `coincidenceToleranceM`. `DxfRepair` omits `estimatedAreaDeltaM2` (`REV-08`). |
| 9 | Duplicatas | **Pass** | Exact coincident duplicates (same or reversed orientation) and degenerate zero-length edges are deduplicated deterministically with explicit counts (`duplicateSegmentsRemoved`, `degenerateSegmentsRemoved`), except duplicate closing vertex with non-zero bulge (`REV-06`). |
| 10 | Sobreposições | **Pass** | Partial collinear overlaps (both shared-vertex and disjoint) are deterministically rejected with `overlapping-segments`. |
| 11 | Autointerseções | **Pass** | Sweep-line intersection detects crossing edges with exact intersection witness coordinates (`self-intersection`), T-junctions, and hairpin fold-backs (`touching-contours`). |
| 12 | Classificação de vazios | **Pass** | Descending-area sort + bbox prefilter + half-open ray-casting accurately classifies outer (CCW) vs holes (CW) and rejects touching/crossing holes. |
| 13 | Regiões desconectadas | **Pass** | Disjoint regions and nested material islands (including depth 3: outer → hole → island → hole-in-island) are blocked until explicit `regionIndex` selection; out-of-bounds `regionIndex` safely stays blocked. |
| 14 | Tesselação de curvas | **Medium defect** | Sagitta formula $2 R \sin^2(\Delta\theta / 4)$ and reflex/signed bulge formulas are exact; however capping `target <= radiusM * 1e-4` forces `>= 224` segments per tiny circle, failing 37-hole bolt plates (`REV-05`). |
| 15 | Integração poligonal | **Pass** | Green's theorem with Kahan compensated summation in anchor-shifted frame achieves `< 1e-15` relative error on polygonal profiles even at `(500 km, -300 km)`. |
| 16 | Centroide | **High defect** | Centroid relative to outer vertices is exact, but `yc, zc` are reported relative to arbitrary `originWcsM` instead of CAD origin (`REV-03`). |
| 17 | Momentos de inércia | **High defect (origin) / Pass (centroidal)** | Centroidal $I_y, I_z$ are exact (`< 1e-15` polygonal, `< 4e-6` circular chord); origin-referenced $I_{y,O}, I_{z,O}$ are wrong for shifted/centered DXF profiles (`REV-03`). |
| 18 | Produto de inércia | **Critical + High defect** | Centroidal $I_{yz}$ is exact in XY/YZ, **inverted in sign in XZ** (`REV-02`); $I_{yz,O}$ is spuriously non-zero for centered symmetric DXF profiles (`REV-03`). |
| 19 | Eixos principais | **Critical defect (XZ) / Pass (XY/YZ/3D)** | Eigenvalue formula `minor = (iy*iz - iyz^2)/major` and `atan2(-2*iyz, iy - iz)/2` satisfy trace/determinant/diagonalization identities to `1e-19`, but inherit sign flip in XZ (`REV-02`). |
| 20 | Módulos resistentes | **Critical defect (XZ) / Pass (XY/YZ)** | `wyPlus/Minus`, `wzPlus/Minus` match extreme fiber distances around centroid; `wzPlus`/`wzMinus` swap on XZ profiles due to silent reflection (`REV-02`). |
| 21 | Propriedades avançadas indisponíveis | **Pass** | `torsion`, `warping`, `shearY`, `shearZ`, `shearCenterY`, `shearCenterZ`, `plasticY`, `plasticZ` are strictly `null` with `method: "unavailable"` and `customImport.advancedProperties: "unavailable"`. |
| 22 | Extrusão | **Pass** | `sectionPrism` triangulates via `ShapeUtils.triangulateShape`, validates enclosed area within `1e-7`, preserves voids with zero cap triangles inside holes, and produces exact signed mesh volume. |
| 23 | Orientação dos membros | **Pass** | `physical-sections-layer.ts` builds orthonormal basis `(x*L, rotatedY, rotatedZ)` with `useCadOrigin` offset and `reflected` prism caching verified to match expected bounds and positive volume. |
| 24 | Persistência | **Pass** | `serializeStructuralProject` / `deserializeStructuralProject` preserve `geometry`, `insertionM`, `customImport`, `provenance`, `revision`, and member rotations byte-for-byte; personal `localStorage` and standalone `.aks.json` export validate cleanly with `isSectionDocument`. |
| 25 | Undo/Redo | **Pass** | Atomic transactions (`create-section`, `assign-section`, `rotate-section`, `update-section` with `customGeometry`) roll back cleanly on error and restore exact prior/next project state on Undo/Redo. |
| 26 | Performance | **Pass** | Benchmark (`docs/v032/evidence/benchmark.json`): 1000-segment closed profile parses in `4.1 ms` p50, reconstructs in `19.2 ms` p50, evaluates in `38.2 ms` p50, caches in `0.05 ms` across 1000 members; 10,000 segments hit `vertex-limit-exceeded` cleanly in `~107 ms` with bounded heap (`~23 MB`). Dedicated Web Worker (`dxf-worker.ts`) keeps UI non-blocking. |
| 27 | Segurança do parsing | **Pass** | Zero external network calls, 16 MiB byte cap, `1,000,000` group cap, `65,536` segment cap, `8,192` vertex cap, `4,000,000` comparison budget, binary DXF / DWG / null-byte / `NaN` / `Infinity` / `1e309` rejection, path stripping (`../../sec.dxf → sec.dxf`), `AbortSignal` + worker termination. |
| 28 | Internacionalização | **Pass** | Complete PT-BR, EN, and FR dictionaries in `dxf-copy.ts` covering all UI labels and all 38 `DxfIssue | DxfFileIssue` codes; locale-aware `Intl.NumberFormat` formatting; verified in Playwright across all 3 locales. |
| 29 | Acessibilidade | **Pass (with minor UX note)** | Native `<dialog>`, semantic labels, `role="alert"`/`role="status"`, keyboard pan/zoom controls in `DxfPreview`, `0` Axe WCAG 2.2 AA violations across light/dark desktop, tablet, and phone, `0 px` horizontal overflow. Minor UX note on collapsed `Entities` accordion (`REV-08`). |
| 30 | Regressões | **Pass** | All `99` prior unit tests + `27` new tests (`126/126`), `5/5` IFC corpus models, and `test:sections:browser` pass with zero regressions. |

---

## 4. Detailed Findings

### `REV-01` — Critical — Off-contour arc center & radius inflate `sizeM`, bypassing planarity and silent-snapping large gaps

- **File & Lines:** [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L91-L99), [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L108-L125)
- **Observed Behavior:** `points` (line 108) includes `centerM` of every `ARC`/`CIRCLE`/bulge, and `sizeM` (line 122) executes `Math.max(sizeM, radiusM)`. No minimum-bulge threshold treats near-zero bulge as a straight chord. Consequently, a `200 × 400 mm` section with one shallow `bulge = 1e-9` produces `sizeM = 50,000,000 m`, `coincidenceToleranceM = 0.005 m` (`5 mm`), and `planarityToleranceM = 0.5 m` (`500 mm`). An inner contour displaced **`400 mm` out of plane** silently passes as valid planar geometry, and a **`4 mm` open gap** (`2×` the 2 mm hard repair cap) silently snaps closed with `gapToleranceM = 0, applyRepairs = false` and `repairsCount = 0`. With `bulge = 1e-12`, `coincidenceToleranceM = 5 m` collapses the entire profile into `degenerate-contour`.
- **Expected Behavior:** Tolerances (`sizeM`, `coincidenceToleranceM`, `planarityToleranceM`, `repairLimitM`) and `origin` must be determined strictly by **on-contour geometry**, never by arbitrarily distant curvature centers. Near-zero bulges whose sagitta is numerically indistinguishable from a straight chord must degrade cleanly to straight segments.
- **Impact:** Complete bypass of two core safety invariants (planarity verification and explicit gap-repair consent) on real CAD files containing floating-point bulge noise (`1e-9`–`1e-12`) or large-radius slight curves.
- **Reproduction:** Create a `200 × 400 mm` closed `LWPOLYLINE` with `bulge = 1e-9` on edge 0, plus either (a) a `120 × 320 mm` hole at `z = 400 mm` (`ok: true`, `planarDeviationM = 0.4 <= 0.5`) or (b) an open `4 mm` gap with `gapToleranceM = 0, applyRepairs = false` (`ok: true`, `maxCoincidenceShiftM = 0.004`).
- **Recommended Fix:** See `REV-01` in `V032_FIX_LIST.md`.

---

### `REV-02` — Critical — Silent horizontal mirroring of asymmetric sections in XZ (Front) plane

- **File & Lines:** [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L38-L43), [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L127-L129)
- **Observed Behavior:** `canonicalNormal` forces `n[dominant] >= 0`, negating the standard Front-elevation / XZ plane normal `(0, -1, 0)` to `(0, +1, 0)`. `arbitraryAxes([0, +1, 0])` yields `yAxisWcs = [-1, 0, 0]` and `zAxisWcs = [0, 0, +1]`, mirroring every XZ profile horizontally (`y_section = -x_wcs`), both for `LWPOLYLINE`s carrying explicit DXF extrusion `(210=0, 220=-1, 230=0)` and for 3D `LINE`s at constant `y`.
- **Expected Behavior:** An asymmetric profile drawn in the XZ / Front elevation (`+X` right, `+Z` up, normal `(0, -1, 0)`) must preserve handedness (`yAxisWcs = [+1, 0, 0], zAxisWcs = [0, 0, +1]`), keeping exact signs for $I_{yz}$, $\theta$, and $W_z^+/W_z^-$.
- **Impact:** Silent sign inversion of $I_{yz}$ and principal axis angle $\theta$, plus swap of $W_z^+$ and $W_z^-$ (`3.21×` error on an asymmetric `100 × 150 × 10 mm` L-section: `2.657e-5` vs `8.532e-5 m³`) with zero warning, leading to mirrored physical extrusions and inverted bending/principal-axis orientation.
- **Reproduction:** Import the L-section `[[0,0],[100,0],[100,10],[10,10],[10,150],[0,150]]` as an `LWPOLYLINE` with extrusion `(0, -1, 0)` (same OCS as T23) or as `LINE`s in `y = -500 mm`: `iyz = +1.96875e-6` instead of `-1.96875e-6`, `theta = -23.98°` instead of `+23.98°`, `wzPlus` and `wzMinus` swapped.
- **Recommended Fix:** See `REV-02` in `V032_FIX_LIST.md`.

---

### `REV-03` — High — `yc`, `zc`, `iyOrigin`, `izOrigin`, `iyzOrigin` and preview origin reference arbitrary `originWcsM` instead of CAD origin

- **File & Lines:** [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L114-L133), [engine.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/engine.ts#L198-L200), [section-preview.tsx](file:///C:/Site-AKS/aks/src/features/viewer/components/section-preview.tsx#L46)
- **Observed Behavior:** `projectDxfEntities` shifts 2D vertex coordinates so `originWcsM` (lexicographically smallest point) becomes `[0, 0]`, storing the true CAD origin in `plane.originalOrigin`. `evaluateSection` computes `yc, zc, iyOrigin, izOrigin, iyzOrigin` about `[0, 0]` (`originWcsM`), not about the CAD origin (`plane.originalOrigin`). `SectionPreview` also draws the origin circle at `[0, 0]`.
- **Expected Behavior:** For a section centered at the CAD origin `(0, 0)` (like `demos["hollow-section.dxf"]`, T01, T07), `yc = 0, zc = 0`, `iyOrigin = iy`, `izOrigin = iz`, `iyzOrigin = 0` (and for T22 centered at `(500, -300) m`, centroid coordinates relative to CAD origin are `(500, -300) m`, while internal integration remains anchor-shifted for precision).
- **Impact:** On Codex's own `hollow-section.dxf` (`100 × 200 mm` centered at `(0, 0)`), the UI displays $y_c = 50\text{ mm}, z_c = 100\text{ mm}$, $I_{y,O} = 4.422 \times 10^{-5}\text{ m}^4$ (**2.90× true value**), $I_{z,O} = 1.237 \times 10^{-5}\text{ m}^4$ (**2.41× true value**), and a **spurious $I_{yz,O} = +1.450 \times 10^{-5}\text{ m}^4$** on a doubly-symmetric tube — even when "Insert at CAD origin" (`useCadOrigin`) is enabled. Furthermore, adding/moving any single vertex that changes `originWcsM` arbitrarily alters all 5 displayed origin properties.
- **Reproduction:** Evaluate `demos["hollow-section.dxf"]` via `reconstructDxfSection` + `buildCustomSectionFromDxf(..., { useCadOrigin: true })` + `evaluateSection`.
- **Recommended Fix:** See `REV-03` in `V032_FIX_LIST.md`.

---

### `REV-04` — High — R12 2D `POLYLINE` silently discards `VERTEX` Z-coordinates

- **File & Lines:** [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L181-L187)
- **Observed Behavior:** `const [x, y] = vector(pointGroups, 10)` reads group `30` on each `VERTEX` only to verify finiteness, then discards `z` and substitutes the `POLYLINE` header group `30` (default `0`).
- **Expected Behavior:** Non-coplanar `VERTEX` Z values must trigger `non-coplanar` with exact `planarDeviationM`; coplanar R12 `POLYLINE`s whose elevation sits on `VERTEX` group `30` (with header `30` omitted) must project at that elevation.
- **Impact:** Direct violation of T24 (silent flattening of a 50 mm out-of-plane 3D polygon with `planarDeviationM = 0`) and false rejection of valid legacy R12 drawings combining `POLYLINE` + `LINE` at non-zero elevation.
- **Reproduction:** (a) R12 `POLYLINE` header `30=0`, 3 vertices at `30=0`, 1 vertex at `30=50` → passes with `planarDeviationM = 0`; (b) R12 `POLYLINE` omitting header `30`, all vertices at `30=500` + `LINE` at `z=500` → falsely fails with `non-coplanar (0.5 m)`.
- **Recommended Fix:** See `REV-04` in `V032_FIX_LIST.md`.

---

### `REV-05` — Medium — Over-tessellation of small circles (`>= 224` segments each) causes multi-hole profiles to fail `vertex-limit-exceeded`

- **File & Lines:** [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L152-L155)
- **Observed Behavior:** `target = Math.min(chordToleranceM ?? Math.max(sizeM * 1e-4, 5e-5), radiusM * 1e-4)` forces chord sagitta `<= 1e-4 * R`, yielding `>= 224` segments for every full `CIRCLE` regardless of radius or requested `chordToleranceM`.
- **Expected Behavior:** Tessellation should honor `chordToleranceM` (or section-relative tolerance) with a reasonable minimum angular resolution (e.g., 16–32 segments/circle) so small bolt holes or fillets do not consume 224 vertices each.
- **Impact:** A `400 × 400 mm` baseplate with 37 circular bolt holes (`R = 5 mm`) produces `8,292` segments and fails with `vertex-limit-exceeded` (`> 8192`).
- **Reproduction:** Import a `400 × 400 mm` outer `LWPOLYLINE` with 37 non-overlapping `CIRCLE` holes of `R = 5 mm`.
- **Recommended Fix:** See `REV-05` in `V032_FIX_LIST.md`.

---

### `REV-06` — Medium — Real-world AutoCAD/Rhino DXF parser incompatibilities

- **File & Lines:** [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L110), [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L157), [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L250), [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L87-L93)
- **Observed Behavior:**
  1. `$DWGCODEPAGE` check `next.value !== "ANSI_1252"` is case-sensitive, rejecting lowercase `ansi_1252` with `invalid-encoding`.
  2. Negative DXF group codes (`-1..-5`, e.g., `-3` XDATA sentinel) are rejected with `invalid-dxf` (`code < 0`).
  3. `LWPOLYLINE` omitting group `90` is marked `invalid`.
  4. Closed `LWPOLYLINE` duplicating vertex `0` at the end with non-zero trailing `42` bulge aborts the entire import with `invalid-coordinates` (`length === 0`), whereas `bulge === 0` gracefully drops the zero-length edge.
- **Expected Behavior:** Valid ASCII DXF files exported by AutoCAD/Rhino/LibreCAD with lowercase `ansi_1252`, `-5..-1` group codes, omitted `90`, or duplicated closing vertices should parse cleanly.
- **Impact:** Unnecessary import failures on common third-party CAD exports.
- **Recommended Fix:** See `REV-06` in `V032_FIX_LIST.md`.

---

### `REV-07` — Low — `ARC` with full-revolution angles (`0° → 360°`) rejected as `invalid`

- **File & Lines:** [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L171-L174)
- **Observed Behavior:** `((end - start) % 360 + 360) % 360` evaluates to `0` for `start = 0, end = 360`, throwing `InvalidEntity`.
- **Expected Behavior:** Distinguish `start === end` (invalid zero-length arc) from `end !== start` with `|end - start| = 360k` (full circle or explicit diagnostic).
- **Recommended Fix:** See `REV-07` in `V032_FIX_LIST.md`.

---

### `REV-08` — Low — UX friction on mixed layer `"0"` and missing `estimatedAreaDeltaM2` in `DxfRepair`

- **File & Lines:** [section-dxf-import.tsx](file:///C:/Site-AKS/aks/src/features/viewer/components/section-dxf-import.tsx#L250-L262), [dxf-topology.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-topology.ts#L127)
- **Observed Behavior:** (1) When unsupported entities (`HATCH`, `SPLINE`, `INSERT`) share layer `"0"` with profile entities, the `Entities` `<details>` section stays collapsed while blocking import. (2) `DxfRepair` reports `ends`, `midpoint`, and `distanceM`, omitting measurable area change (`estimatedAreaDeltaM2`) noted in Phase A audit §9.
- **Recommended Fix:** Auto-open `Entities` when `unsupported-entity` is active (or offer an explicit exclude-unsupported action) and optionally expose repaired area delta when a single gap closes a region.

---

### `REV-09` — Information — Scope deltas & release hygiene

- Linear 3D `POLYLINE` (flag bit `8`) is safely classified `unsupported` (acceptable fail-closed delta vs Phase A matrix, should stay documented).
- Real Rhino 8 / AutoCAD exported `.dxf` fixtures (license-free) should be added alongside synthetic tests per `V032_ACCEPTANCE_TESTS.md` §1.3 to catch real-world exporter quirks early.
- Both V0.3.1 and V0.3.2 currently reside uncommitted on `feat/custom-sections`; separate/clean commits should be prepared after fixes pass re-review.

---

## 5. Acceptance Criteria Compliance Matrix (`V032_ACCEPTANCE_TESTS.md`)

| Criteria | Status | Notes |
|---|---|---|
| **T01** (`LINE`, centered `(0,0)`) | **Partial** | Area/inertia/volume pass; `yc, zc, iyOrigin, izOrigin, iyzOrigin` fail when centered at `(0,0)` (`REV-03`). |
| **T02–T04** (Shuffled/reversed `LINE`, `LWPOLYLINE`) | **Pass** (modulo `REV-03`/`REV-06`) | Core topology & integration exact. |
| **T05** (R12 `POLYLINE`/`VERTEX`) | **Partial** | Works for `z=0`; silently flattens non-coplanar `VERTEX` Z and fails elevated R12 `VERTEX` Z (`REV-04`). |
| **T06–T07** (1 hole, 2 holes) | **Partial** | Area, centroidal $I_y, I_z$, and hollow prism caps pass; T07 `yc=0, zc=0` fails for CAD-centered fixture (`REV-03`). |
| **T08–T09** (Asymmetric L, concave C) | **Pass in XY/YZ · Fail in XZ** | Exact in XY/YZ; silently mirrored in XZ (`REV-02`). |
| **T10a–T10c** (`CIRCLE`, `ARC`+`LINE`, `bulge`) | **Partial** | Nominal circles/slots/bulges accurate `< 0.02%`; shallow bulges blow up tolerances (`REV-01`); small circles over-tessellate (`REV-05`). |
| **T11** (Gap reporting & midpoint repair) | **Partial** | Passes nominally; bypassed silently when shallow bulge inflates `coincidenceToleranceM` (`REV-01`). |
| **T12–T18** (Missing edge, duplicates, overlap, branch, crossing, tangent, disjoint/islands) | **Pass** | All verified including depth-3 nesting and hairpins. |
| **T19–T21** (Units: missing, mm, m, in) | **Pass** | Exact conversion and mandatory confirmation. |
| **T22** (Remote `(500000, -300000) mm`) | **Partial** | Centroidal invariants and `useCadOrigin` 3D prism pass; `yc, zc` report local offset (`0.1, 0.2`) instead of CAD `(500, -300)` (`REV-03`). |
| **T23** (OCS & 3D inclined plane) | **Fail (asymmetric XZ)** | Symmetric rectangle passes; asymmetric XZ profile is silently mirrored (`REV-02`). |
| **T24** (Non-coplanar rejection) | **Fail (under `REV-01` & `REV-04`)** | Passes for plain 3D `LINE`s; bypassed by `bulge = 1e-9` (400 mm offset passes!) and by R12 `POLYLINE` `VERTEX` Z (`50 mm` offset flattened!). |
| **T25–T27** (Inventory/exclusion, fuzz/limits, cancel/path-strip) | **Pass** | Solid security bounds, clean cancellation, and path stripping. |
| **Regression, Persistence, Undo/Redo, Browser + Axe, IFC Corpus** | **Pass** | `126/126` unit tests, `5/5` IFC corpus, `next build`, and both Playwright/Axe suites green. |

---

## 6. Final Independent Verdict

- **Initial Phase C Audit:** `Requires corrections`
- **Post-Fix Re-Verification:** **`Approved with limitations`**

All mandatory blockers (`REV-01`–`REV-04`) and pre-release fixes (`REV-05`–`REV-07`) have been implemented and verified across independent mathematical probes, `130/130` automated tests, `5/5` IFC corpus models, normal & static builds, and Next.js + static Playwright/Axe browser suites. Remaining documented limitations are non-blocking UX backlog items (`REV-08`), future addition of license-free real Rhino 8 / AutoCAD `.dxf` fixtures (`REV-09`), and the engineering non-certification disclaimer.
