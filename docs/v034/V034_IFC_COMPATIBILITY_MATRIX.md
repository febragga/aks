# AKS V0.3.4 — Matriz de Compatibilidade IFC (IFC2x3, IFC4 e IFC4.3)

- **Escopo:** Entidades estruturais de condições de contorno, liberações/conexões, ações, carregamentos, casos e combinações nos schemas `IFC2x3 TC1`, `IFC4 ADD2 TC1` e `IFC4.3 ADD2` (`ISO 16739-1:2024`).
- **Política inviolável:** **Nunca converter condições IFC desconhecidas ou incompletas em `free` ou `fixed`**, **nunca inventar unidades ausentes**, **sempre preservar a evidência original em `model.retained` e `provenance.references`**, e **não declarar interoperabilidade homologada** com base apenas em fixtures sintéticas.

---

## 1. Matriz de entidades e disponibilidade por schema

| Entidade IFC | IFC2x3 | IFC4 | IFC4.3 *(exp.)* | Interpretação prevista no AKS V0.3.4 |
|---|---|---|---|---|
| `IfcStructuralAnalysisModel` | Sim | Sim | Sim | **Já suportado** (agrupamento de modelo, `SharedPlacement`, `LoadedBy`, `HasResults`). |
| `IfcStructuralPointConnection` | Sim | Sim | Sim | **Já suportado** → `StructuralNode` + `AppliedCondition` (`IfcBoundaryNodeCondition`) + `ConditionCoordinateSystem` → `StructuralSupport`. |
| `IfcStructuralCurveMember` | Sim | Sim | Sim | **Já suportado** → `StructuralMember` (e `IfcStructuralCurveMemberVarying` retido). |
| `IfcRelConnectsStructuralMember` | Sim | Sim | Sim | **Evolução V0.3.4:** atualmente gera `StructuralConnection` com `conditions` e `frame`; na V0.3.4, quando `AppliedCondition` for `IfcBoundaryNodeCondition` em referencial alinhado aos eixos locais da barra (ou sem `ConditionCoordinateSystem` quando `LOCAL_COORDS`), mapear também evidência clara para `MemberRelease` ou exibir em `connections` com vínculo explícito (se `ConditionCoordinateSystem` for oblíquo aos eixos locais da barra, reter em `connections` com diagnóstico `partial-conditions` sem projetar silenciosamente!). |
| `IfcRelConnectsWithEccentricity` | Sim | Sim | Sim | **Retido com diagnóstico (`unsupported-eccentric-offset` / `unresolved-connection`):** extrair o vetor de excentricidade (`ConnectionConstraint` / `IfcConnectionPointEccentricity`) em `retained` e `endOffsetsM` quando conversível em SI, bloqueando cálculo de vão livre conforme [`V034_MATHEMATICAL_SPECIFICATION.md`](V034_MATHEMATICAL_SPECIFICATION.md#12-critérios-de-validade-de-resolvememberspanmember-startpos-endpos-tol). |
| `IfcBoundaryNodeCondition` | Sim (`LinearStiffnessX/Y/Z`, `RotationalStiffnessX/Y/Z`) | Sim (`TranslationalStiffnessX/Y/Z`, `RotationalStiffnessX/Y/Z` select `Boolean\|Measure`) | Sim (idem IFC4) | **Já suportado em `ifc-adapter.ts:27-42` + refino V0.3.4:** verificar caso negativo inválido em IFC4 (`< 0` → `unknown` + `partial-conditions`; manter `-1` como `fixed` apenas quando `legacy === true` para IFC2x3 com aviso de proveniência!). |
| `IfcBoundaryNodeConditionWarping` | Sim | Sim | Sim | Lê os 6 DOFs padrão; `WarpingStiffness` preservado em `retained` com diagnóstico `partial-conditions` (7º DOF de empenamento fora do escopo V0.3.4). |
| `IfcStructuralActivity` | Sim *(abstrata)* | Sim *(abstrata)* | Sim *(abstrata)* | Superclasse comum: fornece `AppliedLoad` e `GlobalOrLocal` (`GLOBAL_COORDS` \| `LOCAL_COORDS`). |
| `IfcStructuralAction` | Sim *(abstrata)* | Sim *(abstrata)* | Sim *(abstrata)* | Fornece `DestabilizingLoad` (se `true`, registrar aviso e marcar como não suportado p/ análise linear) e `CausedBy` (IFC2x3). |
| `IfcStructuralPointAction` | Sim | Sim | Sim | **Evolução V0.3.4:** ampliar suporte existente (`GLOBAL_COORDS` em nós) para aceitar também `LOCAL_COORDS` (quando conectado a nó com `ConditionCoordinateSystem` ou a `IfcStructuralCurveMember` com posição ao longo da barra via `IfcVertexPoint`!). |
| `IfcStructuralLinearAction` | Sim *(subtipo direto de `IfcStructuralCurveAction`? NÃO — em IFC2x3 é subtipo direto de `IfcStructuralAction`!)* | Sim *(subtipo de `IfcStructuralCurveAction`)* | Sim *(subtipo de `IfcStructuralCurveAction`)* | **Novo na V0.3.4:** carga linear sobre `IfcStructuralCurveMember` (`IfcStructuralLoadLinearForce` ou `IfcStructuralLoadTemperature`). Suportar tanto `IfcStructuralLinearAction` (IFC2x3/4/4.3) quanto `IfcStructuralCurveAction` (IFC4/4.3)! |
| `IfcStructuralCurveAction` | **Não existe em IFC2x3** | Sim (`ProjectedOrTrue`, `PredefinedType`) | Sim (`ProjectedOrTrue`, `PredefinedType`) | **Novo na V0.3.4:** `PredefinedType` (`CONST`, `LINEAR`, `POLYGONAL`, `EQUIDISTANT`, `SINUS`, `PARABOLA`, `DISCRETE`). `CONST` → uniforme; `LINEAR` (com `IfcStructuralLoadConfiguration` de 2 pontos) → trapezoidal/triangular; `SINUS`/`PARABOLA`/multi-ponto complexo → retido com `unsupported-record`. |
| `IfcStructuralLoadSingleForce` | Sim | Sim | Sim | **Já suportado** (`ForceX/Y/Z` com `FORCEUNIT`, `MomentX/Y/Z` com `TORQUEUNIT`). Tratar componentes omitidos (`$`) como `0` apenas se ao menos um componente válido existir, ou exigir verificação explícita (hoje `ifc-adapter.ts:364` exige os 3 componentes `X,Y,Z` presentes — **refinar** para permitir ex. `ForceZ = -10000` com `ForceX = $, ForceY = $`!). |
| `IfcStructuralLoadLinearForce` | Sim | Sim | Sim | **Novo na V0.3.4:** `LinearForceX/Y/Z` (`LINEARFORCEUNIT`, $\mathrm{N/m}$) e `LinearMomentX/Y/Z` (`LINEARMOMENTUNIT`, $\mathrm{N\cdot m/m}$). |
| `IfcStructuralLoadTemperature` | Sim | Sim | Sim | **Novo na V0.3.4:** `DeltaTConstant` ($\Delta T_0$), `DeltaTY` ($\Delta T_y$), `DeltaTZ` ($\Delta T_z$) em `THERMODYNAMICTEMPERATUREUNIT` usando **`convertInterval`** (ignora `siOffset = 273.15` de `DEGREE_CELSIUS`, pois são *diferenças* de temperatura!). |
| `IfcStructuralLoadConfiguration` | Sim | Sim | Sim | **Novo na V0.3.4 (parcial):** suportar configuração de 2 valores (`Values` com 2× `IfcStructuralLoadLinearForce` + `Locations`) para cargas trapezoidais/triangulares e parciais; configurações complexas (> 2 pontos ou mistas) ficam retidas com `unsupported-record`. |
| `IfcStructuralLoadCase` | **Não existe em IFC2x3** *(em IFC2x3 usa-se `IfcStructuralLoadGroup` com `PredefinedType = .LOAD_CASE.`!)* | Sim *(subtipo de `IfcStructuralLoadGroup` + `SelfWeightCoefficients`)* | Sim *(idem IFC4)* | **Evolução V0.3.4:** suportar tanto `IfcStructuralLoadCase` (IFC4/4.3, incluindo `SelfWeightCoefficients` → `SelfWeightAction` explícita!) quanto `IfcStructuralLoadGroup` com `PredefinedType = "LOAD_CASE"` (IFC2x3)! |
| `IfcStructuralLoadGroup` | Sim (`LOAD_GROUP`, `LOAD_CASE`, `LOAD_COMBINATION_GROUP`, `LOAD_COMBINATION`) | Sim (`LOAD_GROUP`, `LOAD_CASE`, `LOAD_COMBINATION`, `USERDEFINED`, `NOTDEFINED`) | Sim | **Novo na V0.3.4:** mapear `LOAD_CASE` → `LoadCase`; `LOAD_COMBINATION` → `LoadCombination` (extraindo fatores via `IfcRelAssignsToGroupByFactor` no IFC4/4.3 ou `Coefficient` no `IfcStructuralLoadGroup` do IFC2x3); grupos aninhados recursivos com detecção de ciclo (profundidade máx. 16) e aviso `ambiguous-assignment` se houver conflito. |
| `IfcRelAssignsToGroup` | Sim | Sim | Sim | **Já extraído em `extract.ts:18`.** Vincula ações → `LoadCase` e casos → `LoadGroup` (fator implícito `1.0` apenas se `IfcStructuralLoadGroup.Coefficient` ausente? Não: se for combinação sem fator explícito, registrar aviso `partial-conditions`!). |
| `IfcRelAssignsToGroupByFactor` | **Não existe em IFC2x3** | Sim (`Factor: IfcRatioMeasure`) | Sim | **Já extraído como edge `"group"` em `extract.ts:20`!** Na V0.3.4, ler explicitamente o atributo `Factor` do `IfcRelAssignsToGroupByFactor` para popular `LoadCombination.factors`. |
| `IfcRelConnectsStructuralActivity` | Sim | Sim | Sim | **Já extraído em `extract.ts:32`.** Vincula `RelatingElement` (nó/barra) ↔ `RelatedStructuralActivity` (ação). |

---

## 2. Regras críticas de interpretação IFC

1. **`GlobalOrLocal` (`GLOBAL_COORDS` vs `LOCAL_COORDS`):**
   - `GLOBAL_COORDS` → `frame: "global"`.
   - `LOCAL_COORDS` → `frame: "local"` (para barras; para nós, exige `ConditionCoordinateSystem` válido em `IfcStructuralPointConnection`, caso contrário retém com `unsupported-record`).
   - Ausente ou inválido → retém com `partial-conditions` (nunca supor global silenciosamente).
2. **`ProjectedOrTrue` (`TRUE_LENGTH` vs `PROJECTED_LENGTH`):**
   - `TRUE_LENGTH` → `lengthMetric: { kind: "true" }`.
   - `PROJECTED_LENGTH` → em IFC, `PROJECTED_LENGTH` só é fisicamente inequívoco quando `GlobalOrLocal === "GLOBAL_COORDS"` e há direção dominante única (ex.: apenas `LinearForceZ` não nulo → `projectionAxis: "global-z"`). Se múltiplos componentes globais forem simultaneamente não nulos sob `PROJECTED_LENGTH` sem direção de projeção explícita, o IFC é intrinsecamente ambíguo: **reter a entidade e emitir `warning:ambiguous-projected-load`** sem fabricar um eixo!
3. **Unidades e escala de intervalo para temperatura (`°C` vs `K` vs `°F`):**
   - Adicionar em `properties.ts` / `ifc-adapter.ts` o mapeamento completo para `FORCEUNIT`, `TORQUEUNIT`, `LINEARFORCEUNIT`, `LINEARMOMENTUNIT`, `LINEARSTIFFNESSUNIT`, `ROTATIONALSTIFFNESSUNIT`, `THERMODYNAMICTEMPERATUREUNIT`.
   - Para `IfcStructuralLoadTemperature`: utilizar **`convertInterval(value, unit)`** que multiplica por `unit.siFactor` e **ignora `unit.siOffset`** (pois $\Delta T = 20\,^\circ\mathrm{C} \equiv 20\,\mathrm{K}$, nunca $293{,}15\,\mathrm{K}$; e $\Delta T = 36\,^\circ\mathrm{F} \equiv 20\,\mathrm{K}$).
   - Se a unidade necessária não existir no `IFCUNITASSIGNMENT` do arquivo, **não** assumir `N` ou `kN`: reter a entidade e emitir `warning:missing-load-units`.
4. **Relações incompletas, grupos aninhados e valores conflitantes:**
   - Ação conectada a > 1 elemento ou > 1 caso de carga sem relação clara → `warning:ambiguous-assignment` + retenção.
   - `IfcStructuralLoadGroup` com ciclos de referência → interromper travessia com conjunto `visited`, emitir `warning:unresolved-connection`.
   - `IfcBoundaryNodeCondition` com atributo omitido (`$`) → `{ type: "unknown" }` + `warning:partial-conditions` (**jamais** converter `$` para `free` ou `fixed`).
5. **Distinção entre fixtures sintéticas e modelos BIM reais:**
   - Os testes unitários da V0.3.4 usarão fixtures STEP sintéticas (`IFC2x3`, `IFC4`, `IFC4X3_ADD2`) cobrindo cada linha da matriz acima. A documentação deve continuar registrando explicitamente que **modelos exportados por softwares comerciais (Robot, RFEM, SCIA, Tekla, Revit) ainda requerem validação dedicada com corpus real**.
