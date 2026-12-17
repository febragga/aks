# AKS V0.4.3 — Load Transfer Performance Benchmarks

- **Script:** `aks/scripts/benchmark-load-transfer.mjs` (`npm run benchmark:load-transfer`)
- **Raw Evidence:** [load-transfer-benchmark.json](evidence/load-transfer-benchmark.json)
- **Measured Date:** `2026-12-17`
- **Hardware & Runtime:**
  - CPU: `Intel(R) Core(TM) 7 240H` (`16` logical cores)
  - RAM: `15.71 GB`
  - OS / Arch: `Windows (win32 / x64)`
  - Node.js: `v22.14.0` (V8 with `--expose-gc --experimental-strip-types`)

---

## 1. Benchmark Scenario Design

Each synthetic multi-story slab grid contains $N \in \{10, 100, 1000\}$ planar analytical surfaces (`6m × 4m`, 4 confirmed perimeter beams per surface, concrete `C30`, `150 mm` slab section):
- 50% of surfaces use **two-way 45° tributary transfer** (4 beams receiving triangular/trapezoidal loads).
- 50% of surfaces contain a **through opening** (`1m × 1m`) and use **one-way lever-arm transfer**.
- Every surface carries **2 active loads**: uniform live pressure (`-5 kN/m²` in case `Q`) and surface self-weight (`2500 kg/m³ × 0.15 m × -9.81 m/s²` in case `G`).
- Every run evaluates full polygon triangulation, opening subtraction, tributary partitioning, moment-preserving member projection, FEM descriptor generation, vector force/moment/area/overlap conservation verification, provenance, and dependency graph construction.

---

## 2. Measured Results

| Scale (`N` Surfaces) | Members | Surface Loads | Derived Member Loads | FEM Descriptors | Cold Median (ms) | Cold p95 (ms) | Warm Cache (ms) | Single-Surface Edit (ms) | Cache Hits / Misses (Edit) | Heap Delta (MB) | Max Force Residual (N) | Max Moment Residual (N·m) | All Conservation Verified |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **10** | 40 | 20 | 160 | 20 | **12.924** | 44.639 | 1.024 | **1.772** | 19 / 1 | 8.36 | `1.455e-11` | `5.821e-11` | Yes (`100%`) |
| **100** | 400 | 200 | 1,600 | 200 | **98.879** | 106.841 | 10.126 | **12.092** | 199 / 1 | 12.97 | `1.455e-11` | `5.821e-11` | Yes (`100%`) |
| **1,000** | 4,000 | 2,000 | 16,000 | 2,000 | **946.716** | 957.678 | 159.592 | **127.094** | 1,999 / 1 | 188.39 | `1.455e-11` | `5.821e-11` | Yes (`100%`) |

### Cooperative Cancellation (`N = 1,000` surfaces, abort triggered at 25/2,000 items)

- **Cancellation Latency:** **`43.61 ms`**
- **Clean Cancellation Flag:** `cancelled: true` (`cancelledCleanly: true`)

---

## 3. Scaling & Bottleneck Analysis

1. **Strictly Linear Scaling $O(N)$:** Cold evaluation scales linearly with surface count (`12.9 ms` → `98.9 ms` → `946.7 ms`, $\approx 0.95\text{ ms}$ per surface with 2 loads = $\approx 0.47\text{ ms}$ per surface-load transfer including conservation and FEM descriptor).
2. **Incremental Cache Effectiveness:** Editing a single surface load in a 1,000-surface model achieves **`1,999/2,000` (`99.95%`)** cache hits and completes in **`127.09 ms`** (~7.5× faster than cold recomputation). Remaining warm overhead (`~105–160 ms` at 1,000 surfaces) is dominated by per-model fingerprint hashing and dependency graph assembly (`O(N)` string/map construction), which is acceptable for interactive desktop modeling and can optionally move to a Web Worker when models exceed 2,000+ surfaces.
3. **Numerical Stability Across Scale:** Maximum force residual (`1.455e-11 N`) and moment residual (`5.821e-11 N·m`) remain constant at machine precision from 10 to 1,000 surfaces (zero drift or error accumulation).
4. **Honest Limitations:** Benchmarks measure synthetic planar slab grids in Node.js V8; real browser WebGL rendering of 16,000 simultaneous derived member load arrows would require viewport LOD/filtering (supported via `caseFilter` and independent layer toggles in `useLoadTransferDisplay`).
