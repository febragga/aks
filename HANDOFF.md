# AKS — Handoff (`V0.1.0`)

- **Produto:** `AKS — Architecture, Knowledge & Structures`
- **Versão:** `0.1.0` (`aks/package.json`)
- **Data:** 07/12/2026
- **Repositório conectado:** `https://github.com/febragga/aks.git` (branch `main`, commit inicial local; **push pendente de autorização explícita**)
- **Origem da extração seletiva:** cópia independente do `AKG` (`V0.15.1` · base local `feat/clash-detection-engine` + `feat/ifc-knowledge-engine` + `feat/i18n-localization` sobre o commit `d349805`, incluindo alterações locais não publicadas à época da cópia). Nenhum arquivo fora de `C:/Site-AKS` foi modificado.
- **Responsável pelas decisões:** Fernando Braga

---

## 1. Resumo da Entrega — AKS V0.1.0 (Foundation, Selective Extraction & Brand Identity)

### 1.1 Identidade Visual Complementar (AKG & AKS)
- **Geometria oficial do AKG preservada integralmente** em [brand/reference/akg-original.svg](brand/reference/akg-original.svg) (`viewBox="0 0 64 64"`, $W = 52{,}00\text{ u}$, $H = 41{,}90\text{ u}$, $\theta = 59{,}9907^\circ$, junta $g = 3{,}60\text{ u}$).
- **Derivação paramétrica do símbolo AKS** a partir do espaço negativo externo ($S = R \setminus G$ com junta uniforme $g = 3{,}60\text{ u}$):
  - **Proposta A (*Dual Complement*):** dois triângulos retângulos invertidos paralelos às diagonais do AKG ($59{,}9926^\circ$, $\Delta\theta = 0{,}0019^\circ$), formando retângulo $52{,}0 \times 41{,}9\text{ u}$.
  - **Proposta B (*Triadic Structural Complement* — adotada como provisória V0.1.0, variante B1):** adiciona barra estrutural horizontal superior de altura exata $h_{\text{beam}} = \Delta H - g = 10{,}10 - 3{,}60 = 6{,}50\text{ u}$, formando **quadrado exato `52.00 × 52.00 u`** quando combinado ao AKG, preservando a lógica *3 peças · 3 letras · 3 palavras* e equilíbrio de massa visual (`1.104×` AKG).
  - **Variações ópticas documentadas:** B1 (quadrado exato), B2 (`7.6 u`), B3 (`5.4 u`), B4 (recuada `44 u`) e versão `16×16 px` óptica (`opticalSmall`).
- **Paleta Vermelho Mineral calibrada a partir do eixo X do Cubo de Orientação do AKG (`#B54B4D` / `#CE9999`):**
  - Claro: `#9E3B3E` (`6.55:1` em `#FDFDFB`, `6.11:1` em `#F6F5F1`), hover `#7A292C`.
  - Escuro: `#E5B2B3` (`9.54:1` em `#17191A`, `10.51:1` em `#0C0D0E`), hover `#F0C7C8`.
  - Diferenciada das cores semânticas de erro (`#C81E1E` / `#F87171`), aviso (`#B45309` / `#FBBF24`) e sucesso (`#1F7A4C` / `#4ADE80`).
- **Ativos e documentação gerados:** 26 SVGs em `brand/` e `aks/public/brand/`, componente `<AksSymbol />`, `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, `public/icons/icon-{192,512}.png`, `public/brand/aks-og.png`, prancha digital [docs/brand/ak-ecosystem-identity-board.html](docs/brand/ak-ecosystem-identity-board.html) + [PNG](docs/brand/ak-ecosystem-identity-board.png) e [AK_ECOSYSTEM_BRAND_IDENTITY.md](AK_ECOSYSTEM_BRAND_IDENTITY.md).

### 1.2 Extração Seletiva e Independência
- **Removidos fisicamente:** `rhino3dm`, `openskp`, `earcut`, `ajv`, importadores GLB/glTF, Rhino 3DM e SketchUp SKP, `exporter-contract/`, `schemas/`, `public/demos/`, `public/showcase/`, Assembly, Explode, Knolling, Catalog, Fabrication Analytics, CostGen, Walk, Presentation, UI de Clash Coordination, Revision Comparison UI e modos gráficos puramente decorativos (`dither`, `clayStudio`).
- **Preservados:** `web-ifc 0.0.81` Worker/WASM (estendido com extração de `IFCPROFILEDEF` para perfis estruturais), IFC Knowledge Engine + Semantic Query Engine, núcleo matemático de proximidade/BVH (`src/lib/akg/clash/{contracts,engine,mesh,narrow,rules,worker}.ts`, `geometry-distance.ts`, `spatial-query.ts`, `geometry-metrics.ts`), cortes, medição/OSNAP, cubo de orientação e i18n (`PT-BR`, `EN`, `FR`).

### 1.3 Structural Workspace & Domínio Estrutural (`src/lib/aks/`)
- **Entrada exclusivamente IFC:** ação principal **Abrir Modelo IFC** / **Open IFC Model**, drag-and-drop e seletor local com rejeição localizada de formatos não-IFC.
- **Structural Information Explorer (`structural-explorer.ts`):** consulta elementos candidatos com evidência real (`LoadBearing`, materiais, perfis `IfcProfileDef`, quantitativos `Qto_*`, pavimento, proveniência e vínculos analíticos), sem assumir que todo elemento é estrutural e sem inventar propriedades mecânicas. Exporta CSV/JSON.
- **Analytical Data Inventory (`analytical-inventory.ts`):** inventaria todas as categorias `IfcStructural*`, `IfcBoundaryCondition` e relações analíticas, classifica o modelo em 4 estados explícitos e mantém `solverReady: false` na V0.1.0.
- **Geometry Diagnostics (`geometry-diagnostics.ts`):** schema (`IFC2x3`/`IFC4`/`IFC4.3` experimental), unidades SI, produtos/renderizados, falhas de malha, GlobalIds e relações incompletas.
- **Amostra sintética IFC4 inclusa:** `aks/public/samples/aks-structural-frame.ifc` (4 sapatas, 4 pilares C30/37 `400×400`, 4 vigas aço S355 `IPE-300`, 1 laje + entidades analíticas parciais `IfcStructuralAnalysisModel`, barras, nós, apoio engastado e caso de carga).

---

## 2. Verificação Executada (07/12/2026 em `aks/`)

| Verificação | Comando | Resultado |
|---|---|---|
| TypeScript estrito | `npm run typecheck` | **Aprovado** (`0` erros) |
| ESLint | `npm run lint` | **Aprovado** (`0` erros, `0` avisos) |
| Testes unitários | `npm test` | **Aprovado** (`60/60` testes — incluindo `aks-structural.test.mjs`, `clash-engine.test.mjs`, `ifc-knowledge.test.mjs`, `v012-ifc.test.mjs`, `v015-interaction.test.mjs`, `v015-precision.test.mjs`, `v015-spatial-orientation.test.mjs`, `v0151-bottom-dock.test.mjs` e `i18n.test.mjs`) |
| Build de produção | `npm run build` | **Aprovado** (Next.js 16.4.6, 8 rotas estáticas) |
| Smoke + Axe WCAG 2.2 AA no Chrome | `npm run test:aks` | **Aprovado** (`0` erros de console/página, `0` violações Axe na Home e no Viewer, `0 px` overflow em mobile `375×812`). Evidências em `docs/v01/evidence/`. |

---

## 3. Limitações e Próximos Passos

- **Sem solver na V0.1.0:** nenhum cálculo estrutural é executado; estratégias de solver (PyNite como candidato inicial) documentadas em [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md).
- **Wordmark definitiva:** reservada a Fernando Braga (uso temporário de `Geist`).
- **Tablet físico:** validação em tablet físico permanece pendente.
- **Publicação:** repositório local inicializado e conectado a `https://github.com/febragga/aks.git`, aguardando revisão e autorização de Fernando Braga para `git push -u origin main`, configuração do projeto Vercel (Root Directory `aks`) e DNS no Cloudflare.
