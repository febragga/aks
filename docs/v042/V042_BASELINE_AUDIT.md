# Auditoria da baseline V0.4.1

Em 11/12/2026, a árvore inicial estava limpa em `6e4ddd7` (`aks@0.4.1`). O commit descende de `4ef1abc`. A branch `feat/analytical-surface-core` foi criada diretamente desse ponto. `main` apontava para `e84a4eb`.

| Verificação em Node 22.14.0 / Windows x64 | Resultado |
| --- | --- |
| `npm test` | 203/203 em 29 arquivos |
| `npm run typecheck`, `npm run lint`, `npm run build` | aprovados, oito páginas geradas no build |
| `npm run test:ifc-reference` | 5/5 comparações com IfcOpenShell 0.8.5, zero divergências |
| `npm run test:loads-ifc-reference` | 5/5 |
| `npm run benchmark:connectivity` | 4 escalas e 4 cenários de estresse, cache quente e edição visual acertaram o cache em todas as escalas |

| Entidades | Frio (ms) | Cache quente (ms) | Interseções (ms) |
| ---: | ---: | ---: | ---: |
| 90 | 33,84 | 1,722 | 1,94 |
| 1.274 | 105,42 | 7,583 | 21,13 |
| 10.584 | 745,20 | 90,601 | 420,81 |
| 54.144 | 2.402,02 | 163,157 | 1.449,74 |

A maior amostra manteve aproximadamente 60% do tempo em interseções. Os tempos foram obtidos com outras verificações em andamento e refletem essa carga no ambiente.

## Contratos identificados

- `StructuralProject` v1 usa SI, Z global para cima, modelos com coleções canônicas e shape fechado na leitura. A V0.4.1 acrescentou `rigidLinks`, `endOffsetsFrame` e `parentMemberId`. Um vínculo rígido canônico referencia dois nós e graus de liberdade explícitos.
- `resolveActionSpan()` distingue eixo e vão livre. A divisão conserva resultantes de força e momento na origem global, releases externos, offsets extremos e associações IFC 1:N, com cobertura em `connectivity-engine.test.mjs`.
- A validação registra 59 regras de integridade, geometria, seção, material, contornos, cargas, IFC e conectividade. Fingerprints de modelo, topologia, cinemática e mecânica controlam os caches. Superfícies existentes eram registros de referência e mantinham a prontidão 2D falsa.
- O adaptador mantém registros IFC e associações explícitas. Há leitura de contornos de `IfcStructuralSurfaceMember` por face, sem idealização canônica; lajes físicas do corpus de exemplo incluem `IfcSlab`. O corpus de referência inclui paredes, aberturas e três famílias de schema (IFC2X3, IFC4 e IFC4X3_ADD2). A amostra `4-opening` verifica o volume vazado contra a referência.
- A vista dupla tem modos físico, analítico, sobreposição e dividido. A associação física está indexada por origem e Express ID e pode apontar para várias entidades analíticas. A renderização nativa e seleção estrutural inicial utilizavam nós e barras. O teste de atualização de instâncias que cobre FIX-M05 passou no conjunto de regressão.
