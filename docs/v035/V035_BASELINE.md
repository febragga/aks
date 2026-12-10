# AKS V0.3.5 — Dual View System: Reproducible Baseline

- **Date:** 2026-12-10
- **Repository:** `https://github.com/febragga/aks` (`C:/Site-AKS`)
- **Upstream verified base:** `feat/loads-supports` at `63892bc948e6d3773959e670f77ffab5fd5310d3` (`release: finalize AKS v0.3.4 with documented limitations`)
- **Working branch:** `feat/dual-view-system` (created directly from `63892bc`, **not** from outdated `main` at `f88320c`, preserving human PR review of `feat/loads-supports` → `main` without auto-merge, force push, or reset).
- **V0.3.3 fix checkpoint in lineage:** `2184181` (`fix(aks): validate material and section review corrections`) — `FIX-M01`..`M04` and `FIX-M06`..`M09` verified (`Approved with limitations`); `FIX-M05` formally deferred to **V0.3.5**.
- **V0.3.4 status:** `Approved with limitations`, `solverReady: false`, `schemaVersion: 1`.

---

## 1. Installed Runtime & Dependency Baseline (`aks/package.json`)

| Dependency / Tool | Installed Version | Architectural Role for V0.3.5 |
|---|---|---|
| `three` / `@types/three` | `0.187.0` | Core WebGL2 renderer, `InstancedMesh`, `InstancedBufferAttribute`, `BufferAttribute.addUpdateRange()`, `Layers`, `LineSegments2`, `OrbitControls`, `setScissor` |
| `@react-three/fiber` | `9.8.2` | Single `<Canvas frameloop="demand">`, `useThree`, `useFrame(..., 1)` manual render takeover |
| `@react-three/drei` | **Not installed** | **Do not add.** Native Three.js scissor rendering is already implemented in `viewport-cameras.ts`; adding `drei` would be redundant. |
| `react-resizable-panels` | `^4.24.3` | Already installed (`Group`, `Panel`, `Separator` in `viewer.tsx`); directly usable for Split View accessible resize handle |
| `zustand` | `^5.1.0` | UI-only `DualViewWorkspace` store + existing `usePresentation`, `useViewerStore`, `useInspection`, `useInteraction` |
| `@base-ui/react` | `^1.9.0` | Accessible popovers, tooltips, tabs, dialogs (no Radix UI mixing) |
| `vaul` | `^1.1.2` | Mobile bottom sheet for Layer Manager & Discrepancy Inspector |
| `lucide-react` | `^1.80.0` | Technical CAD/CAE icons |
| `next` / `react` | `16.4.6` / `19.3.0` | App Router + static export (`GEOGEN_STATIC_EXPORT=1`) |
| `web-ifc` | `0.0.81` | Local Web Worker/WASM IFC2x3, IFC4, IFC4.3 (experimental) |
| `playwright` / `@axe-core/playwright` | `1.65.1` / `4.14.1` | Multi-viewport visual, perf, and WCAG 2.2 AA testing |
| Node.js | `>=22.14.0` (`v22.14.0` verified) | Native `--experimental-strip-types` test runner |

---

## 2. Automated Verification Baseline on `feat/dual-view-system`

| Check | Scope | Baseline Result |
|---|---|---|
| `npm run typecheck` | Full TypeScript strict check (`tsc --noEmit`) | **PASS (`0` errors)** |
| `npm test` | All unit, math, IFC, section, material, load, support, and 19-milestone roadmap parity tests | **PASS (`168/168`)** |
| `npm run lint` | ESLint across `aks/` | Verified clean at `63892bc` (re-verified at Phase A close) |
| V0.3.4 Load CPU Benchmark (`docs/v034/evidence/benchmark-loads.json` & Phase C reproduction) | `100` / `1,000` / `10,000` members (`Intel Core 7 240H`, `16 GiB`, `Node v22.14.0`) | `graphicBuffers` 10k: `44.82–82.04 ms` p50; `activeCaseCached`: `0.0002 ms` p50; 10k `.aks.json` size: `13.60 MB` |
| V0.3.4 Browser Large-Model Switch (`AKS_TEST_LARGE=1`, `docs/v034/TECHNICAL_REPORT.md:37`) | `10,000` members active load-case switch in Playwright | **`147.25 ms` p50** (target for V0.3.5 warm cache: `< 16 ms`, cold cache: `< 50 ms`) |

---

## 3. Inherited Items Formally Routed Into V0.3.5

1. **`FIX-M05` (from V0.3.3):** Eliminate full `BufferGeometry` + `InstancedMesh` reconstruction on physical prism material/color/appearance/emphasis updates.
2. **10k-Member Load Switch (`147.25 ms` p50, from V0.3.4):** Introduce revision-keyed, memory-bounded LRU load geometry cache.
3. **`REV-L07` (from V0.3.4):** Replace hard-capped `labels.length < 60` midpoint canvas sprites with screen-space decluttering, selection/hover priority, density/distance LOD, and `Auto | All | None` modes.
4. **`FIX-M08` Visualization (from V0.3.3/V0.3.4):** Surface physical-to-analytical material/section/offset/unlinked discrepancies interactively in the new Discrepancy Inspector.
