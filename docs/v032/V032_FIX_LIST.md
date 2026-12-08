# AKS V0.3.2 — Prioritized Fix List for Codex

This fix list translates the empirically reproduced defects from [V032_REVIEW.md](file:///C:/Site-AKS/docs/v032/V032_REVIEW.md) and [V032_MATHEMATICAL_VERIFICATION.md](file:///C:/Site-AKS/docs/v032/V032_MATHEMATICAL_VERIFICATION.md) into minimal, surgical, independently testable tasks.

- **Mandatory Release Blockers:** `REV-01`, `REV-02`, `REV-03`, `REV-04` — **ALL RESOLVED & VERIFIED**
- **Strongly Recommended Pre-Release Fixes:** `REV-05`, `REV-06` — **ALL RESOLVED & VERIFIED**
- **Optional Polish / Follow-up:** `REV-07` (**RESOLVED & VERIFIED**), `REV-08` (open UX backlog), `REV-09` (open release-hygiene / real CAD fixtures backlog)

> [!TIP]
> **Status Update:** `REV-01` through `REV-07` were implemented across `dxf-parser.ts`, `dxf-geometry.ts`, `dxf-import.ts`, `engine.ts`, `model.ts`, `serialization.ts`, `section-preview.tsx`, and `tests/dxf-sections.test.mjs`, and passed all 7 items of the Verification Gate below (`130/130` tests, `5/5` IFC corpus, normal + static builds, Next.js + static Playwright/Axe suites, and all `M1`–`M10` independent probes).

---

## P0 — Mandatory Release Blockers

### `REV-01` [Critical] — Compute `origin`, `sizeM`, and tolerances strictly from on-contour points & straighten numerically zero bulges

- **Target File:** [aks/src/lib/aks/structural/sections/dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L87-L125)
- **Root Cause:**
  1. Line 108 puts `centerM` into `points`, and line 122 sets `sizeM = Math.max(sizeM, radiusM)`.
  2. Line 90 treats any non-zero `bulge` (even `1e-9` or `1e-12`) as a circular arc with $R \approx L / (4|b|)$, causing `sizeM`, `coincidenceToleranceM`, and `planarityToleranceM` to grow without bound.
- **Minimal Targeted Fix:**
  1. In `normalizedPrimitives` (lines 89–98): when `|bulge|` is so small that sagitta $s = \frac{\text{length}}{2} |b|$ is negligible (e.g., `Math.abs(bulge) < 1e-7` or `length * Math.abs(bulge) * 0.5 <= 1e-12`), emit a straight `line` instead of an `arc` with a huge radius.
  2. In `projectDxfEntities` (lines 108–125): build `contourPoints` strictly from **on-contour WCS points** — line endpoints `(a, b)`, arc endpoints `(a, b)`, arc midpoint, and arc cardinal points that lie within `[start, start + sweep]` (or 4 cardinal points for `CIRCLE`). Never include `centerM` in `points`, and never apply `sizeM = Math.max(sizeM, radiusM)`.
  3. Keep checking `centerM` and `radiusM` separately for finiteness (only rejecting non-finite/negative values; allow large finite radii for shallow real arcs without letting `radiusM` pollute `sizeM` or `origin`).
- **Required Regression Tests (`aks/tests/dxf-sections.test.mjs`):**
  - `200 × 400 mm` `LWPOLYLINE` with `bulge = 1e-9` and `bulge = 1e-12`: succeeds with `sizeM < 1 m`, `area = 0.08 m²`.
  - `200 × 400 mm` `LWPOLYLINE` with `bulge = 1e-9` + inner hole at `z = 400 mm` (and `z = 2 mm`): **must reject with `non-coplanar`**.
  - `200 × 400 mm` with `bulge = 1e-9` + `4 mm` open gap (`gapToleranceM = 0, applyRepairs = false`): **must reject with `open-contour`** (never silently snapped).
  - Large-radius `ARC` (`R = 1000 m`, chord `200 mm`) on a `200 × 400 mm` profile: `sizeM < 1 m`, `planarityToleranceM < 1e-6 m`.

---

### `REV-02` [Critical] — Fix `canonicalNormal` so XZ / Front-elevation profiles (`normal = (0, -1, 0)`) are never silently mirrored

- **Target File:** [aks/src/lib/aks/structural/sections/dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L38-L43), [dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L126-L129)
- **Root Cause:** `canonicalNormal` forces `n[dominant] >= 0`, turning the standard Front-view XZ normal `(0, -1, 0)` (whose right-handed Autodesk AAA basis is `a = (+1, 0, 0), b = (0, 0, +1)`) into `(0, +1, 0)` (whose AAA basis is `a = (-1, 0, 0), b = (0, 0, +1)`, horizontally mirrored!).
- **Minimal Targeted Fix:**
  1. For Y-dominant normals (`dominant === 1`), choose **`n[1] > 0 ? scale(n, -1) : n`** so the canonical XZ normal is `(0, -1, 0)` (`yAxisWcs = [+1, 0, 0]`, `zAxisWcs = [0, 0, +1]`, matching CAD Front view and standard Z-up elevation viewing from `-Y` toward `+Y`).
  2. When all OCS entities share the exact same unit normal direction (e.g., all entities declare `(210=0, 220=-1, 230=0)` or all declare `(210=0, 220=+1, 230=0)`), consider preserving their common OCS normal so the projected 2D frame matches the author's OCS directly (falling back to the fixed `canonicalNormal` when normals are mixed or when entities are pure WCS `LINE`s). Verify deterministic order independence under entity shuffling/reversal.
- **Required Regression Tests (`aks/tests/dxf-sections.test.mjs`):**
  - Asymmetric `100 × 150 × 10 mm` L-section in **XY** (`(0,0,+1)`), **YZ** (`(+1,0,0)`), **XZ OCS** (`(0,-1,0)`), and **XZ `LINE`s** (`y = -500 mm`): all four must produce identical `iy`, `iz`, **`iyz = -1.96875e-6` (exact negative sign)**, **`principalAngle = +23.98129°`**, **`wzPlus = 2.65738e-5`**, and **`wzMinus = 8.53158e-5`**.

---

### `REV-03` [High] — Reference `yc`, `zc`, `iyOrigin`, `izOrigin`, `iyzOrigin` and `SectionPreview` origin marker to the CAD origin instead of arbitrary `originWcsM`

- **Target Files:**
  - [aks/src/lib/aks/structural/model.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/model.ts) (`CustomSectionImportMetadata` or `SectionGeometry`)
  - [aks/src/lib/aks/structural/sections/dxf-import.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-import.ts#L104-L136)
  - [aks/src/lib/aks/structural/sections/engine.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/engine.ts#L198-L212)
  - [aks/src/features/viewer/components/section-preview.tsx](file:///C:/Site-AKS/aks/src/features/viewer/components/section-preview.tsx#L45-L47)
  - [aks/src/lib/aks/structural/serialization.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/serialization.ts) (if adding a persisted field such as `cadOriginLocalM` or `referenceOriginM`)
- **Root Cause:** `section.geometry` stores vertices shifted by `-originWcsM` (good for Float64 numerical stability!), but `evaluateSection` computes `yc, zc, iyOrigin, izOrigin, iyzOrigin` relative to `[0, 0]` (= `originWcsM`) instead of relative to the projected CAD origin `plane.originalOrigin`.
- **Minimal Targeted Fix:**
  1. Persist the projected CAD origin in the local computational frame (e.g., `referenceOriginM?: Point2` on `SectionGeometry` or `originalOriginM?: Point2` on `CustomSectionImportMetadata`, populated from `plane.originalOrigin`).
  2. In `evaluateSection`: keep `centroid` in contour coordinates for `insertion`/`sectionPrism`, and compute reported origin-referenced quantities relative to `ref = referenceOriginM ?? [0, 0]`:
     - `dy = y - ref[0]`, `dz = z - ref[1]`
     - `yc: dy`, `zc: dz`
     - `iyOrigin: iy + area * dz * dz`, `izOrigin: iz + area * dy * dy`, `iyzOrigin: iyz + area * dy * dz`
     - Guard finiteness (for extreme coordinates where `dy²` could overflow, handle cleanly without falsifying centroidal properties).
  3. In `SectionPreview` (line 46): plot `[ox, oy]` at `project(rotated(ref))` instead of `project(rotated([0, 0]))` so the reference origin circle sits on the actual CAD origin (only when inside/near view or appropriately clipped).
  4. Verify `sectionPrism` continues to use `insertion` cleanly with both `useCadOrigin: false` (centroid) and `useCadOrigin: true` (`insertionM = originalOrigin`).
- **Required Regression Tests (`aks/tests/dxf-sections.test.mjs`):**
  - `demos["hollow-section.dxf"]` (centered at CAD `(0, 0)`): assert `yc = 0`, `zc = 0`, `iyOrigin === iy`, `izOrigin === iz`, `iyzOrigin = 0` (for both `useCadOrigin: false` and `true`).
  - T01 centered at `(0, 0)` and T07 centered at `(0, 0)`: assert `yc = 0`, `zc = 0`, `iyzOrigin = 0`.
  - T22 centered at `(500000, -300000) mm`: assert `yc = 500`, `zc = -300` directly from `evaluateSection` (without manually adding `originWcsM`) while `area, iy, iz` remain exact to `< 1e-10`.

---

### `REV-04` [High] — Preserve and validate R12 2D `POLYLINE` `VERTEX` Z-coordinates (group `30`)

- **Target Files:**
  - [aks/src/lib/aks/structural/sections/dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L178-L188)
  - [aks/src/lib/aks/structural/sections/dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L85)
- **Root Cause:** `dxf-parser.ts:183` destructures `const [x, y] = vector(pointGroups, 10)`, silently discarding vertex `z` (group `30`).
- **Minimal Targeted Fix:**
  1. For `POLYLINE` sub-records (`VERTEX`), read optional group `30` (defaulting to the `POLYLINE` header group `30` if absent, or `0` if both absent).
  2. Store per-vertex `z?: number` on `DxfVertex` (or resolve `elevation` when uniform across vertices and pass per-vertex `z` to `wcs([x, y, vertex.z ?? shape.elevation])` in `dxf-geometry.ts:85`).
  3. Notice that passing per-vertex OCS `z` directly into `wcs([x, y, z])` automatically makes `track(a)` / `track(b)` in `dxf-geometry.ts` catch any non-coplanar vertex with exact `planarDeviationM`, AND aligns uniform elevated R12 `VERTEX` Z values with coplanar `LINE`s!
- **Required Regression Tests (`aks/tests/dxf-sections.test.mjs`):**
  - R12 `POLYLINE` with header `30=0` and 1 `VERTEX` at `30=50`: **must reject with `non-coplanar`** and `planarDeviationM > 0.01`.
  - R12 `POLYLINE` omitting header `30` with all `VERTEX` at `30=500` + inner `LINE`s at `z=500`: **must succeed** with `planarDeviationM < 1e-12` and exact hollow area.

---

## P1 — Strongly Recommended Before Release

### `REV-05` [Medium] — Allow adaptive chord tolerance on small circles so multi-hole profiles do not exceed `vertex-limit-exceeded`

- **Target File:** [aks/src/lib/aks/structural/sections/dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L152-L155)
- **Root Cause:** `target = Math.min(chordToleranceM ?? Math.max(sizeM * 1e-4, 5e-5), radiusM * 1e-4)` forces `>= 224` segments for every circle regardless of size.
- **Minimal Targeted Fix:**
  - Change the relative-radius guard from `radiusM * 1e-4` (224 segs/circle) to e.g. `radiusM * 2e-3` (~52 segs/circle, area error `< 0.06%`) or `radiusM * 5e-3` (~32 segs/circle, area error `< 0.07%`? Check: for $N = 32$, $\frac{\sin(2\pi/32)}{2\pi/32} = 0.9936$, error `0.64%`; for $N = 64$, error `0.16%`; for $N = 80$, error `0.10%`; for $N = 96$, error `0.07%`!).
  - Better yet: base the default target on `Math.min(chordToleranceM ?? Math.max(sizeM * 1e-4, 5e-5), radiusM * 1e-3)` (`N = 72` segs/circle → area error `0.12%`, or `radiusM * 7e-4` → `N = 84`, area error `< 0.09%`, still allowing up to `97` circular bolt holes under `8,192` vertices!) AND when an explicit `chordToleranceM` is passed, honor it directly (clamped only to `radiusM * 0.05` so a circle never degrades below 12–16 segments).
- **Required Regression Test:**
  - `400 × 400 mm` plate with 37 circular bolt holes (`R = 5 mm`): **must succeed** within `< 0.1%` area error and `< 8,192` vertices.
  - Existing T10a (`D = 200 mm, d = 160 mm`) continues to stay `< 0.1%` error on area & inertia.

---

### `REV-06` [Medium] — Improve real-world AutoCAD/Rhino ASCII DXF parser compatibility

- **Target Files:** [aks/src/lib/aks/structural/sections/dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L110), [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L157), [dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L250), [aks/src/lib/aks/structural/sections/dxf-geometry.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-geometry.ts#L91-L93)
- **Minimal Targeted Fixes:**
  1. Line 250: compare `next.value.toUpperCase() !== "ANSI_1252"` instead of case-sensitive `!== "ANSI_1252"`.
  2. Line 110: allow Autodesk-standard negative group codes `code < -5` instead of `code < 0` (ignoring XDATA/app markers `-5..-1` when not needed).
  3. Line 157: if group `90` is present on `LWPOLYLINE`, validate `vertices.length === declaredCount`; if absent, accept `vertices.length >= 2`.
  4. `dxf-geometry.ts:93`: when `length === 0` on a bulged polyline segment (e.g., duplicate closing vertex with trailing `42`), push `{ a, b, entityId: id }` to `lines` (so topology drops it as `degenerateSegmentsRemoved` consistently with `bulge === 0`) instead of setting `badId = id` and aborting the import.
- **Required Regression Tests:**
  - Windows-1252 file with `$DWGCODEPAGE = ansi_1252` (lowercase) and layer `"Seção"`.
  - Entity carrying group code `-3` XDATA sentinel.
  - `LWPOLYLINE` omitting group `90`.
  - Closed `LWPOLYLINE` repeating vertex `0` at the end with non-zero trailing bulge (`42 = 0.5`).

---

## P2 — Optional Polish / Follow-up

### `REV-07` [Low] — Handle `ARC` `0° → 360°` explicitly
- **Target File:** [aks/src/lib/aks/structural/sections/dxf-parser.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-parser.ts#L171-L174)
- **Fix:** If `end !== start` and `((end - start) % 360 + 360) % 360 === 0` (e.g., `0° → 360°`), treat `sweep = 360` (full circle) while keeping `start === end` invalid.

### `REV-08` [Low] — UX polish for mixed layer `"0"` and repair area delta
- **Target Files:** [section-dxf-import.tsx](file:///C:/Site-AKS/aks/src/features/viewer/components/section-dxf-import.tsx#L250-L262), [dxf-topology.ts](file:///C:/Site-AKS/aks/src/lib/aks/structural/sections/dxf-topology.ts#L127)
- **Fix:** Auto-expand the `Entities` `<details>` section when `unsupported-entity` is present in diagnostics (or offer an explicit "Exclude incompatible entities" button), and consider displaying area delta if measurable during repair preview.

### `REV-09` [Info] — Add license-free real Rhino 8 / AutoCAD `.dxf` fixtures & clean commit history
- Add 2–3 small license-free real `.dxf` fixtures exported directly from Rhino/AutoCAD/LibreCAD under `aks/tests/fixtures/dxf/` to guard against real exporter quirks, and organize V0.3.1 / V0.3.2 commits cleanly before merge/release.

---

## Verification Gate for Phase C Re-Review

After applying `REV-01` through `REV-06`, re-run and confirm:
1. `npm run lint` — 0 errors
2. `npm run typecheck` — 0 errors
3. `npm test` — all existing + new `REV-01..REV-06` regression tests pass
4. `npm run test:ifc-reference` — 5/5 models, 0 mismatches
5. `npm run build` and `GEOGEN_STATIC_EXPORT=1 npm run build` — both pass
6. `npm run test:custom-sections:browser` and `npm run test:sections:browser` — 0 console errors, 0 Axe violations
7. Re-run independent adversarial probes (`M1`–`M10`) verifying all `REV-01..REV-06` failures now pass.
