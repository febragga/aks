# AKS V0.3.3 · Relatório técnico da Phase B

**Base** `d7b4826b8642d43c427d45fc22336dc5e868b271` · **Branch** `feat/material-engine` · **Revisão independente** pendente.

Antes da integração foram executados os 132 testes da V0.3.2 com as alterações da Phase A presentes, além de lint, TypeScript e as cinco comparações IFC de referência. A auditoria confirmou as correções DXF REV-01 a REV-07 no histórico e na suíte, a composição do núcleo estrutural V0.2 a V0.3.2 e os 19 marcos da Roadmap. O código integra a definição material ao modelo e histórico existentes, com retenção local de evidência e IDs distintos de seção.

- Núcleo puro em `aks/src/lib/aks/structural/materials/`. Elasticidade, unidades, validação física e numérica, catálogo v1, biblioteca nativa e propriedades de barras.
- Comandos de criação, edição, substituição, cópia, exclusão, atribuição em lote e restauração. Controle de revisão otimista e transações reversíveis.
- Extensão opcional do schema 1. Arquivos legados de projeto continuam legíveis e resultados derivados são reconstruídos.
- Integração IFC2x3 e IFC4 com evidências por propriedade e associação. IFC4.3 segue experimental.
- Material Library e Inspector em PT-BR, EN e FR. Gráfico elástico, comparação, arquivo portátil e biblioteca pessoal. Coloração e filtragem nas linhas e prismas derivados.
- A Roadmap identifica a V0.3.3 como implementada com revisão pendente e mantém os quatro marcos MEP V0.7.1–V0.7.4.

O oráculo do pedido foi corrigido para $EA=4\times 10^9\,\mathrm N$. As premissas de compatibilidade, tolerâncias e precedência registradas na Phase A foram confrontadas com as fórmulas, o schema IFC e os fluxos existentes. [Verificação matemática](V033_MATHEMATICAL_VERIFICATION.md)

## Arquivos

| Área | Arquivos da Phase B |
|---|---|
| Núcleo | `types.ts`, `units.ts`, `engine.ts`, `member.ts`, `catalog.ts`, `library.ts` e `ifc-material.ts` em `aks/src/lib/aks/structural/materials/` |
| Modelo estrutural | `model.ts`, `commands.ts`, `transactions.ts`, `query.ts`, `serialization.ts`, `ifc-adapter.ts` e `examples.ts` |
| Importação IFC | `extract.ts`, `properties.ts` e `index.ts` em `aks/src/lib/geogen/importers/ifc/` |
| Interface e cena | `material-copy.ts`, `material-library.tsx`, `material-properties.tsx`, `structural-project.tsx`, `structural-copy.ts`, `structural-workspace.ts`, `viewer.tsx`, `structural-scene.ts`, `structural-layer.ts`, `physical-sections-layer.ts` e `globals.css` |
| Versão e roadmap | `product.ts`, `package.json`, `package-lock.json`, `home-launchpad.tsx`, `roadmap.ts`, `roadmap.test.mjs` e `verify-roadmap.mjs` |
| Validação e exemplos | `material-engine.test.mjs`, `ifc-material.test.mjs`, `verify-materials.mjs`, `benchmark-materials.mjs` e `aks/examples/materials/` |
| Contrato e passagem | `ARCHITECTURE.md`, `ADR.md`, `DATA_SCHEMA.md`, `ROADMAP.md`, `HANDOFF.md`, `aks/README.md` e relatórios `docs/MATERIAL_*`, `docs/IFC_MATERIAL_INTERPRETATION.md` e `docs/v033/` |

## Verificações

| Comando | Resultado |
|---|---|
| `npm run lint` e `npm run typecheck` | Aprovados |
| `npm test` | 146 aprovados, incluindo 14 novos testes de materiais |
| `npm run build` com configuração normal e `GEOGEN_STATIC_EXPORT=1` | Ambos aprovados |
| `npm run test:aks` | Aprovado no Next.js |
| `npm run test:structural:browser`, `npm run test:modeler:browser`, `npm run test:sections:browser` e `npm run test:custom-sections:browser` | Aprovados no Next.js e no site estático |
| `npm run test:materials:browser` e `npm run test:roadmap:browser` | Aprovados nos dois builds. Axe sem violações nos estados verificados |
| `npm run test:ifc-reference` | Cinco modelos, 85 verificações de limites, zero divergências contra o IfcOpenShell 0.8.5 |
| `npm run benchmark:materials` | Seis cenários aprovados, com sete repetições cada |

O Playwright confirmou atribuição a duas barras, Undo/Redo, persistência da biblioteca pessoal, importação nativa, coloração física derivada, preservação da câmera e do canvas e seleção da barra M1 por clique. A comparação, o editor e a interface responsiva tiveram quatro estados cobertos por Axe. [Desktop e touch emulados](evidence/materials-browser.json) · [Exportação estática](evidence/materials-static-browser.json)

## Evidência visual

[Catálogo e comparação](evidence/materials-catalog-pt.png) · [Editor](evidence/materials-editor-pt.png) · [Modelo físico e Inspector](evidence/materials-physical-pt.png) · [Tablet FR](evidence/materials-fr-768.png) · [Celular EN](evidence/materials-en-375.png)

## Limites e preparação para V0.3.4

A revisão em tablet físico e a validação independente de propriedades de materiais nos IFCs de exportadores reais seguem abertas. O corpus IfcOpenShell testa sobretudo geometria e inventário. Os novos casos STEP testam a semântica de materiais. Composições IFC que exigem homogeneização e modelos constitutivos futuros ficam disponíveis para inspeção. O catálogo é uma referência inicial em três definições. Os modos por material cobrem o modelo de barras e os prismas derivados. Um projeto salvo com os campos materiais novos requer a V0.3.3 ou posterior para leitura.

A V0.3.4 pode usar `weightNPerM`, `massKgPerM` e `thermalExpansionPerK` para gerar ações explícitas. O contrato desta versão inclui a disponibilidade por grupo e a preservação de IDs de barra e material. A política de gravidade do projeto, o comprimento para barras com offsets e a identidade de cargas geradas precisam ser definidos no contrato de cargas.

[Material Engine](../MATERIAL_ENGINE.md) · [Benchmark](../MATERIAL_BENCHMARKS.md) · [Handoff Phase C](V033_GEMINI_REVIEW_HANDOFF.md)
