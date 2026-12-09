# AKS V0.3.4 — Loads & Supports: Draft do Contrato de Dados

> [!NOTE]
> **Substituído pela versão consolidada:** Consulte [`V034_LOADS_DATA_CONTRACT.md`](V034_LOADS_DATA_CONTRACT.md) como fonte de verdade para a implementação na Phase B. A versão consolidada corrige a compatibilidade estrita com `schemaVersion: 1` de `model.ts` (preservando `tx..rz` e `{ type: "unknown" }`), desacopla `lengthMetric` de `frame` e especifica a extensão completa de `StructuralChangeSet` em `transactions.ts`.

- **Status:** Rascunho arquitetônico preliminar (Phase C da `V0.3.3`) — consolidado na Phase A da `V0.3.4`.
- **Compatibilidade de schema:** Projetado para evolução retrocompatível (aditiva) do `schemaVersion: 1` de `StructuralProject` (`aks/src/lib/aks/structural/model.ts`), preservando integralmente projetos salvos nas versões `V0.2.0`–`V0.3.3`.
- **Unidades internas:** Exclusivamente SI (`m`, `N`, `N·m`, `N/m`, `N·m/m`, `N/m` rigidez translacional, `N·m/rad` rigidez rotacional, `m/s²`, `K`).

---

## 1. Condições de Grau de Liberdade (6 DOFs)

```typescript
export type DofName = "ux" | "uy" | "uz" | "rx" | "ry" | "rz";

export type SupportDofCondition =
  | { readonly kind: "free" }
  | { readonly kind: "fixed" }
  | { readonly kind: "spring"; readonly stiffnessSI: number }; // N/m (ux,uy,uz) ou N·m/rad (rx,ry,rz), estritamente > 0

export type ReleaseDofCondition =
  | { readonly kind: "rigid" }
  | { readonly kind: "released" }
  | { readonly kind: "partial-spring"; readonly stiffnessSI: number }; // N/m ou N·m/rad, estritamente > 0
```

> **Invariantes:**
> - `stiffnessSI` em molas deve ser finito e estritamente positivo (`> 0`). Rigidez `0` não é permitida (usar `free` ou `released`); rigidez `Infinity` não é permitida (usar `fixed` ou `rigid`).
> - Condições unilaterais (`compression-only`, `tension-only`, `gap`) **não** entram neste union na `V0.3.4` para evitar declarar suporte não linear antes de um solver não linear existir.

---

## 2. Apoios Nodais (`StructuralSupport`)

Evolui sobre o contrato base já existente em `model.ts` (`supports: readonly StructuralSupport[]`):

```typescript
export type SupportPreset = "fixed" | "pinned" | "roller-x" | "roller-y" | "roller-z" | "elastic" | "custom";

export interface StructuralSupport extends StructuralEntity {
  readonly nodeId: string;
  readonly preset?: SupportPreset;
  /** "global" ou referencial ortonormal dextrógiro explícito (apoio inclinado). */
  readonly frame: "global" | OrthonormalFrame3D;
  readonly conditions: Readonly<Record<DofName, SupportDofCondition>>;
  /** Prescrições de deslocamento futuro (reservado para V0.5.0; não ativado na V0.3.4). */
  readonly notes?: string;
}
```

- **Regra de unicidade:** No máximo um `StructuralSupport` por `nodeId` em um mesmo `StructuralModel` (edições substituem ou mesclam explicitamente via comando transacional, evitando sobreposição silenciosa de apoios no mesmo nó).

---

## 3. Liberações de Extremidade de Barra (`MemberEndRelease`)

Evolui sobre `model.releases`:

```typescript
export type MemberEnd = "start" | "end";
export type ReleasePreset = "pinned-bending" | "pinned-my" | "pinned-mz" | "axial-slider" | "torsion-free" | "custom";

export interface MemberEndRelease extends StructuralEntity {
  readonly memberId: string;
  readonly end: MemberEnd;
  readonly preset?: ReleasePreset;
  /** Sempre no referencial local da barra (x axial, y/z transversais). */
  readonly conditions: {
    readonly fx: ReleaseDofCondition;
    readonly fy: ReleaseDofCondition;
    readonly fz: ReleaseDofCondition;
    readonly mx: ReleaseDofCondition;
    readonly my: ReleaseDofCondition;
    readonly mz: ReleaseDofCondition;
  };
}
```

- **Regra de unicidade:** No máximo um `MemberEndRelease` por par `(memberId, end)`.

---

## 4. Casos de Carga (`StructuralLoadCase`) e Combinações (`StructuralLoadCombination`)

```typescript
export type LoadCaseCategory =
  | "self-weight"
  | "dead"
  | "live"
  | "wind"
  | "snow"
  | "thermal"
  | "seismic"
  | "other";

export interface StructuralLoadCase extends StructuralEntity {
  readonly category: LoadCaseCategory;
  readonly description?: string;
}

export type CombinationLimitState = "uls" | "sls" | "custom";

export interface LoadCombinationFactor {
  readonly caseId: string;
  readonly factor: number; // finito; pode ser negativo (ex.: reversão de vento)
}

export interface StructuralLoadCombination extends StructuralEntity {
  readonly limitState: CombinationLimitState;
  /** Apenas "linear-superposition" é suportada enquanto o solver for linear elástico. */
  readonly method: "linear-superposition";
  readonly factors: readonly LoadCombinationFactor[];
  readonly standardNote?: string;
}
```

---

## 5. Ações e Cargas (`StructuralLoad`)

União discriminada cobrindo todos os carregamentos da `V0.3.4`:

```typescript
export type LoadCoordinateFrame = "global" | "global-projected" | "local" | OrthonormalFrame3D;
export type MemberSpanBasis = "clear-span" | "centerline";
export type MemberPositionBasis = "relative" | "absolute-m";

export interface LoadBase extends StructuralEntity {
  readonly caseId: string;
  readonly notes?: string;
}

export interface NodalForceLoad extends LoadBase {
  readonly kind: "nodal-force";
  readonly nodeId: string;
  readonly frame: "global" | OrthonormalFrame3D;
  readonly forceN: readonly [number, number, number];
}

export interface NodalMomentLoad extends LoadBase {
  readonly kind: "nodal-moment";
  readonly nodeId: string;
  readonly frame: "global" | OrthonormalFrame3D;
  readonly momentNm: readonly [number, number, number];
}

export interface MemberPointLoad extends LoadBase {
  readonly kind: "member-point-force" | "member-point-moment";
  readonly memberId: string;
  readonly frame: "global" | "local" | OrthonormalFrame3D;
  readonly spanBasis: MemberSpanBasis;
  readonly positionBasis: MemberPositionBasis;
  /** Em [0, 1] se relative, ou [0, L_eff] se absolute-m. */
  readonly position: number;
  readonly vectorSI: readonly [number, number, number]; // N ou N·m
}

export interface MemberDistributedLoad extends LoadBase {
  readonly kind: "member-distributed-force" | "member-distributed-moment";
  readonly memberId: string;
  readonly frame: LoadCoordinateFrame;
  readonly spanBasis: MemberSpanBasis;
  readonly positionBasis: MemberPositionBasis;
  /** Uniforme quando startVectorSI === endVectorSI; trapezoidal/triangular caso contrário. */
  readonly startPosition: number;
  readonly endPosition: number;
  readonly startVectorSI: readonly [number, number, number]; // N/m ou N·m/m
  readonly endVectorSI: readonly [number, number, number];   // N/m ou N·m/m
}

export interface MemberThermalLoad extends LoadBase {
  readonly kind: "member-thermal";
  readonly memberId: string;
  readonly spanBasis: MemberSpanBasis;
  /** Variação axial uniforme ΔT0 em K (positiva = aquecimento/expansão). */
  readonly uniformDeltaK: number;
  /** Diferença térmica entre faces extremas +y e -y (K) ou gradiente (K/m). */
  readonly gradientBasis: "face-delta-k" | "gradient-k-per-m";
  readonly deltaY?: number;
  readonly deltaZ?: number;
}

export interface SelfWeightAction extends LoadBase {
  readonly kind: "self-weight";
  /** Vetor gravidade explícito em m/s² (padrão [0, 0, -9.80665]). */
  readonly gravityMS2: readonly [number, number, number];
  /** Fator multiplicador adimensional (padrão 1.0). */
  readonly factor: number;
  readonly spanBasis: MemberSpanBasis;
  readonly scope: { readonly mode: "all-members" } | { readonly mode: "members"; readonly memberIds: readonly string[] };
}

export type StructuralLoad =
  | NodalForceLoad
  | NodalMomentLoad
  | MemberPointLoad
  | MemberDistributedLoad
  | MemberThermalLoad
  | SelfWeightAction;
```

---

## 6. Registros Derivados de Peso Próprio (em memória, não persistidos)

```typescript
export interface DerivedSelfWeightLoad {
  /** ID determinístico: `derived:sw:${actionId}:${memberId}` */
  readonly id: string;
  readonly sourceActionId: string;
  readonly caseId: string;
  readonly memberId: string;
  readonly materialId: string;
  readonly sectionId: string;
  readonly spanBasis: MemberSpanBasis;
  readonly effectiveLengthM: number;
  readonly areaM2: number;
  readonly densityKgM3: number;
  /** Carga linear resultante em N/m no referencial global Z-up. */
  readonly distributedForceGlobalNm: readonly [number, number, number];
  /** Peso total resultante sobre a barra em N. */
  readonly totalForceGlobalN: readonly [number, number, number];
}
```

---

## 7. Comandos Transacionais Previstos para `commands.ts`

Todos integrados ao `StructuralChangeSet` e à pilha Undo/Redo existente:
- `set-support`, `remove-support`
- `set-member-release`, `remove-member-release`
- `create-load-case`, `update-load-case`, `delete-load-case` *(protegido contra exclusão se referenciado por cargas/combinações, ou exclusão em cascata explícita confirmada)*
- `create-load`, `update-load`, `delete-load`
- `create-self-weight`, `update-self-weight`, `delete-self-weight`
- `create-load-combination`, `update-load-combination`, `delete-load-combination`

---

## 8. Diagnósticos Preliminares da V0.3.4

| Código | Severidade | Gatilho |
|---|---|---|
| `duplicate-self-weight-in-case` | `error` | Duas ações `self-weight` no mesmo `LoadCase` cobrem a mesma barra |
| `duplicate-self-weight-in-combination` | `warning` | Uma `LoadCombination` combina casos distintos cujo peso próprio incide sobre a mesma barra |
| `incomplete-self-weight` | `warning` | Barra no escopo de `self-weight` sem `section.calculated.area` ou `material.readiness.selfWeight` válidos |
| `thermal-missing-alpha` | `warning` | `member-thermal` aplicado a barra cujo material não declara `thermalExpansionPerK` |
| `thermal-missing-section-depth` | `warning` | Gradiente térmico em `face-delta-k` aplicado a barra sem seção geométrica válida |
| `load-position-out-of-span` | `error` | Posição absoluta ou intervalo `[a, b]` inválido para `L_eff` da barra (ex.: após mover um nó) |
| `invalid-offset-clear-span` | `error` | `endOffsetsM` produz `L_eff <= 0` ou inversão da direção da barra |
| `overlapping-dead-load-hint` | `info` | Barra possui peso próprio automático e carga distribuída manual `dead` no mesmo caso |
| `local-release-mechanism-hint` | `warning` | Todas as barras incidentes a um nó liberam o mesmo DOF rotacional/translacional sem apoio nesse DOF |
