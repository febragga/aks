# Arquitetura do núcleo de superfícies

A coleção `StructuralModel.surfaces` recebe a variante discriminada `type: "planar"`. O tipo construtivo e o comportamento analítico são independentes. A entrada nativa contém origem, triedro, contorno local, seção opcional, referência física, aberturas, vínculos, condições de contorno e confirmação. Cada subentidade possui ID e proveniência próprios. O host é dado pela coleção proprietária. Uma associação IFC usa a infraestrutura existente.

`surfaces/geometry.ts` opera em SI sem React ou Three.js. `surfaces/engine.ts` avalia propriedades e compatibilidade de vínculos. `surfaces/candidates.ts` faz busca espacial sob demanda. O Command Bus usa o mesmo histórico e reversão que nós e barras. O renderer cria geometria gráfica descartável diretamente dos contornos e a Validation Engine registra regras SRF com os estados existentes.

Alternativas consideradas

- Promover todos os contornos a nós estruturais mudaria a topologia e confundiria a geometria com discretização. A geometria e as âncoras locais são explícitas e o grafo conecta IDs canônicos.
- Usar dados do renderer para avaliar área, espessura ou propriedades perderia precisão e criaria duas fontes de verdade. Os valores derivam da geometria local e dos materiais no domínio.
- Uma biblioteca paralela de materiais duplicaria constantes e proveniência. A seção superficial referencia a biblioteca existente e o motor mecânico compartilha a avaliação de material.
- A persistência preserva a variante anterior e o shape v1. A fronteira de leitura e downgrade está especificada no [contrato de migração](STRUCTURAL_SCHEMA_MIGRATION_SPEC.md).

O modelo está pronto para inspeção das propriedades e vínculos suportados quando `surfaceModelReady` é verdadeiro. `loadTransferReady` permanece pendente para 2D, `meshReady`, `numericalStabilityVerified` e `solverReady` permanecem falsos.
