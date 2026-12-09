# AKS V0.3.3 — Phase C Fix List para o Codex

- **Origem:** Auditoria independente Phase C ([`V033_REVIEW.md`](V033_REVIEW.md), [`V033_MATHEMATICAL_VERIFICATION.md`](V033_MATHEMATICAL_VERIFICATION.md))
- **Parecer atual:** `Requires corrections`
- **Critério para aprovação da V0.3.3:** Resolução verificada de **todos os itens `High` (`FIX-M01`, `FIX-M02`)** e dos itens **`Medium` (`FIX-M03`–`FIX-M07`)** (ou registro explícito de adiamento justificado para `FIX-M05` na `V0.3.5`), acompanhados de testes automatizados de regressão e reexecução integral da bateria de verificação.

---

## Itens obrigatórios (High)

### `FIX-M01` (`REV-M01` — High) — Aplicar `section.placement?.rotationRad` em `evaluateMemberStiffness`

- **Arquivos afetados:**
  - `aks/src/lib/aks/structural/materials/member.ts` (linhas 5–34)
  - `aks/src/lib/aks/structural/query.ts` (linhas 169–176)
- **Problema:** `evaluateMemberStiffness` ignora `section.placement?.rotationRad`, divergindo da cadeia geométrica usada em `section-prism.ts:12-20` e `section-preview.tsx:29-37` (`placement.rotationRad` → reflexão → `member.sectionRotationRad`). Um perfil IFC `I` rotacionado em `90°` via `IfcParameterizedProfileDef.Position` tem $EI_y$ e $EI_z$ silenciosamente trocados.
- **Alteração requerida:**
  1. Compor a transformação de inércia exatamente na mesma ordem da extrusão 3D:
     - Primeiro rotacionar `(iy, iz, iyz)` por `placementRad = section.placement?.rotationRad ?? 0` (via `rotateSectionInertia`).
     - Em seguida aplicar reflexão opcional `occurrence.sectionReflected` invertendo o sinal de `iyz`.
     - Por fim rotacionar por `occurrence.sectionRotationRad ?? 0`.
  2. Aplicar o ângulo total efetivo (`effectiveQuarterTurn`) também na verificação de alinhamento para `GAy`/`GAz`.
  3. Validar que `placementRad` não finito invalida a rigidez (`usable = false`).
- **Teste de regressão obrigatório (`tests/material-engine.test.mjs`):**
  - Perfil `I` assimétrico (`h = 0,30 m, b = 0,15 m`) com `placement: { originM: [0, 0], rotationRad: Math.PI / 2 }` deve produzir exatamente os mesmos `eiyNm2`, `eizNm2` e `eiyzNm2` que o mesmo perfil sem `placement` e com `occurrence.sectionRotationRad = Math.PI / 2`.
  - Testar também combinação composta (`placement.rotationRad = π/6` + `sectionReflected = true` + `sectionRotationRad = π/4`) contra integração poligonal direta do contorno transformado.

---

### `FIX-M02` (`REV-M02` — High) — Corrigir classificação de categoria e evidência isotrópica na importação IFC2x3 e IFC4/IFC4.3

- **Arquivo afetado:**
  - `aks/src/lib/aks/structural/materials/ifc-material.ts` (linhas 71–85)
- **Problema:**
  - `IfcMaterial` no **IFC2x3 não possui atributo `Category`**; todo material IFC2x3 com `IfcMechanicalMaterialProperties` cai em `category: "generic"` → `constitutiveModel: "unspecified"` → `analysis.ePa = undefined`.
  - Em **IFC4 / IFC4.3**, valores comuns de exportadores BIM como `"Structural Steel"`, `"Reinforced Concrete"`, `"Aço"`, `"Concreto"`, `"Acier"`, `"Béton"` ou `$` também falham na comparação estrita `category === "steel" | "concrete"`.
- **Alteração requerida:**
  1. Ampliar a normalização de `category` em `ifc-material.ts` (usando correspondência por tokens/palavras-chave normalizadas sem acentos, preservando precedência estrita para categorias não isotrópicas):
     - **Nunca classificar como isotrópico:** madeira (`wood`, `timber`, `madeira`, `bois`, `glulam`, `clt`, `Pset_MaterialWood`), alvenaria (`masonry`, `alvenaria`, `maçonnerie`, `brick`, `block`), compósitos (`composite`, `compósito`, `IfcMaterialLayerSet`/`ConstituentSet`/`ProfileSet`).
     - **Reconhecer variantes reais:** concreto (`concrete`, `concreto`, `beton`, `Pset_MaterialConcrete`, `IfcMechanicalConcreteMaterialProperties`), aço (`steel`, `aco`, `acier`, `rebar`, `Pset_MaterialSteel`, `IfcMechanicalSteelMaterialProperties`), alumínio (`aluminum`, `aluminium`, `aluminio`).
  2. Para `IfcMaterial` simples sem categoria não-isotrópica (inclusive `Category` ausente em IFC2x3) que declare propriedades elásticas escalares explícitas via `Pset_MaterialMechanical` ou `IfcMechanicalMaterialProperties` (par elástico suficiente com unidades válidas):
     - Definir `constitutiveModel: "linear-isotropic"` (ou permitir avaliação isotrópica declarada com nota/diagnóstico informativo quando `category === "generic"` por ausência de `Category` no IFC2x3), **nunca** inferindo isotropia para madeira, alvenaria, compósitos ou materiais sem propriedades mecânicas declaradas.
- **Testes de regressão obrigatórios (`tests/ifc-material.test.mjs`):**
  - Caso `IFC-M03B`: IFC2x3 `IfcMaterial('A36 Steel')` + `IfcMechanicalMaterialProperties` ($E, G, \nu$) → `evalStatus: "valid"`, `linearIsotropicElastic: true`, $E = 200\text{ GPa}$.
  - Caso `IFC-M03D`: IFC4 `IfcMaterial('S355JR', $, 'Structural Steel')` + `Pset_MaterialMechanical` ($E, \nu$) → `category: "steel"`, `constitutiveModel: "linear-isotropic"`, `evalStatus: "valid"`.
  - Caso localizado: `Category = 'Concreto Armado'` ou `'Aço Estrutural'` com `Pset_MaterialMechanical` → classificado corretamente; `Category = 'Madeira'` ou `'Timber'` com `Pset_MaterialMechanical` → permanece **não** isotrópico (`timber` / `unspecified`, `linearIsotropicElastic: false`).

---

## Itens recomendados (Medium)

### `FIX-M03` (`REV-M03` — Medium) — Respeitar `material.appearance.colorHex` na viewport

- **Arquivo afetado:** `aks/src/features/viewer/scene/physical-sections-layer.ts` (linhas 30–35)
- **Alteração requerida:** Em `structuralMaterialColor(material, dark)`, retornar `material.appearance.colorHex` quando válido (`/^#[0-9a-f]{6}$/i`), mantendo o fallback por hash apenas quando ausente.
- **Teste obrigatório:** Teste unitário confirmando que `structuralMaterialColor({ id: "m1", appearance: { colorHex: "#123456" } }, false)` retorna `"#123456"` e que ausência de `appearance` mantém a paleta determinística.

---

### `FIX-M04` (`REV-M04` — Medium) — Suprimir ruído numérico de ponto flutuante em `EIyz` para perfis simétricos

- **Arquivos afetados:** `aks/src/lib/aks/structural/materials/member.ts` (linha 38) e/ou `aks/src/features/viewer/components/material-properties.tsx` (linha 100)
- **Alteração requerida:** Normalizar `eiyzNm2` para `0` (evitando `-0`) quando `Math.abs(eiyzNm2) <= 1e-12 * Math.max(Math.abs(eiyNm2 ?? 0), Math.abs(eizNm2 ?? 0))`. Garantir que `M1` no pórtico padrão exiba `EIyz = 0 N·m²` em vez de `-0,00000000364224 N·m²`.
- **Teste obrigatório:** Perfil `I` duplamente simétrico a `0°` e `90°` retorna `eiyzNm2 === 0` (usando `Object.is(stiffness.eiyzNm2, 0)`).

---

### `FIX-M05` (`REV-M05` — Medium) — Desacoplar atualização de cor por material da reconstrução de `sectionPrism` WebGL

- **Arquivos afetados:** `aks/src/features/viewer/scene/physical-sections-layer.ts`, `aks/src/features/viewer/scene/viewport.tsx` (linhas 862–869)
- **Alteração requerida:** Evitar descartar e retriangular geometrias `sectionPrism` quando apenas `options.materialColors` ou `material.appearance.colorHex` muda; atualizar `InstancedMesh.setColorAt` + `instanceColor.needsUpdate = true` (ou cachear `BufferGeometry` por `sectionId + revision`). *(Se o responsável optar por consolidar o incremental WebGL completo na `V0.3.5`, documentar a decisão explicitamente em `MATERIAL_BENCHMARKS.md`.)*

---

### `FIX-M06` (`REV-M06` — Medium) — Completar pares elásticos `(E, K)` e `(K, ν)`, melhorar precisão de $K$ em `(E, G)` e clarificar status em aviso de inconsistência

- **Arquivo afetado:** `aks/src/lib/aks/structural/materials/engine.ts` (linhas 26–40, 88–91, 113–118)
- **Alteração requerida:**
  1. Adicionar derivação para `(E, K)` (com guarda $0 < E < 9K$: $\nu = \frac{3K - E}{6K}$, $G = \frac{3KE}{9K - E}$ escalado) e `(K, ν)` ($E = 3K(1 - 2\nu)$, $G = \frac{3K(1 - 2\nu)}{2(1 + \nu)}$).
  2. No par `(E, G)`, calcular $K$ diretamente pela fórmula escalada $K = \frac{E \cdot G}{3(3G - E)}$ para reduzir perda de precisão próxima a $\nu \to 0{,}5^-$.
  3. Quando houver discrepância redundante na faixa de aviso (`0,5% < δ ≤ 5%`) que bloqueia `analysis`, evitar reportar `status: "incomplete"` quando todas as constantes estão preenchidas (ex.: usar `status: "invalid"` com severidade clara ou adicionar um status/mensagem explícita de inconsistência).
- **Testes obrigatórios:** Pares `(E, K)` e `(K, ν)` contra oráculo fechado ($E=210\text{ GPa}, \nu=0{,}28$), rejeição de `(E, K)` com $E \ge 9K$, e verificação de status para discrepância de `2%`.

---

### `FIX-M07` (`REV-M07` — Medium) — Expansão verificada do catálogo (normas brasileiras + categorias) e refinamentos de UX na Material Library

- **Arquivos afetados:** `catalog.ts`, `units.ts`, `material-library.tsx`, `material-properties.tsx`, `material-copy.ts`
- **Alterações requeridas:**
  1. **Catálogo (`catalog.ts`):**
     - Corrigir as citações de `ASTM A36` para referências AISC/ASTM consistentes (removendo a citação cruzada de `EN 1993-1-1` / `Bauforumstahl EPD`).
     - Expandir o catálogo com definições verificáveis de contexto brasileiro e internacional conforme a tabela da Seção 6 de [`V033_REVIEW.md`](V033_REVIEW.md):
       - Concretos `ABNT NBR 6118:2023` (`C25`, `C30`, `C40`, diferenciando claramente $E_{ci}$ nominal com agregado granito/gnaisse de $E_{cs}$ em notas).
       - Aço estrutural `ASTM A572 Gr.50 · ABNT NBR 8800:2024`.
       - Aços de armadura `CA-50` e `CA-60 · ABNT NBR 7480:2024`.
       - Alumínio `EN AW-6061-T6 / EN 1999-1-1`.
       - Referências **não isotrópicas inspecionáveis** (bloqueadas para análise isotrópica, `linearIsotropicElastic: false`): `Madeira Conífera C20 · ABNT NBR 7190-1:2022` (`constitutiveModel: "linear-orthotropic"`) e `Alvenaria Estrutural · ABNT NBR 16868-1:2020` (`constitutiveModel: "unspecified"`).
  2. **Gráfico tensão-deformação (`material-properties.tsx`):** Manter estritamente linear ($\sigma = E\varepsilon$, sem patamar plástico/ruptura), mas adicionar marcadores horizontais pontilhados de referência quando $f_y$ ou $f_c$ estiverem declarados e ajustar o domínio de deformação exibido (ex.: até $\min(2\text{‰}, 1{,}25 f_{\text{ref}}/E)$) para que o usuário visualize claramente a relação entre a reta elástica e os limites declarados.
  3. **Editor & lista responsiva (`material-library.tsx`):** Agrupar os 11 campos em 3 grupos colapsáveis/visuais (*Elasticidade*, *Massa e Térmica*, *Resistências*), aumentar a altura mínima da lista de catálogo em `768 px` / `375 px` para não cortar o 3º item, e adicionar suporte em `units.ts` para `t/m³`, `1/°C`, `ksi` e `psi` mantendo armazenamento interno estritamente em SI.

---

## Itens de baixa prioridade (Low)

### `FIX-M08` (`REV-M08` — Low) — Diagnóstico informativo quando elemento físico vinculado possui material e membro analítico não

- **Arquivo afetado:** `aks/src/lib/aks/structural/ifc-adapter.ts` + `docs/IFC_MATERIAL_INTERPRETATION.md`
- **Alteração requerida:** Documentar explicitamente que `IfcRelAssociatesMaterial` em `IfcBeam`/`IfcBeamType` vinculado por `IfcRelAssignsToProduct` não é inferido silenciosamente no `IfcStructuralCurveMember`, e emitir um diagnóstico `info` quando o elemento físico associado possuir material declarado enquanto o analítico permanecer sem material.

### `FIX-M09` (`REV-M09` — Low) — Restringir `category` e `constitutiveModel` a enums fechados na desserialização JSON

- **Arquivo afetado:** `aks/src/lib/aks/structural/serialization.ts` (linha 147)
- **Alteração requerida:** Trocar `category: optional(string)` e `constitutiveModel: optional(string)` por `optional(choices(...))` alinhados aos tipos de `materials/types.ts`.

---

## Comandos de verificação após aplicar a Fix List

```powershell
cd C:\Site-AKS\aks
npm run lint
npm run typecheck
npm test
npm run test:ifc-reference
npm run build
npm run test:materials:browser
npm run test:roadmap:browser
npm run test:aks
npm run test:sections:browser
npm run test:custom-sections:browser
$env:GEOGEN_STATIC_EXPORT="1"; npm run build
$env:AKS_TEST_STATIC="1"; npm run test:materials:browser; npm run test:roadmap:browser
```
