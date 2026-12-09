# AKS V0.3.4 — Contrato Consolidado de Dados de Cargas, Apoios e Liberações

- **Substitui / Consolida:** [`V034_LOADS_DATA_CONTRACT_DRAFT.md`](V034_LOADS_DATA_CONTRACT_DRAFT.md)
- **Compatibilidade de schema:** Evolução **estritamente aditiva e retrocompatível** sobre `schemaVersion: 1` de `StructuralProject` em [`aks/src/lib/aks/structural/model.ts`](../../aks/src/lib/aks/structural/model.ts). Todo arquivo `*.aks.json` das versões `V0.2.0`–`V0.3.3` deve continuar abrindo sem erro nem migração destrutiva.
- **Unidades internas:** Exclusivamente **SI** (`m`, `N`, `N·m`, `N/m`, `N·m/m`, `N/m` rigidez translacional, `N·m/rad` rigidez rotacional, `m/s²`, `K`, `rad`).

---

## 1. Graus de Liberdade (`DegreeOfFreedom` e `DofCondition`)

Preserva integralmente os identificadores já presentes em `model.ts:217-220` e `ifc-adapter.ts:26-42`:

```typescript
export type DegreeOfFreedom = "tx" | "ty" | "tz" | "rx" | "ry" | "rz";

export type DofCondition =
  | { readonly type: "free" }
  | { readonly type: "fixed" }
  | { readonly type: "unknown" } // Obrigatório para preservar condições IFC ausentes/inconversíveis
  | { readonly type: "spring"; readonly stiffness: number }; // > 0 e finito (N/m para tx..tz; N·m/rad para rx..rz)

export type DofConditions = Readonly<Partial<Record<DegreeOfFreedom, DofCondition>>>;
```

**Regras invariantes:**
- `stiffness` em `{ type: "spring" }` deve ser finito e estritamente `> 0`. Nunca aceitar `0` (usar `"free"`), negativo ou `Infinity` (usar `"fixed"`).
- Nunca converter `"unknown"` silenciosamente para `"free"` ou `"fixed"` na importação ou serialização.
- Rótulos na UI exibem notação de engenharia clara (`Ux/Uy/Uz`, `Rx/Ry/Rz` para apoios; `Fx/Fy/Fz`, `Mx/My/Mz` para liberações), mantendo a chave interna `tx..rz` estável no JSON.

---

## 2. Apoios Nodais (`StructuralSupport`)

Evolui de forma retrocompatível sobre `model.ts:231-235`:

```typescript
export type SupportPreset =
  | "fixed"    // tx, ty, tz, rx, ry, rz = fixed
  | "pinned"   // tx, ty, tz = fixed; rx, ry, rz = free (apoio articulado 3D — NÃO confundir com rótula de barra!)
  | "roller-x" // ty, tz = fixed; tx, rx, ry, rz = free (livre em X, restrito em Y e Z) — ou roller-planar explícito!
  | "roller-y" // tx, tz = fixed; ty, rx, ry, rz = free
  | "roller-z" // tx, ty = fixed; tz, rx, ry, rz = free
  | "roller-normal-z" // tz = fixed; tx, ty, rx, ry, rz = free (apoio móvel clássico sobre plano horizontal XY)
  | "elastic"  // ao menos um DOF com type: "spring"
  | "oriented" // possui frame customizado ortonormal dextrógiro
  | "custom";

export interface StructuralSupport extends Entity {
  readonly target: { readonly kind: "node" | "member" | "surface"; readonly id: string };
  readonly preset?: SupportPreset;
  /** Ausente = referencial global Z-up. Presente = referencial ortonormal dextrógiro (apoio inclinado). */
  readonly frame?: Frame;
  readonly conditions: DofConditions;
  readonly notes?: string;
}
```

**Política de presets e unicidade:**
- **Apoios na V0.3.4 atuam em `target.kind === "node"`** (`member`/`surface` permanecem no tipo para retrocompatibilidade/futuro `V0.7.0`, retidos como `unsupported` se vierem de IFC).
- **Todo preset `roller-*` declara explicitamente quais direções restringe** (nunca um "roller" ambíguo sem eixos!): por exemplo, em um pórtico plano XZ ou 3D sobre fundação horizontal, `roller-normal-z` restringe apenas `tz` (e opcionalmente `ty` em pórtico plano como `custom`), enquanto `roller-x` permite deslizamento apenas ao longo de `x` (restringe `ty, tz`). Na UI, o preset sempre mostra explicitamente os 6 badges de DOF antes de confirmar.
- **Unicidade por nó:** No máximo um `StructuralSupport` por `nodeId` em um `StructuralModel`. Atribuir apoio a um nó já apoiado **substitui** explicitamente o apoio existente via comando transacional (`set-support`), registrando o estado anterior no `StructuralChangeSet` (Undo restaura exatamente o apoio anterior).
- **Entidades reservadas (NÃO misturadas em `StructuralSupport`):** `KinematicConstraint` (vínculos multiponto, diafragmas rígidos, `equalDOF`) e deslocamentos prescritos ativos (`PrescribedDisplacement` em `V0.5.0`) são mantidos fora de `StructuralSupport`.

---

## 3. Liberações de Extremidade de Barra (`MemberRelease`)

Evolui de forma retrocompatível sobre `model.ts:236-240`:

```typescript
export type ReleasePreset =
  | "pinned-bending" // ry, rz = free; tx, ty, tz, rx = fixed (rótula de flexão biaxial, mantém torção e cortante)
  | "pinned-ry"      // ry = free (rótula em torno do eixo local y)
  | "pinned-rz"      // rz = free (rótula em torno do eixo local z)
  | "axial-slider"   // tx = free (deslizante axial local)
  | "torsion-free"   // rx = free (liberação à torção — atenção a mecanismo se liberada em ambas as extremidades!)
  | "partial-spring" // ao menos um DOF com type: "spring" (ligação semirrígida)
  | "custom";

export interface MemberRelease extends Entity {
  readonly memberId: string;
  readonly end: "start" | "end";
  readonly preset?: ReleasePreset;
  /**
   * SEMPRE expressas no referencial local da barra (memberGeometry: x, y, z).
   * - fixed = ligação rígida (padrão implícito para DOFs omitidos)
   * - free = grau liberado (força/momento interno nulo na extremidade)
   * - spring = rigidez elástica parcial positiva (N/m ou N·m/rad)
   * - unknown = condição IFC não interpretada (bloqueia avaliação)
   */
  readonly conditions: DofConditions;
  readonly notes?: string;
}
```

**Regras de unicidade e separação:**
- No máximo um `MemberRelease` por par `(memberId, end)`.
- `MemberRelease` **nunca** é armazenado em `model.supports`, e `StructuralConnection` (importado de `IfcRelConnectsStructuralMember`) continua preservando evidência IFC declarada com mapeamento explícito/auditável quando aplicável (ver [`V034_IFC_COMPATIBILITY_MATRIX.md`](V034_IFC_COMPATIBILITY_MATRIX.md)).

---

## 4. Casos de Carga (`LoadCase`) e Combinações (`LoadCombination`)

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

export interface LoadCase extends Entity {
  readonly category?: LoadCaseCategory;
  readonly description?: string;
}

export type CombinationLimitState = "uls" | "sls" | "custom";

export interface LoadCombinationFactor {
  readonly caseId: string;
  readonly factor: number; // finito; pode ser positivo, negativo ou zero
}

export interface LoadCombination extends Entity {
  readonly limitState?: CombinationLimitState; // metadado apenas — NÃO implica conformidade normativa!
  readonly method?: "linear-superposition";    // único método suportado na V0.3.4
  readonly factors: readonly LoadCombinationFactor[];
  readonly notes?: string;
}
```

---

## 5. Ações e Cargas (`StructuralLoad`) — União Discriminada Extensível

Evolui sobre `model.ts:245-256` preservando retrocompatibilidade com registros `V0.2.0` (`point`, `line`, `surface`, `temperature`, `displacement`, `self-weight`):

```typescript
export type MemberSpanBasis = "clear-span" | "centerline";
export type MemberPositionBasis = "relative" | "absolute-m";

/** Métrica de comprimento desacoplada do referencial de componentes (frame). */
export type LoadLengthMetric =
  | { readonly kind: "true" }
  | { readonly kind: "projected"; readonly projectionAxis: "global-x" | "global-y" | "global-z" | Vector };

export type StructuralLoadAction =
  // 1 & 2. Nodal force / Nodal moment (target.kind === "node") & Member point force / moment (target.kind === "member")
  | {
      readonly type: "point";
      readonly forceN?: Vector;
      readonly momentNm?: Vector;
      /** Para target.kind === "member": posição ao longo da barra (padrão legacy V0.2: absoluto em m se positionBasis omitido). */
      readonly position?: number;
      readonly positionM?: number; // retrocompatibilidade V0.2
      readonly positionBasis?: MemberPositionBasis;
      readonly spanBasis?: MemberSpanBasis;
    }
  // 3 & 4. Member distributed force / moment (uniforme, triangular, trapezoidal, parcial)
  | {
      readonly type: "line";
      readonly forceNPerM?: Vector;       // vetor inicial de força distribuída (N/m)
      readonly endForceNPerM?: Vector;    // se omitido = uniforme (= forceNPerM)
      readonly momentNmPerM?: Vector;     // vetor inicial de momento distribuído (N·m/m)
      readonly endMomentNmPerM?: Vector;  // se omitido = uniforme (= momentNmPerM)
      readonly startPosition?: number;    // padrão 0
      readonly endPosition?: number;      // padrão 1 (relative) ou L (absolute-m)
      readonly positionBasis?: MemberPositionBasis; // padrão "relative"
      readonly spanBasis?: MemberSpanBasis;         // padrão "clear-span"
      readonly lengthMetric?: LoadLengthMetric;     // padrão { kind: "true" }
    }
  // 5. Member thermal load (uniforme + gradientes através da seção)
  | {
      readonly type: "temperature";
      readonly changeK: number; // ΔT0 uniforme (K)
      readonly gradientBasis?: "face-delta-k" | "gradient-k-per-m";
      readonly deltaY?: number; // ΔTy (K) entre faces +y/-y ou gradiente (K/m)
      readonly deltaZ?: number; // ΔTz (K) entre faces +z/-z ou gradiente (K/m)
      readonly spanBasis?: MemberSpanBasis;
    }
  // 6. Self-weight action (declarativa — nunca materializa milhares de cargas estáticas!)
  | {
      readonly type: "self-weight";
      readonly accelerationMS2: Vector; // padrão [0, 0, -9.80665] em Z-up
      readonly factor?: number;         // padrão 1.0 (multiplicador adimensional finito)
      readonly spanBasis?: MemberSpanBasis; // padrão "clear-span"
      readonly scope?: { readonly mode: "all-members" } | { readonly mode: "members"; readonly memberIds: readonly string[] };
    }
  // Reservados / IFC-retidos (não editáveis na V0.3.4; suporte de cálculo futuro)
  | { readonly type: "surface"; readonly pressurePa: Vector; readonly regionM?: readonly Vector[] }
  | { readonly type: "displacement"; readonly translationM?: Vector; readonly rotationRad?: Vector };

export interface StructuralLoad extends Entity {
  readonly caseId?: string; // obrigatório na criação manual V0.3.4; opcional apenas p/ IFC sem LoadCase declarado
  readonly target: { readonly kind: "node" | "member" | "surface" | "model"; readonly id: string };
  /** Base de expressão dos componentes vetoriais — separada de lengthMetric! */
  readonly frame: "global" | "local" | Frame;
  readonly action: StructuralLoadAction;
  readonly notes?: string;
}
```

> **Nota sobre `target.kind === "model"` para `self-weight`:** A ação `self-weight` aplica-se ao modelo (`target: { kind: "model", id: model.id }`) com escopo explícito (`scope.mode: "all-members" | "members"`), mantendo retrocompatibilidade com a ação `{ type: "self-weight", accelerationMS2 }` já prevista em `model.ts:255`!

---

## 6. Registros Derivados em Memória (Peso Próprio & Resultantes)

Nunca persistidos em `*.aks.json`; recalculados sob demanda com memoização via `WeakMap` em `query.ts`:

```typescript
export interface DerivedMemberSelfWeight {
  readonly id: string; // determinístico: `derived:sw:${actionId}:${memberId}`
  readonly sourceActionId: string;
  readonly caseId?: string;
  readonly memberId: string;
  readonly materialId: string;
  readonly sectionId: string;
  readonly spanBasis: MemberSpanBasis;
  readonly effectiveLengthM: number;
  readonly areaM2: number;
  readonly densityKgM3: number;
  readonly qGlobalNPerM: Vector; // ρ * A * g * factor
  readonly totalForceGlobalN: Vector; // qGlobalNPerM * effectiveLengthM
}

export interface LoadCaseStaticsSummary {
  readonly caseId: string;
  readonly totalForceGlobalN: Vector;
  readonly totalMomentAboutOriginGlobalNm: Vector; // em torno de [0, 0, 0] global (para checagem de equilíbrio na V0.6.0!)
  readonly loadCount: number;
  readonly derivedSelfWeightCount: number;
  readonly blockedLoadIds: readonly string[]; // cargas com erro/offset inválido/material incompleto
}
```

---

## 7. Extensão Obrigatória de `StructuralChangeSet` (`transactions.ts`)

Para garantir Undo/Redo atômico e determinístico sem perda de IDs ou ordenação:
- Adicionar em `StructuralChangeSet`:
  - `supportsAdded`, `supportsRemoved` *(já existe `supportsUpdated`)*
  - `releasesAdded`, `releasesRemoved` *(já existe `releasesUpdated`)*
  - `loadCasesAdded`, `loadCasesRemoved`, `loadCasesUpdated`
  - `loadsAdded`, `loadsRemoved` *(já existe `loadsUpdated`)*
  - `combinationsAdded`, `combinationsRemoved`, `combinationsUpdated`
- Atualizar `isEmptyChangeSet`, `invertChangeSet`, `applyModelChangeSet` e `computeModelChangeSet` para todas essas coleções.

## 8. Complementos registrados na Phase B

- `LoadCase.category` continua aceitando as categorias IFC históricas como texto. A autoria apresenta categorias finitas e localizadas. `unavailableActions` conserva referências de ações IFC que pertencem ao caso e não puderam ser interpretadas.
- `StructuralLoad.declared` conserva valores e unidades de origem. `sourceActionId` rastreia ações repartidas e duplicadas. Os fatores de combinação podem citar a relação IFC de origem.
- `StructuralMember.unresolvedEndOffsets` sinaliza conexão excêntrica sem interpretação verificável para vão livre.
- O ponto legado usa o eixo entre nós por padrão. Ações distribuídas, térmicas e peso próprio novos usam vão livre por padrão. A importação informa explicitamente a base que conseguiu verificar.
- Momentos distribuídos usam comprimento real. Projetar uma ação que inclui um binário distribuído gera diagnóstico. Uma configuração IFC de dois pontos pertence a IFC4 e posteriores. A configuração com componentes omitidos de uma tupla fica retida quando seu valor está indeterminado.
