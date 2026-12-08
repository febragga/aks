# Unified Structural Analytical Core

`aks/src/lib/aks/structural/` é a fonte de verdade para projetos estruturais. Os módulos de comandos, geometria, consultas e formato nativo usam TypeScript sem dependência de React, Zustand, Three.js ou web-ifc. O adaptador IFC é a entrada que consome contratos do importador existente.

```mermaid
flowchart LR
    IFC[IFC local] --> K[Worker, índice e Knowledge Engine]
    K --> A[Adaptador analítico]
    K --> P[Geometria física IFC]
    A --> U[Projeto estrutural AKS]
    M[Comandos manuais] --> U
    J[Arquivo AKS JSON] <--> U
    U --> N[Nós e barras]
    U --> D[Diagnósticos]
    P --> V[Viewport compartilhada]
    N --> V
```

| Módulo | Responsabilidade |
|---|---|
| `model.ts` | Entidades, referências, proveniência, configuração e identidade. |
| `geometry.ts` | Álgebra vetorial, grandezas SI, convenção dos membros retos e retângulo analítico. |
| `query.ts` | Índices e consultas de entidades, topologia, relações e diagnósticos. |
| `commands.ts` | Mutações imutáveis com precondições e políticas de exclusão. |
| `ifc-adapter.ts` e `ifc-geometry.ts` | Interpretação conservadora de declarações do IFC e recuperação de geometria topológica. |
| `serialization.ts` | Validação em tempo de execução e serialização versionada. |
| `examples.ts` | Cinco projetos sintéticos reproduzíveis. |

## Future Structural Modeler — V0.3.0

Comandos atuais operam sobre IDs globais do projeto e coordenadas SI. A API poderá receber coordenadas de planos de construção, snaps e operações numéricas por uma camada de interação. Transações e histórico podem agrupar comandos ou reter versões de entidades. Divisão de barras e união de nós precisam identificar as entidades, transferir vínculos e registrar alterações de autoria numa operação atômica.

## Section Engine

Adicione definições paramétricas com procedência, catálogos versionados e propriedades verificadas por família de seção. O retângulo de referência em `rectangularSection` fornece área, centroide e inércias centroidais. O valor de torção tem contrato próprio.

## Custom DXF Sections

Normalizar coordenadas e unidade do DXF em contornos 2D, reconstruir ciclos, verificar autointerseções, vazios, orientação e tolerância e produzir uma seção com proveniência. `SectionGeometry` já admite vários contornos externos e internos.

## Material Engine

A seção geométrica e o material têm IDs independentes. Um material pode referenciar um modelo constitutivo e atributos elásticos, resistentes, físicos e térmicos. Atribuições e bibliotecas futuras podem inserir esses dados sem alterar coordenadas ou conectividade.

## Loads & Supports

Os contratos representam seis graus de liberdade independentes, molas, apoios, condições de conexão e liberações. Cargas armazenam alvo, quadro de referência, grandeza, caso e fatores de combinação. A atividade de cada grau de liberdade dependerá da idealização.

## Structural Solver

Um futuro adaptador deve projetar uma versão validada do projeto para os dados de cálculo e guardar resultados por ID, revisão e caso. Capacidade de armazenamento, integridade geométrica e prontidão para análise são verificações distintas. A seleção de elementos, validação de estabilidade e montagem matricial pertencem às próximas etapas.

## Documentos relacionados

[Modelo de dados](STRUCTURAL_DATA_MODEL.md) · [Topologia](STRUCTURAL_TOPOLOGY.md) · [Referenciais](STRUCTURAL_COORDINATE_SYSTEMS.md) · [Criação manual](STRUCTURAL_MODELING_FOUNDATION.md) · [Formato](STRUCTURAL_PROJECT_FORMAT.md) · [Vistas](DUAL_VIEW_SYSTEM.md) · [Diagnósticos](STRUCTURAL_DIAGNOSTICS.md)
