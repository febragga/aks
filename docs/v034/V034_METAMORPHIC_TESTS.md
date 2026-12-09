# AKS V0.3.4 — Metamorphic & Physical Invariant Verification

Metamorphic tests verify physical laws that must hold independently of any single formula implementation. All nine invariants were executed by driving AKS commands on a multi-load 3D frame and checking the resulting states and global static resultants against independent Python `3.15.2` (50-digit `Decimal`) physical transformations.

---

## 1. Metamorphic Test Matrix

| # | Physical Invariant | Transformation Applied | Expected Physical Law | Observed Error / Result | Status |
|---|---|---|---|---|---|
| 1 | **Rigid-body translation** | Translate entire model by $\mathbf{u} = [13.5, -7.25, 4.1]\,\text{m}$ | $\mathbf{F}' = \mathbf{F}$, $\mathbf{M}'_O = \mathbf{M}_O + \mathbf{u} \times \mathbf{F}$ | Force rel err: `0.0`<br>Moment rel err: `1.82e-16` | **PASS** |
| 2 | **Rigid-body rotation** | Rotate entire model around Z by $37^\circ$ (with local loads rotating with bars, global loads keeping global components) | Local-action resultant transforms by $\mathbf{F}' = R \mathbf{F}$, $\mathbf{M}' = R \mathbf{M}$; global-frame forces retain global direction | Force rel err: `1.52e-16`<br>Moment rel err: `1.84e-16` | **PASS** |
| 3 | **Oblique plane reflection (`Mirror`)** | Reflect entire model across oblique plane with unit normal $\hat{\mathbf{n}} = [1, 2, -2]/3$, $Q = I - 2\hat{\mathbf{n}}\hat{\mathbf{n}}^T$ ($\det Q = -1$) | **Polar vectors (forces):** $\mathbf{F}' = Q \mathbf{F}$<br>**Axial vectors (moments):** $\mathbf{M}' = \det(Q)\, Q \mathbf{M} = -Q \mathbf{M}$ | Polar force rel err: `2.28e-16`<br>Axial moment rel err: `2.99e-16` | **PASS** |
| 4 | **Member split — distributed & non-cut loads** | Split loaded member at parametric coordinate $s = 0.4$ (`LC1`: partial trapezoid + distributed moment) | Total force and moment resultants before and after split are conserved | Force rel err: `0.0`<br>Moment rel err: `1.69e-16` | **PASS** |
| 5 | **Member split — point load exactly at cut** | Split member directly under concentrated point load (`LC2`, $s = s_{\text{cut}}$) | Point load is assigned unambiguously to exactly one half-member (no duplication, no loss) | Force rel err: `0.0`<br>Moment rel err: `0.0` | **PASS** |
| 6 | **Undo / Redo exact reversibility** | Execute `Split` → `Undo` → `Redo` | Post-Undo JSON equals pre-Split JSON byte-for-byte; post-Redo JSON equals post-Split JSON byte-for-byte | Undo byte-identical: `true`<br>Redo byte-identical: `true` | **PASS** |
| 7 | **Linear combination superposition** | Evaluate combination $1.4\,G - 0.9\,Q$ | $\mathbf{F}_{\text{comb}} = 1.4\,\mathbf{F}_G - 0.9\,\mathbf{F}_Q$, $\mathbf{M}_{\text{comb}} = 1.4\,\mathbf{M}_G - 0.9\,\mathbf{M}_Q$ | Force rel err: `0.0`<br>Moment rel err: `1.04e-16` | **PASS** |
| 8 | **Persistence round-trip** | Serialize project to `*.aks.json` and deserialize back | Deserialized canonical state re-serializes byte-for-byte identically | Byte-identical: `true` | **PASS** |
| 9 | **Unit conversion invariance** | Author equivalent loads in `kN`, `kN/m`, `kN·m`, `tf`, `kgf`, `kip`, `plf`, `°C`, `°F` and compare SI internals | Identical internal SI storage and static resultants | Unit invariance: `true` | **PASS** |

---

## 2. Key Physics Confirmation: Polar vs Axial Vectors

A frequent defect in 3D structural preprocessors is mirroring moments with the same matrix $Q$ used for forces, which flips the physical sense of right-hand-rule couples and violates static equilibrium under reflection ($\mathbf{r}' \times \mathbf{F}' = (Q\mathbf{r}) \times (Q\mathbf{F}) = \det(Q)\, Q(\mathbf{r} \times \mathbf{F}) = -Q(\mathbf{r} \times \mathbf{F})$).

Independent verification across the oblique plane $\hat{\mathbf{n}} = [1, 2, -2]/3$ confirmed that AKS correctly applies $Q$ to forces and $-Q$ to applied moments, maintaining agreement between applied-moment reflection and $\mathbf{r}' \times \mathbf{F}'$ to `2.99e-16` relative error.
