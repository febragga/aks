# AKS V0.3.3 — Phase C Independent Technical Review

- **Data:** 2026-12-09
- **Escopo revisado:** `AKS V0.3.3 — Material Engine` (Phase B por Codex, pacote `aks@0.3.3`)
- **Branch / Base auditada:** `feat/material-engine` (working tree local sobre `d7b4826b8642d43c427d45fc22336dc5e868b271`)
- **Auditor:** Gemini (revisão técnica independente Phase C)
- **Parecer (Verdict):** **`Requires corrections`**

> **Declaração de escopo e integridade:** Esta auditoria verifica a implementação computacional, semântica IFC, desempenho, interface e acessibilidade da V0.3.3 — Material Engine no estado efetivamente presente em `C:/Site-AKS`. O AKS **não é homologado para dimensionamento ou análise estrutural profissional**, nem para interoperabilidade BIM certificada (as validações semânticas de materiais IFC desta revisão basearam-se em fixtures STEP sintéticas + 5 amostras buildingSMART cujo oráculo IfcOpenShell 0.8.5 valida geometria e inventário, não propriedades mecânicas).

---

## 1. Resumo executivo e parecer

A implementação Phase B construiu uma fundação limpa, enxuta e bem estruturada para o domínio de materiais (`aks/src/lib/aks/structural/materials/`), preservando `schemaVersion: 1`, mantendo `StructuralProject` como fonte única de verdade, protegendo propriedades ausentes contra conversão silenciosa em zero, implementando cache via `WeakMap` corretamente invalidado por edições imutáveis com Undo/Redo, e mantendo `146/146` testes unitários, `5/5` amostras buildingSMART (`test:ifc-reference`), builds normal/estático e 7 suítes Playwright + Axe com `0` violações.

Entretanto, a verificação independente com oráculos matemáticos externos, o corpus semântico/mecânico de 13 casos IFC e a inspeção de cena/UI identificaram **2 defeitos de severidade High**, **5 defeitos de severidade Medium** e **2 achados de severidade Low**:

| Severidade | Quantidade | Identificadores |
|---|---:|---|
| **Critical** | 0 | — |
| **High** | 2 | `REV-M01`, `REV-M02` |
| **Medium** | 5 | `REV-M03`, `REV-M04`, `REV-M05`, `REV-M06`, `REV-M07` |
| **Low** | 2 | `REV-M08`, `REV-M09` |
| **Information** | 2 | `INFO-M01`, `INFO-M02` |

Os dois defeitos **High** impedem a aprovação imediata da V0.3.3:
1. **`REV-M01` (High):** `evaluateMemberStiffness` ignora silenciosamente `section.placement?.rotationRad` (oriundo de `IfcParameterizedProfileDef.Position`), trocando $EI_y \leftrightarrow EI_z$ (erro de ~13× num perfil I rotacionado em 90°) em divergência com o prisma 3D e o preview 2D, sem emitir qualquer diagnóstico.
2. **`REV-M02` (High):** `interpretIfcMaterial` exige correspondência exata em minúsculas de `IfcMaterial.Category` (`"steel"`, `"concrete"`, `"aluminum"`) para inferir `constitutiveModel: "linear-isotropic"`. Como o schema **IFC2x3 não possui o atributo `Category` em `IfcMaterial`**, **100% dos materiais IFC2x3 com `IfcMechanicalMaterialProperties` (mesmo com $E, G, \nu$ explícitos)** são rebaixados a `unspecified` com `analysis.ePa = undefined`; o mesmo ocorre em arquivos **IFC4/IFC4.3 reais** que usam categorias descritivas ou localizadas (`"Structural Steel"`, `"Reinforced Concrete"`, `"Aço"`, `"Concreto"`) ou `$`.

**Veredito:** **`Requires corrections`** — aplicar as correções detalhadas em [`V033_FIX_LIST.md`](V033_FIX_LIST.md) (obrigatórias `REV-M01` e `REV-M02`, fortemente recomendadas `REV-M03`–`REV-M07`) antes de promover `V0.3.3` a aprovada e iniciar a implementação da `V0.3.4 — Loads & Supports`.

---

## 2. Reprodução independente das verificações da Phase B

Todas as declarações do relatório da Phase B foram reexecutadas de forma independente em `C:/Site-AKS/aks` com diretórios de evidência isolados (`AKS_CAPTURE=0` e `AKS_TEST_EVIDENCE` em diretório scratch, preservando intactos os arquivos em `docs/v033/evidence/`):

| Verificação | Comando executado | Resultado observado | Observações |
|---|---|---|---|
| Lint | `npm run lint` | **PASS** (exit 0) | 0 erros, 0 avisos |
| TypeScript | `npm run typecheck` | **PASS** (exit 0) | 0 erros (`tsc --noEmit`) |
| Testes unitários | `npm test` | **PASS** (`146/146`, `1.565 s`) | Confirma 146 testes (0 falhas, 0 pulados) |
| Corpus IFC independente | `npm run test:ifc-reference` | **PASS** (`5/5` amostras) | IfcOpenShell 0.8.5 oracle (`mismatches: []`); valida geometria/inventário, não mecânica de materiais |
| Build Next.js normal | `npm run build` | **PASS** (exit 0) | Next.js 16.4.6 Turbopack, 8 rotas estáticas |
| Build exportação estática | `GEOGEN_STATIC_EXPORT=1 npm run build` | **PASS** (exit 0) | 8 rotas estáticas exportadas |
| Playwright + Axe: Material Library (normal) | `npm run test:materials:browser` | **PASS** (exit 0) | 0 erros de console/página, 0 violações Axe |
| Playwright + Axe: Material Library (estático) | `AKS_TEST_STATIC=1 npm run test:materials:browser` | **PASS** (exit 0) | 0 erros, 0 violações Axe |
| Playwright + Axe: Roadmap UI (normal & estático) | `npm run test:roadmap:browser` (normal + `AKS_TEST_STATIC=1`) | **PASS** (exit 0) | 19 marcos, PT-BR/EN/FR, `#roadmap`, 0 violações Axe |
| Regressões Playwright + Axe | `test:aks`, `test:sections:browser`, `test:custom-sections:browser` | **PASS** (exit 0) | 0 erros, 0 violações Axe, 0 px overflow mobile |
| Sondas matemáticas + 13 casos IFC | `node --experimental-strip-types scratch/v033-audit-probes.mjs` | **2 High + 5 Medium detectados** | Ver detalhes na Seção 3 e em [`V033_MATHEMATICAL_VERIFICATION.md`](V033_MATHEMATICAL_VERIFICATION.md) |

---

## 3. Catálogo de problemas encontrados

### `REV-M01` — [High] `evaluateMemberStiffness` ignora `section.placement?.rotationRad` de perfis IFC rotacionados

- **Arquivo e linhas:** [`aks/src/lib/aks/structural/materials/member.ts`](../../aks/src/lib/aks/structural/materials/member.ts#L5-L14), [`aks/src/lib/aks/structural/query.ts`](../../aks/src/lib/aks/structural/query.ts#L169-L176)
- **Comportamento observado:** `evaluateMemberStiffness` rotaciona os momentos de inércia $(I_y, I_z, I_{yz})$ usando exclusivamente `occurrence.sectionRotationRad` (e inverte o sinal de $I_{yz}$ quando `occurrence.sectionReflected` é verdadeiro). O ângulo intrínseco do perfil `section.placement?.rotationRad` (populado por `interpretIfcProfile` a partir de `IfcParameterizedProfileDef.Position`) é completamente ignorado.
- **Comportamento esperado:** A rigidez à flexão $(EI_y, EI_z, EI_{yz})$ e o mapeamento de áreas de cisalhamento $(GA_y, GA_z)$ devem aplicar exatamente a mesma cadeia de transformações geométricas usada na extrusão 3D ([`section-prism.ts`](../../aks/src/lib/aks/structural/sections/section-prism.ts#L12-L20)) e no preview 2D ([`section-preview.tsx`](../../aks/src/features/viewer/components/section-preview.tsx#L29-L37)): rotação intrínseca `section.placement?.rotationRad` → reflexão opcional (`sectionReflected`) → rotação de ocorrência (`member.sectionRotationRad`).
- **Evidência empírica:** Em um perfil `I` (`h = 0,30 m, b = 0,15 m, tw = 0,008 m, tf = 0,012 m`, aço `ASTM A36` $E = 200\text{ GPa}$) com `placement.rotationRad = π/2`:
  - Rigidez esperada (rotação de 90°): $EI_y = 1{,}352\,355 \times 10^6\text{ N}\cdot\text{m}^2$, $EI_z = 17{,}741\,837 \times 10^6\text{ N}\cdot\text{m}^2$.
  - Rigidez retornada por `evaluateMemberStiffness`: $EI_y = 17{,}741\,837 \times 10^6\text{ N}\cdot\text{m}^2$, $EI_z = 1{,}352\,355 \times 10^6\text{ N}\cdot\text{m}^2$ (**troca silenciosa de 13,1× entre eixo forte e eixo fraco, com zero diagnósticos!**).
- **Impacto:** Erro físico severo em rigidez à flexão e futuro acoplamento com o solver da `V0.5.0` para qualquer elemento IFC cujo perfil 2D possua `Position` rotacionada no plano do perfil.
- **Reprodução:** Avaliar um `StructuralSection` com `placement: { originM: [0, 0], rotationRad: Math.PI / 2 }` em `evaluateMemberStiffness` ou via `structuralQuery(model).getMemberStiffness(memberId)` e comparar com `sectionRotationRad: Math.PI / 2`.
- **Correção recomendada:** Receber `placementRotationRad = section.placement?.rotationRad ?? 0` em `evaluateMemberStiffness` (ou aplicar a rotação intrínseca de `section.placement.rotationRad` antes da reflexão, seguido de `occurrence.sectionRotationRad`, mantendo coerência com `section-prism.ts` e validando também o alinhamento de `GAy`/`GAz`).

---

### `REV-M02` — [High] `interpretIfcMaterial` bloqueia materiais válidos IFC2x3 e categorias descritivas/localizadas IFC4

- **Arquivo e linhas:** [`aks/src/lib/aks/structural/materials/ifc-material.ts`](../../aks/src/lib/aks/structural/materials/ifc-material.ts#L71-L85)
- **Comportamento observado:** A inferência de `category` usa igualdade estrita (`category === "concrete"`, `category === "steel"`, `/^(aluminum|aluminium)$/`), e `isotropicEvidence` só se torna `true` quando `normalized ∈ ["steel", "concrete", "aluminum"]` **e** existe `Pset_MaterialMechanical` ou `IfcMechanical*MaterialProperties`.
  - No schema **IFC2x3**, a entidade `IfcMaterial` possui apenas o atributo `Name` — **não existe atributo `Category` no IFC2x3** (introduzido apenas no IFC4). Logo, em `IFC-M03B` (`IfcMaterial('A36 Steel')` + `IfcMechanicalMaterialProperties` com $E = 200\text{ GPa}$, $G = 76{,}923\text{ GPa}$, $\nu = 0{,}30$), o material cai em `category: "generic"`, `isotropicEvidence: false`, `constitutiveModel: "unspecified"`, `evalStatus: "incomplete"`, `linearIsotropicElastic: false`, `analysis.ePa = undefined`.
  - Em **IFC4 / IFC4.3**, exportadores reais (Revit, Tekla, Archicad, Robot, Eberick) frequentemente gravam `Category = 'Structural Steel'`, `'Reinforced Concrete'`, `'Aço'`, `'Concreto'`, `'Acier'`, `'Béton'` ou `$` (omitido). Em `IFC-M03D` (`IfcMaterial('S355JR', $, 'Structural Steel')` + `Pset_MaterialMechanical` com $E = 210\text{ GPa}$, $\nu = 0{,}30$), o resultado foi igualmente `category: "generic"`, `constitutiveModel: "unspecified"`, `analysis.ePa = undefined`.
- **Comportamento esperado:**
  1. Normalização de categoria mais resiliente (reconhecendo variantes comuns multilingues/descritivas sem classificar madeira/alvenaria/compósitos como isotrópicos — p. ex., `"structural steel"`, `"aço"`, `"acier"`, `"reinforced concrete"`, `"concreto"`, `"béton"`, `"alumínio"`).
  2. Quando um `IfcMaterial` simples **não** pertence a uma categoria sabidamente anisotrópica/compósita (`timber`, `masonry`, `composite`) e declara propriedades mecânicas isotrópicas escalares explícitas via `Pset_MaterialMechanical` ou `IfcMechanicalMaterialProperties` (par elástico suficiente com unidades válidas), deve ser tratado adequadamente (ou atribuir `linear-isotropic` com aviso de proveniência/categoria não classificada quando `Category` estiver ausente no IFC2x3, preservando o bloqueio estrito para `timber`, `masonry`, `composite` e `IfcMaterialLayerSet`/`ConstituentSet`/`ProfileSet`).
- **Evidência empírica:** Reproduzido ao vivo nos casos `IFC-M03B` (IFC2x3) e `IFC-M03D` (IFC4) do corpus independente em [`V033_MATHEMATICAL_VERIFICATION.md`](V033_MATHEMATICAL_VERIFICATION.md).
- **Impacto:** Na prática, quase todos os modelos IFC2x3 e grande parte dos IFC4 exportados por softwares BIM reais chegam ao AKS com rigidez analítica bloqueada apesar de conterem $E$ e $\nu$ completos e válidos.
- **Correção recomendada:** Ver item `FIX-M02` em [`V033_FIX_LIST.md`](V033_FIX_LIST.md).

---

### `REV-M03` — [Medium] `structuralMaterialColor` ignora `material.appearance.colorHex` definido pelo usuário

- **Arquivo e linhas:** [`aks/src/features/viewer/scene/physical-sections-layer.ts`](../../aks/src/features/viewer/scene/physical-sections-layer.ts#L30-L35) vs [`aks/src/features/viewer/components/material-library.tsx`](../../aks/src/features/viewer/components/material-library.tsx#L252)
- **Comportamento observado:** O editor de materiais oferece o campo `Cor de apresentação (hex)` que valida e salva `material.appearance.colorHex` no `StructuralProject` (inclusive persistido em `*.aks.json`), mas `structuralMaterialColor(material, dark)` ignora totalmente `material.appearance?.colorHex` e sempre seleciona uma cor por hash do `material.id` em uma paleta fixa de 5 cores.
- **Comportamento esperado:** Quando `material.appearance?.colorHex` for um hexadecimal válido (`/^#[0-9a-f]{6}$/i`), `structuralMaterialColor` deve utilizá-lo na renderização das barras e prismas (mantendo o fallback determinístico por hash quando ausente).
- **Evidência empírica:** Sonda independente com `appearance: { colorHex: "#123456" }` retornou `#674584` (tema claro) e `#c1a6df` (tema escuro).
- **Impacto:** Inconsistência direta entre a cor escolhida na Material Library e a cor exibida na viewport 3D.

---

### `REV-M04` — [Medium] Ruído de ponto flutuante exibido como `EIyz` não nulo em perfis duplamente simétricos

- **Arquivo e linhas:** [`aks/src/lib/aks/structural/materials/member.ts`](../../aks/src/lib/aks/structural/materials/member.ts#L38), [`aks/src/features/viewer/components/material-properties.tsx`](../../aks/src/features/viewer/components/material-properties.tsx#L100)
- **Comportamento observado:** Para o pórtico plano padrão (`M1`, perfil `I` duplamente simétrico a `0°`), a integração poligonal produz $I_{yz} \approx -1{,}82 \times 10^{-20}\text{ m}^4$, que multiplicado por $E = 200\text{ GPa}$ gera $EI_{yz} = -3{,}64224 \times 10^{-9}\text{ N}\cdot\text{m}^2$ ($|EI_{yz}| / EI_y = 2{,}05 \times 10^{-16}$). O Structural Inspector exibe literalmente `EIyz: -0,00000000364224 N·m²` — fato diretamente visível na captura de evidência da própria Phase B ([`docs/v033/evidence/materials-physical-pt.png`](evidence/materials-physical-pt.png)).
- **Comportamento esperado:** Termos cruzados dentro do piso de arredondamento IEEE-754 ($|I_{yz}| \le 10^{-12}\max(I_y, I_z)$ ou $|EI_{yz}| \le 10^{-12}\max(EI_y, EI_z)$) devem ser normalizados para `0` (ou exibidos como `0`), evitando sinalizar flexão oblíqua inexistente em perfis duplamente simétricos.
- **Impacto:** Ruído visual e potencial indução a erro de interpretação por engenheiros estruturais inspecionando flexão composta/oblíqua.

---

### `REV-M05` — [Medium] Reconstrução integral dos buffers WebGL de prismas e linhas em alterações puramente de material/cor

- **Arquivo e linhas:** [`aks/src/features/viewer/scene/viewport.tsx`](../../aks/src/features/viewer/scene/viewport.tsx#L862-L869), [`aks/src/features/viewer/scene/physical-sections-layer.ts`](../../aks/src/features/viewer/scene/physical-sections-layer.ts#L37-L96)
- **Comportamento observado:** `buildPhysicalSectionsLayer` e `buildStructuralLayer` estão dentro de `useMemo(..., [physical, data, options, ...])`. Qualquer edição de propriedade de material, atribuição de material ou alternância do toggle `Cor por material` descarta (`dispose()`) e reconstrói todas as geometrias extrudadas (`sectionPrism`), `InstancedMesh` e `LineSegmentsGeometry` do modelo inteiro — mesmo quando nenhuma geometria de nó, barra ou seção mudou.
- **Impacto:** Embora o benchmark puramente em Node (`benchmark-materials.mjs`) meça apenas o domínio de dados (sem WebGL), na viewport real com centenas/milhares de barras essa reconstrução integral cria travamentos desnecessários de GPU ao alternar a cor por material ou editar um parâmetro de material.
- **Correção recomendada:** Separar o cache de geometrias de prismas/matrizes de instância da atualização de `instanceColor` (`mesh.setColorAt(...)` + `mesh.instanceColor.needsUpdate = true`), ou planejar explicitamente o acoplamento com a atualização incremental da `V0.3.5` mantendo ao menos a cor desacoplada da triangulação `sectionPrism`.

---

### `REV-M06` — [Medium] Lacunas na validação/derivação elástica: pares `(E, K)` e `(K, ν)` ausentes e status `"incomplete"` em discrepância de aviso (`0,5% < δ ≤ 5%`)

- **Arquivo e linhas:** [`aks/src/lib/aks/structural/materials/engine.ts`](../../aks/src/lib/aks/structural/materials/engine.ts#L26-L40), [`engine.ts`](../../aks/src/lib/aks/structural/materials/engine.ts#L88-L91), [`engine.ts`](../../aks/src/lib/aks/structural/materials/engine.ts#L113-L118)
- **Comportamento observado:**
  1. Os pares elásticos `(E, K)` e `(K, ν)` retornam `status: "incomplete"` com `analysis` vazio, embora ambos definam univocamente um material elástico linear isotrópico no domínio físico ($G = \frac{3KE}{9K - E}$, $\nu = \frac{3K - E}{6K}$ para $E < 9K$; e $E = 3K(1 - 2\nu)$, $G = \frac{3K(1 - 2\nu)}{2(1 + \nu)}$).
  2. Quando o usuário declara $(E, G, \nu)$ redundantes com discrepância na faixa de aviso ($0{,}5\% < \delta \le 5\%$, por exemplo `δ = 2%`), `engine.ts` limpa **todos** os valores de `analysis` (`linearIsotropicElastic = false`) mas classifica o material como `status: "incomplete"` (em vez de um estado de inconsistência/bloqueio claro), confundindo o usuário porque todos os três campos estão preenchidos.
  3. Na derivação do par `(E, G)` próximo à incompressibilidade ($\nu \to 0{,}5^-$), `fromYoungPoisson(e, (e / g) / 2 - 1)` apresenta erro relativo em $K$ ~2× maior do que a fórmula direta escalada $K = \frac{EG}{3(3G - E)}$ (para $\varepsilon = 10^{-9}$, $5{,}55 \times 10^{-8}$ vs $2{,}79 \times 10^{-8}$ — ainda aceitável, porém facilmente melhorável).
- **Correção recomendada:** Suportar `(E, K)` e `(K, ν)` com guarda de domínio $E < 9K$ (para `(E, K)`), melhorar a estabilidade de $K$ no par `(E, G)` e revisar a semântica de status para discrepâncias de aviso (emitindo status ou mensagem que indique claramente *inconsistência bloqueante* em vez de *dados incompletos*).

---

### `REV-M07` — [Medium] Cobertura reduzida do catálogo (3 materiais, zero normas brasileiras), limitações de UX no editor e gráfico tensão-deformação

- **Arquivos:** [`aks/src/lib/aks/structural/materials/catalog.ts`](../../aks/src/lib/aks/structural/materials/catalog.ts), [`aks/src/lib/aks/structural/materials/units.ts`](../../aks/src/lib/aks/structural/materials/units.ts), [`aks/src/features/viewer/components/material-library.tsx`](../../aks/src/features/viewer/components/material-library.tsx), [`aks/src/features/viewer/components/material-properties.tsx`](../../aks/src/features/viewer/components/material-properties.tsx)
- **Comportamento observado (avaliação na ótica Robot / SAP2000 / RFEM / ETABS):**
  1. **Catálogo inicial restrito a apenas 3 definições** (`ASTM A36`, `EN 1993 · Steel`, `C30/37 · EN 1992`): nenhum concreto brasileiro (ABNT NBR 6118:2023), nenhum aço de armadura (`CA-50` ABNT NBR 7480:2024), nenhum aço estrutural `ASTM A572 Gr.50` / `NBR 8800:2024`, nenhum alumínio, nenhuma madeira ou alvenaria cadastrável como não-isotrópica inspecionável. Além disso, `ASTM A36` referencia `EN 1993-1-1` (norma europeia) para $\nu$ e `Bauforumstahl EPD` (EPD europeia) para $\rho$ em vez de ASTM/AISC.
  2. **Gráfico tensão-deformação (`material-properties.tsx:68-77`):** Positivamente, o gráfico **nunca** fabrica patamar plástico nem ruptura (exibe apenas reta elástica $\sigma = E\varepsilon$ com legenda explícita de intervalo ilustrativo $\pm 2\text{‰}$). Contudo, a reta desenhada usa coordenadas fixas (`M43 119L267 27`) independentemente de $E$, e **não marca os limites declarados de referência** ($f_c$, $f_y$, $f_t$): para `C30/37` (visível em [`materials-catalog-pt.png`](evidence/materials-catalog-pt.png)), o gráfico sobe até $\pm 66\text{ MPa}$ em $\pm 2\text{‰}$ sem indicar que $f_c = 30\text{ MPa}$ já foi ultrapassado em $\varepsilon \approx 0{,}91\text{‰}$.
  3. **Editor de materiais (`materials-editor-pt.png`):** Lista vertical plana com 11 campos numéricos × 11 seletores de unidade × 11 disclosures de fonte, sem agrupamento visual em seções (*Elasticidade* / *Físicas e Térmicas* / *Resistências*), obrigando rolagem longa até o botão Salvar. Em `768 px` (`materials-fr-768.png`) e `375 px` (`materials-en-375.png`), o 3º item da lista (`C30/37 · EN 1992`) fica parcialmente cortado pela altura do container rolável.
  4. **Unidades na UI (`units.ts`):** Apenas SI (`Pa, kPa, MPa, GPa`, `kg/m³, g/cm³`, `N/m³, kN/m³`, `1/K, µm/(m·K)`), sem suporte a `t/m³`, `1/°C`, `ksi`, `psi` na entrada/exibição da Material Library.
- **Correção recomendada:** Ver `FIX-M07` e o blueprint de expansão verificada do catálogo na Seção 6 e em [`V033_FIX_LIST.md`](V033_FIX_LIST.md).

---

### `REV-M08` — [Low] Propagação de material entre `IfcBeam`/`IfcBeamType` físico e `IfcStructuralCurveMember` analítico

- **Arquivo e linhas:** [`aks/src/lib/aks/structural/ifc-adapter.ts`](../../aks/src/lib/aks/structural/ifc-adapter.ts#L155-L217)
- **Comportamento observado:** Nos casos `IFC-M06` (material associado ao `IfcBeamType` de um `IfcBeam` ligado a um `IfcStructuralCurveMember` via `IfcRelAssignsToProduct`) e `IFC-M07` (sobrescrita na ocorrência `IfcBeam`), o adaptador extrai corretamente os materiais para o inventário do modelo, mas mantém `member.materialId = undefined` no membro analítico porque o `IfcStructuralCurveMember` não tinha associação direta `IfcRelAssociatesMaterial`.
- **Avaliação:** A não inferência automática através de vínculos físico–analíticos é uma postura defensiva defensável (evita atribuição implícita quando o modelo analítico e o físico divergem), **mas** não emite diagnóstico informativo indicando que o elemento físico associado possui material declarado enquanto o membro analítico está sem material. Documentar explicitamente em `IFC_MATERIAL_INTERPRETATION.md` e considerar um diagnóstico informativo `info` ou resolução opt-in.

---

### `REV-M09` — [Low] Validação permissiva de `category` e `constitutiveModel` na desserialização JSON

- **Arquivo e linhas:** [`aks/src/lib/aks/structural/serialization.ts`](../../aks/src/lib/aks/structural/serialization.ts#L147)
- **Comportamento observado:** `materialSchema` valida `category: optional(string)` e `constitutiveModel: optional(string)` em vez de restringir aos enums fechados (`MaterialCategory` e `ConstitutiveModelId`). Um arquivo `*.aks.json` adulterado com `constitutiveModel: "banana"` passa pela validação de schema (embora `evaluateMaterial` o rejeite com segurança como `unsupported`).
- **Correção recomendada:** Validar `category` e `constitutiveModel` contra `choices(...)` na desserialização de `serialization.ts`.

---

### Achados informativos (`INFO-M01`, `INFO-M02`)

- **`INFO-M01` (Ausência de `ifcopenshell` no ambiente local Python):** `python -c "import ifcopenshell"` retorna `ModuleNotFoundError`. A validação independente dos 5 arquivos buildingSMART usou os oráculos pré-computados pelo IfcOpenShell 0.8.5 presentes em `aks/test-results/v012/corpus/oracle/`, enquanto o corpus semântico/mecânico de 13 casos foi validado ao vivo contra `web-ifc 0.0.81` e contra as especificações oficiais STEP/EXPRESS da buildingSMART (IFC2x3 TC1, IFC4 ADD2 TC1 e IFC4.3 ADD2). **Interoperabilidade com exportadores BIM comerciais (Revit, Tekla, Archicad, RFEM, Robot, Eberick) permanece não homologada.**
- **`INFO-M02` (Tablet físico não verificado):** Todos os testes touch/responsivos (`768×1024`, `375×812`) rodaram em emulação Chromium/Playwright; validação em tablet físico permanece aberta.

---

## 4. Auditoria detalhada dos benchmarks (`docs/v033/evidence/materials-benchmark.json`)

Os dados brutos de `aks/scripts/benchmark-materials.mjs` (6 cenários × `n = 7` repetições em Node `v22.14.0`, `win32`, `AMD Ryzen 7 5800X 8-Core Processor`, 16 threads) foram extraídos integralmente.

> **Advertência estatística obrigatória:** Cada cenário executa apenas **`n = 7` repetições** (com a passagem 0 sujeita a aquecimento de JIT V8). Uma amostra de 7 observações **não permite inferir p95 real nem extrapolar capacidade operacional**; o valor `p95 (n=7)` abaixo é meramente a interpolação linear R-7 entre a 6ª e a 7ª estatística de ordem (praticamente igual ao `máximo`).

| Cenário (`membros / defs`) | Métrica | Mín | p50 (mediana) | p95 (`n=7`*) | Máx |
|---|---|---:|---:|---:|---:|
| **100 / 1** (`45,8 KB`) | `coldMs` / `cachedLookupMs` | `0,021` / `0,004` | `0,030` / `0,004` | `0,347` / `0,047` | `0,372` / `0,065` |
| | `memberPropertiesMs` | `0,143` | `0,162` | `1,463` | `1,993` |
| | `assignMs` / `editSharedMs` | `0,118` / `0,266` | `0,214` / `0,364` | `3,726` / `0,693` | `5,173` / `0,732` |
| | `serializeMs` / `deserializeMs` | `0,399` / `0,284` | `0,614` / `0,487` | `1,469` / `0,820` | `1,786` / `0,942` |
| | `heapDeltaMiB` | `1,315` | `1,492` | `1,976` | `1,984` |
| **100 / 50** (`68,7 KB`) | `coldMs` / `cachedLookupMs` | `0,165` / `0,004` | `0,169` / `0,004` | `0,191` / `0,005` | `0,199` / `0,005` |
| | `memberPropertiesMs` | `0,156` | `0,175` | `0,270` | `0,308` |
| | `assignMs` / `editSharedMs` | `0,111` / `0,230` | `0,132` / `0,291` | `0,725` / `0,327` | `0,913` / `0,328` |
| | `serializeMs` / `deserializeMs` | `0,531` / `0,371` | `0,768` / `0,411` | `1,051` / `0,485` | `1,147` / `0,501` |
| | `heapDeltaMiB` | `2,053` | `2,078` | `2,519` | `2,527` |
| **1.000 / 1** (`440,0 KB`) | `coldMs` / `cachedLookupMs` | `0,027` / `0,019` | `0,032` / `0,048` | `0,039` / `0,062` | `0,041` / `0,068` |
| | `memberPropertiesMs` | `0,365` | `0,490` | `1,786` | `1,969` |
| | `assignMs` / `editSharedMs` | `0,734` / `1,095` | `0,891` / `1,792` | `2,028` / `2,526` | `2,369` / `2,783` |
| | `serializeMs` / `deserializeMs` | `3,266` / `2,058` | `3,435` / `2,464` | `4,071` / `3,364` | `4,174` / `3,501` |
| | `heapDeltaMiB` | `4,835` | `11,317` | `11,341` | `11,344` |
| **1.000 / 50** (`462,9 KB`) | `coldMs` / `cachedLookupMs` | `0,160` / `0,022` | `0,172` / `0,040` | `0,227` / `0,060` | `0,233` / `0,062` |
| | `memberPropertiesMs` | `0,396` | `0,431` | `0,895` | `1,090` |
| | `assignMs` / `editSharedMs` | `0,717` / `1,094` | `0,775` / `1,360` | `1,044` / `1,851` | `1,128` / `1,902` |
| | `serializeMs` / `deserializeMs` | `3,310` / `2,168` | `3,433` / `2,433` | `3,623` / `2,567` | `3,662` / `2,587` |
| | `heapDeltaMiB` | `12,465` | `12,483` | `13,785` | `14,286` |
| **10.000 / 1** (`4,40 MB`) | `coldMs` / `cachedLookupMs` | `0,036` / `0,211` | `0,040` / `0,218` | `0,043` / `0,240` | `0,044` / `0,246` |
| | `memberPropertiesMs` | `5,025` | `5,340` | `8,614` | `9,803` |
| | `assignMs` / `editSharedMs` | `9,531` / `12,422` | `9,825` / `13,039` | `11,461` / `19,706` | `12,031` / `20,241` |
| | `serializeMs` / `deserializeMs` | `29,835` / `21,013` | `30,266` / `21,844` | `32,348` / `22,538` | `32,497` / `22,540` |
| | `heapDeltaMiB` | `48,344` | `48,346` | `55,430` | `58,450` |
| **10.000 / 50** (`4,42 MB`) | `coldMs` / `cachedLookupMs` | `0,162` / `0,205` | `0,189` / `0,239` | `0,207` / `0,273` | `0,210` / `0,284` |
| | `memberPropertiesMs` | `4,931` | `5,349` | `9,685` | `11,403` |
| | `assignMs` / `editSharedMs` | `8,788` / `11,897` | `9,521` / `15,492` | `10,879` / `20,631` | `11,212` / `20,917` |
| | `serializeMs` / `deserializeMs` | `30,181` / `21,317` | `32,218` / `21,762` | `32,796` / `22,186` | `32,927` / `22,199` |
| | `heapDeltaMiB` | `48,364` | `48,376` | `54,609` | `57,188` |

**Análise de complexidade e gargalos:**
1. **Núcleo de dados é estritamente $O(N + M)$:** Sem laços quadráticos $O(N^2)$ nem recomputações redundantes em `evaluateMaterial` (cache `WeakMap`), `structuralQuery`, `assign-material`, `update-material` e serialização. O salto de `1.000` para `10.000` barras (`10×`) escala ~`9,5–12×` em todas as operações medidas.
2. **Atenção ao custo de `editSharedMs` (`13–15,5 ms` em 10.000 barras):** Embora editar 1 definição compartilhada atualize apenas 1 objeto em `model.materials`, `executeStructuralCommand` executa `validateStructuralModel` / `computeModelChangeSet` e constrói listas de `affectedIds` sobre todas as barras referenciando o material — linear e rápido para 10.000 barras, mas merece atenção ao somar cargas e seções em modelos grandes.
3. **Gargalo fora do benchmark (WebGL):** Como apontado em `REV-M05`, o benchmark não mede a reconstrução de buffers 3D em `viewport.tsx:862-869`, que atualmente destrói e recria todas as geometrias `sectionPrism` e `InstancedMesh` a cada edição de material ou alternância de `materialColors`.

---

## 5. Auditoria da Material Library e da Roadmap UI (`/#roadmap`)

### 5.1 Material Library (ótica Robot / SAP2000 / RFEM / ETABS)
- **Pontos fortes:** Distinção clara entre valor *Declarado* e *Valor de cálculo*; badges de disponibilidade (*Elasticidade 3D*, *Dados de peso próprio*, *Dilatação térmica*, *Resistências declaradas*); tabela de comparação lado a lado com destaque de disponibilidade; proveniência individual por propriedade; ausência rigorosa de curvas plásticas/ruptura fictícias; 100% paridade PT-BR, EN e FR; identidade visual Vermelho Mineral (`#9E3B3E` claro / `#E5B2B3` escuro) fiel ao AKS; 0 violações Axe WCAG 2.2 AA.
- **Pontos a refinar (`REV-M03`, `REV-M04`, `REV-M07`):** Aplicar `appearance.colorHex` na viewport, zerar ruído `EIyz` numérico em perfis simétricos, agrupar os 11 campos do editor por categoria (Elasticidade / Físicas & Térmicas / Resistências), marcar limites declarados ($f_c$, $f_y$) como linhas de referência no gráfico linear $\sigma = E\varepsilon$ com inclinação proporcional ou escala explícita, evitar corte vertical do 3º item da lista em `768 px` / `375 px` e ampliar o catálogo com materiais brasileiros verificados.

### 5.2 Roadmap UI (`/#roadmap`)
Auditada visualmente (`01-roadmap-desktop-light-pt.png`, `02-roadmap-mep-expanded.png`), estruturalmente (`aks/src/lib/aks/roadmap.ts`, `aks/tests/roadmap.test.mjs`) e funcionalmente (`verify-roadmap.mjs` em Next.js e exportação estática):
- **19 marcos** organizados nas **5 macrofases** oficiais, 100% sincronizados 1:1 com [`ROADMAP.md`](../../ROADMAP.md) via `roadmap.test.mjs`.
- **4 etapas MEP (`V0.7.1`, `V0.7.2`, `V0.7.3`, `V0.7.4`)** devidamente marcadas como **`Planejada`** (`planned`), sem qualquer implementação antecipada.
- **`V0.3.3 — Material Engine`** corretamente mantida em **`pending-review`** (`Implementada · revisão pendente`) — não marcada como aprovada antes da Phase C.
- Acesso direto via fragmento `/#roadmap`, fechamento por botão e `Escape`, retorno de foco ao acionador, temas claro/escuro, traduções PT-BR/EN/FR completas, responsividade desktop/tablet/mobile e `0` violações Axe. **Aprovada sem ressalvas funcionais.**

---

## 6. Análise de expansão do catálogo de materiais (prioridade contexto brasileiro)

O catálogo atual (`catalog.ts`) possui apenas **3 definições** (`ASTM A36`, `EN 1993 · Steel`, `C30/37 · EN 1992`). Recomenda-se expandir para um conjunto inicial representativo de **12 materiais estruturais com fontes normativas públicas verificáveis**, respeitando rigorosamente as regras de honestidade constitutiva:

| Categoria | Material sugerido | Modelo constitutivo | Base / Norma de referência | Compatível com análise elástica linear? |
|---|---|---|---|---|
| **Concreto** | `C25 · ABNT NBR 6118:2023` | `linear-isotropic` | ABNT NBR 6118:2023 (§8.2.8: $E_{ci}$ com agregado granito/gnaisse $\alpha_E=1{,}0$, $\nu=0{,}20$, $\alpha_T=10^{-5}\text{ K}^{-1}$, $\gamma=25\text{ kN/m}^3$ armado / $\rho=2500\text{ kg/m}^3$ nominal) | **Sim** (com nota explícita sobre $E_{ci}$ vs $E_{cs}$ e dependência do agregado) |
| **Concreto** | `C30 · ABNT NBR 6118:2023` | `linear-isotropic` | ABNT NBR 6118:2023 (§8.2.8: $f_{ck}=30\text{ MPa}$, $E_{ci}=5600\sqrt{30}\approx 30{,}67\text{ GPa}$, $E_{cs}=26{,}8\text{ GPa}$ documentado em notas, $\nu=0{,}20$) | **Sim** (nota explícita $E_{ci}$/$E_{cs}$) |
| **Concreto** | `C40 · ABNT NBR 6118:2023` | `linear-isotropic` | ABNT NBR 6118:2023 (§8.2.8: $f_{ck}=40\text{ MPa}$, $E_{ci}=5600\sqrt{40}\approx 35{,}42\text{ GPa}$, $\nu=0{,}20$) | **Sim** (nota explícita $E_{ci}$/$E_{cs}$) |
| **Concreto** | `C30/37 · EN 1992-1-1` *(já existe)* | `linear-isotropic` | EN 1992-1-1:2004 Tabela 3.1 ($E_{cm}=33\text{ GPa}$, $f_{ck}=30\text{ MPa}$, $\nu=0{,}20$) | **Sim** |
| **Aço estrutural** | `ASTM A36` *(corrigir fontes $\nu/\rho$)* | `linear-isotropic` | ASTM A36 / AISC 360 / ABNT NBR 8800:2024 ($E=200\text{ GPa}$, $\nu=0{,}30$, $\rho=7850\text{ kg/m}^3$, $f_y=250\text{ MPa}$, $f_u=400\text{ MPa}$, $\alpha_T=1{,}2\times 10^{-5}\text{ K}^{-1}$) | **Sim** |
| **Aço estrutural** | `ASTM A572 Gr.50 · NBR 8800:2024` | `linear-isotropic` | ASTM A572 Gr.50 / ABNT NBR 8800:2024 Anexo A ($E=200\text{ GPa}$, $\nu=0{,}30$, $\rho=7850\text{ kg/m}^3$, $f_y=345\text{ MPa}$, $f_u=450\text{ MPa}$, $\alpha_T=1{,}2\times 10^{-5}\text{ K}^{-1}$) | **Sim** |
| **Aço estrutural** | `EN 1993 · Steel` *(já existe)* | `linear-isotropic` | EN 1993-1-1:2005 ($E=210\text{ GPa}$, $\nu=0{,}30$, $\rho=7850\text{ kg/m}^3$, $\alpha_T=1{,}2\times 10^{-5}\text{ K}^{-1}$) | **Sim** |
| **Aço de armadura** | `CA-50 · ABNT NBR 7480:2024` | `linear-isotropic` | ABNT NBR 7480:2024 & NBR 6118:2023 (§8.3.5: $E_s=210\text{ GPa}$, $f_{yk}=500\text{ MPa}$, $\rho=7850\text{ kg/m}^3$, $\alpha_T=1{,}0\times 10^{-5}\text{ K}^{-1}$ p/ compatibilidade concreto ou $1{,}2\times 10^{-5}\text{ K}^{-1}$ nominal aço) | **Sim** (uso axial / referência) |
| **Aço de armadura** | `CA-60 · ABNT NBR 7480:2024` | `linear-isotropic` | ABNT NBR 7480:2024 & NBR 6118:2023 ($E_s=210\text{ GPa}$, $f_{yk}=600\text{ MPa}$, $\rho=7850\text{ kg/m}^3$) | **Sim** (uso axial / referência) |
| **Alumínio** | `EN AW-6061-T6 / 6063-T6` | `linear-isotropic` | EN 1999-1-1:2007 / AA ADM ($E=70\text{ GPa}$, $\nu=0{,}30$, $\rho=2700\text{ kg/m}^3$, $\alpha_T=2{,}3\times 10^{-5}\text{ K}^{-1}$) | **Sim** |
| **Madeira** | `Madeira Conífera C20 · NBR 7190-1:2022` | **`linear-orthotropic`** | ABNT NBR 7190-1:2022 (Tabela 2: $E_{c0,m}$, $f_{c0,k}=20\text{ MPa}$, $\rho_{\text{ap}}$ em notas/parâmetros estendidos; **não isotrópica!**) | **NÃO** (`status: "unsupported"` — inspecionável e cadastrável, bloqueada para solver isotrópico) |
| **Alvenaria** | `Alvenaria Estrutural · NBR 16868-1:2020` | **`unspecified` / `nonlinear`** | ABNT NBR 16868-1:2020 (comportamento compósito bloco+argamassa, resistência depende de ensaio de prisma $f_{pk}$; **não isotrópica!**) | **NÃO** (`status: "unsupported"` / `"incomplete"` — cadastro/inspeção apenas) |

> **Regra inviolável:** Nenhuma nova definição deve entrar em `catalog.ts` sem confirmação documental da edição exata da norma, distinção clara entre valores *normativos*, *nominais*, *característicos* e *médios*, e bloqueio estrito de solver para madeira (`linear-orthotropic`) e alvenaria.

---

## 7. Referências produzidas nesta revisão

- Verificação matemática independente e corpus IFC de 13 casos: [`V033_MATHEMATICAL_VERIFICATION.md`](V033_MATHEMATICAL_VERIFICATION.md)
- Lista priorizada de correções para o Codex: [`V033_FIX_LIST.md`](V033_FIX_LIST.md)
- Preparação arquitetônica preliminar da V0.3.4: [`../v034/V034_PRELIMINARY_ARCHITECTURE.md`](../v034/V034_PRELIMINARY_ARCHITECTURE.md), [`../v034/V034_LOADS_DATA_CONTRACT_DRAFT.md`](../v034/V034_LOADS_DATA_CONTRACT_DRAFT.md) e [`../v034/V034_DEPENDENCY_MATRIX.md`](../v034/V034_DEPENDENCY_MATRIX.md)
