# AKS — Arquitetura (`V0.1.0`)

- **Produto:** `AKS — Architecture, Knowledge & Structures`
- **Versão:** `0.1.0` (Foundation & Structural Workspace)
- **Origem da extração seletiva:** cópia independente de `AKG` (`V0.15.1` · base local IFC Knowledge Engine + Clash Detection Engine 2.0 sobre o commit `d349805`), localizada exclusivamente em `C:/Site-AKS` e desacoplada do repositório original, de `.vercel`, de links simbólicos e de formatos não-IFC.

---

## 1. Princípios Arquiteturais

1. **Independência total do AKG:** pacote próprio (`aks@0.1.0`), dependências próprias (sem `rhino3dm`, `openskp`, `earcut`, `ajv`), identidade visual própria em espaço negativo complementar, repositório Git independente (`https://github.com/febragga/aks.git`).
2. **Entrada exclusivamente IFC:** `IFC2x3`, `IFC4` e `IFC4.3` (experimental) processados 100% localmente via Web Worker + `web-ifc 0.0.81` WASM. Formatos `.glb`, `.gltf`, `.3dm` e `.skp` são rejeitados explicitamente com mensagem localizada.
3. **Separação estrita de camadas:**
   - `aks/src/lib/geogen/importers/ifc/`: extração STEP/WASM, propriedades, unidades, perfis (`IfcProfileDef`), entidades `IfcStructural*` e montagem da cena 3D.
   - `aks/src/lib/akg/`: núcleo semântico (`ifc-knowledge.ts`, `ifc-query.ts`, `model.ts`), núcleo matemático geométrico preservado (`clash/contracts.ts`, `clash/engine.ts`, `clash/mesh.ts`, `clash/narrow.ts`, `geometry-distance.ts`, `geometry-metrics.ts`, `interaction/spatial-query.ts`, `interaction/precision.ts`) e i18n compartilhado (`pt-BR`, `en`, `fr`).
   - `aks/src/lib/aks/`: domínio estrutural puro, independente de React e de câmera (`contracts.ts`, `structural-explorer.ts`, `analytical-inventory.ts`, `geometry-diagnostics.ts`).
   - `aks/src/features/`: interface WebGL/R3F e **Structural Workspace** (`viewer.tsx`, `structural-workspace.tsx`, `ifc-panels.tsx`, `ifc-knowledge-workspace.tsx`, `home-launchpad.tsx`).
4. **Honestidade estrutural:** nenhum solver é executado na `V0.1.0`; nenhum resultado, rigidez ou propriedade mecânica é inventado; proximidade geométrica (BVH) nunca é tratada como prova suficiente de conectividade estrutural.

---

## 2. Mapa de Extração Seletiva (AKG → AKS)

| Camada / Módulo | Decisão | Justificativa |
|---|---|---|
| **IFC Core** (`web-ifc 0.0.81`, Worker, `extract.ts`, `properties.ts`, `index.ts`, `scene.ts`) | **Reutilizado + Adaptado** | Base de ingestão IFC; ampliado com `IFCPROFILEDEF` para leitura de seções transversais declaradas. |
| **Knowledge Core** (`ifc-knowledge.ts`, `ifc-query.ts`, `model.ts`) | **Reutilizado** | Base de consultas semânticas, proveniência, identidade escopada e relações bidirecionais. |
| **Clash Math & Geometry Core** (`clash/{contracts,engine,mesh,narrow,rules,worker}.ts`, `geometry-distance.ts`, `spatial-query.ts`, `geometry-metrics.ts`) | **Reutilizado (sem UI de coordenação BIM)** | Preservado para futura detecção de nós próximos, barras duplicadas e validação topológica na `V0.2`. |
| **Application Core** (`viewport.tsx`, `navigation-cube.tsx`, `precision-panel.tsx`, `section-options.tsx`, `i18n`, temas claro/escuro) | **Adaptado** | Reorganizado para o **Structural Workspace** com paleta Vermelho Mineral (`#9E3B3E` / `#E5B2B3`) e símbolo AKS. |
| **Structural Domain (`src/lib/aks/`)** | **Novo na V0.1.0** | `Structural Information Explorer`, `Analytical Data Inventory`, `Geometry Diagnostics` e contratos das 3 representações. |
| **Importadores GLB/glTF, Rhino 3DM, SketchUp SKP, Manifestos GeoGen, `GeoGenExporter`** | **Removido** | Fora do escopo exclusivamente IFC do AKS; dependências `rhino3dm`, `openskp`, `earcut`, `ajv` removidas do `package.json`. |
| **Assembly, Explode, Knolling, Catalog, Fabrication Analytics, CostGen, Walk, Presentation, UI de Clash, Revision Comparison UI, Modos Dither/Clay** | **Removido** | Especialidades de fabricação digital, apresentação arquitetônica ou coordenação BIM que não pertencem ao AKS V0.1.0. |

---

## 3. Pipeline Estrutural Futuro e Estratégia de Solver

Documentado em detalhes em [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md), incluindo as fronteiras entre `IFC Source → Physical Model → Analytical Model → Structural Properties → Boundary Conditions & Loads → Validation → Solver Input → Solver → Solver Output → Results Visualization` e a análise comparativa de arquiteturas de execução (tendo **PyNite** como candidato inicial, sem decisão fechada).
