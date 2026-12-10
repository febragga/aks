# AKS V0.3.5 — Acceptance Tests & Verification Criteria

Executable verification matrix that Codex (Phase B) must implement and pass, and Gemini (Phase C) will independently audit and reproduce before V0.3.5 can be approved.

---

## 1. Automated Unit & Contract Tests (`aks/tests/dual-view*.test.mjs`)

| Test Group | Mandatory Assertions |
|---|---|
| **Dual View State & Persistence** | (1) Changing preset, `splitRatio`, `activePane`, `cameraSync`, opacity, shading, or clipping **never** mutates `StructuralProject` or pushes onto `StructuralHistoryState` (`canUndo` unchanged). (2) `DualViewPreferencesV1` round-trips cleanly and sanitizes/clamps out-of-range/corrupt values. (3) `StructuralProject.schemaVersion` remains `1` and `solverReady` remains `false`. |
| **Camera Sync Math** | (1) Equal aspect panes produce exact pose equality (`rel err ≤ 1e-14`). (2) Unequal aspect panes (`0.70 / 0.30` split) preserve horizontal/vertical framing via $H_{\text{eff}}$ in both Perspective (honoring custom `verticalFovDeg`) and Orthographic. (3) 100 consecutive linked updates accumulate zero drift (`≤ 1e-14`) and trigger zero re-entrant sync loops. |
| **Selection Bridge** | Exact resolution for `1:1`, `1:N`, `N:1`, `M:N`, derived prism, node/support/load/release, unassociated IFC, unassociated analytical, and missing external IFC source (`incompleteLinks`). **Negative test:** elements sharing the exact same name and overlapping coordinates WITHOUT explicit `PhysicalAssociation` must remain `unassociated`. |
| **Discrepancy Engine** | Covers all 9 categories (`physical-without-analytical`, `analytical-without-physical`, `material-divergence` / `FIX-M08`, `section-missing-or-divergent`, `orientation-mismatch`, `end-offset-present`, `eccentricity-blocked`, `geometric-axis-deviation`, `incomplete-ifc-reference`) and asserts exact `epistemicStatus` (`proven-divergence` vs `absence` vs `not-evaluated`). |
| **Prism Geometry Pool & `FIX-M05`** | (1) `acquire()` returns identical `BufferGeometry` object for same `(sectionId, revision, reflected)`. (2) `reflected: false` vs `reflected: true` produce distinct geometries with positive-determinant winding ($\det(M) > 0$). (3) Material color edit increments `colorDirty` only: `geometryRebuildCount === 0`, `triangulationCount === 0`. (4) Reference count reaches `0` → `geometry.dispose()` called. |
| **Load Geometry LRU Cache** | (1) Repeated switch to warmed case returns `cacheHit: true` with identical `BufferGeometry` references. (2) Any node/member/section/material/load/gravity mutation increments `modelContentStamp` and invalidates stale entries (`cacheHit: false`, zero stale geometry). (3) Exceeding `maxEntries` or `maxEstimatedBytes` evicts LRU entry and calls `.dispose()`. |
| **Label Decluttering (`REV-L07`)** | (1) Priority invariant: hovered > selected > diagnostic > highest magnitude. (2) Two overlapping labels at identical screen coords are merged/staggered with zero AABB overlap. (3) `None` suppresses labels while keeping 3D load segment count unchanged (`segments > 0`). |

---

## 2. Performance & Memory Benchmarks (`npm run benchmark:dual-view`)

Executed on `100`, `1,000`, and `10,000` members (`3` warmups + `15` repetitions, nearest-rank `p50` / `p95`, same hardware/methodology as V0.3.4):

| Benchmark Scenario (10,000 Members) | Baseline (V0.3.4) | V0.3.5 Acceptance Target |
|---|---|---|
| Shared material color edit (`FIX-M05`) | Full prism `BufferGeometry` + `InstancedMesh` rebuild | **`geometryRebuilds === 0`**, `instanceColor` partial/in-place update **`p50 < 16 ms`** |
| Active load-case switch — **Warm Cache** | `147.25 ms` (browser) / `44.82–82.04 ms` (CPU) | **`p50 < 16 ms`** (measured CPU + browser) |
| Active load-case switch — **Cold Cache** | `147.25 ms` (browser) / `44.82–82.04 ms` (CPU) | **`p50 < 50 ms`** |
| GPU VRAM / Resource Count (`Single` vs `Split`) | Unmeasured | Measured `gl.info.memory.geometries` and `textures` explicitly logged (`Split` adds `0` duplicate `BufferGeometry` allocations) |
| Model unload / switch disposal | Manual | **`gl.info.memory.geometries === 0`** and **`textures === 0`** post-unload (zero leaks) |

---

## 3. Browser, Accessibility & Regression Suites (Next.js + Static Export)

- **New suite (`npm run test:dual-view:browser`):** Verified against both `next start` and `GEOGEN_STATIC_EXPORT=1`:
  - Desktop `1440×900` PT-BR (Light): `Physical`, `Analytical`, `Overlay`, `Split Horizontal`, drag & keyboard-resize divider, linked vs independent orbit, cross-selection across panes, Discrepancy Inspector click-to-frame, maximize/restore, `0` console/page/HTTP errors, `0` Axe WCAG 2.2 AA violations.
  - Tablet `768×1024` EN (Dark, touch emulation): `Split Vertical`, Layer Popover, `0 px` horizontal overflow, `0` Axe violations.
  - Mobile `375×812` FR (Light, touch emulation): `Overlay` + `vaul` bottom sheet, `0 px` horizontal overflow, `0` Axe violations.
  - WebGL context loss/restoration resilience test (`WEBGL_lose_context` extension simulated in Chromium).
- **Zero-regression gate:** All 168+ existing unit tests, `lint`, `typecheck`, `test:ifc-reference` (`5/5`), `test:loads-ifc-reference` (`5/5`), `build` + static `build`, and all existing browser suites (`test:aks`, `structural`, `modeler`, `sections`, `custom-sections`, `materials`, `roadmap`, `loads`, `supports`) must pass.
- **Evidence policy:** Clearly distinguish Playwright touch emulation from physical tablet testing; capture visual screenshots in `docs/v035/evidence/`.
