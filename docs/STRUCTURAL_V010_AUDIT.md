# Auditoria da base AKS V0.1.0

Base local `c38675a`, repositório independente `febragga/aks`, árvore limpa na abertura da tarefa.

| Requisito da V0.2 | Estado inicial | Evidência |
|---|---|---|
| Ingestão IFC, worker, WASM e geometria física | Implementado | `geogen/importers/ifc` normaliza metros e Z-up para a cena Y-up, recentralizada por origem visual. |
| Identidade, unidades, relações e inventário IFC | Parcialmente implementado | `indexIfc`, `ifc-knowledge`, `ModelData` e `analytical-inventory` preservam registros semânticos. Recursos topológicos referenciados e transformações analíticas não são retidos. |
| Modelo estrutural independente, nós, barras e topologia | Não implementado | Contratos V0.1 descrevem inspeção física, inventário e capacidades futuras. |
| Adaptação de geometria analítica, apoios e vínculos físicos | Não implementado | Amostra V0.1 contém entidades e relações, porém omite referências geométricas explícitas de ponto e curva. |
| BVH, consultas espaciais, medidas e precisão gráfica | Implementado | Núcleos geométricos e ferramentas de inspeção; a adjacência de malhas tem outro significado. |
| Explorer, Inspector e câmera | Parcialmente implementado | Workspace IFC, Explorer de evidências físicas, inventário analítico e Inspector IFC. Falta navegação pelo modelo computacional. |
| Estado, persistência e i18n | Parcialmente implementado | Zustand, preferências e documentos de inspeção locais, PT-BR/EN/FR; falta projeto estrutural nativo. |
| Escopo exclusivamente IFC da entrada | Necessitando refatoração | A entrada do viewer e os textos da landing pressupõem arquivo IFC. |
| Solver, estabilidade, FEM e resultados | Não aplicável | Reservados a etapas posteriores. |

O material ativo está em `aks/`, `ARCHITECTURE.md`, `ROADMAP.md`, `HANDOFF.md`, `docs/IFC_KNOWLEDGE_ENGINE.md` e `docs/v012/IFC_IMPORT.md`. `AKS_FOUNDATION.md`, `AKG_EXTRACTION_MAP.md` e `STRUCTURAL_ANALYTICAL_MODEL_PLAN.md` não existem na base. O README interno e o manifesto legado do AKG apresentam documentação residual.

## Baseline reproduzida antes das alterações

Node 22.14.0. ESLint e TypeScript aprovados. Suíte unitária 60/60. Build Next.js 16.4.6 compilado e páginas estáticas geradas. `npm run test:aks` aprovou Home e Viewer, com zero erros de console/página, zero violações Axe e 0 px de overflow a 375 px. O benchmark herdado rodou sobre modelos IFC de paredes sintéticas com 1, 100, 1.000 e 10.000 ocorrências. [Medições brutas](v02/evidence/baseline-ifc.json).
