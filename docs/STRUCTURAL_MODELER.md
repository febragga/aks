# AKS V0.3.0 — Structural Modeler

- **Versão:** `0.3.0` (`structural-modeler`)
- **Base:** evoluído sobre o `Unified Structural Analytical Core` (`V0.2.0`)
- **Núcleo puro TypeScript:** `aks/src/lib/aks/structural/` (zero acoplamento a React, Zustand, Three.js ou web-ifc)

## 1. Arquitetura do Modeler

O `StructuralProject` permanece a **única fonte de verdade**. A cena Three.js (`structural-scene.ts`, `structural-layer.ts`) e os overlays temporários (grid de CPlane, rubber-band, ghost preview de transformações e geradores) são derivados imutáveis ou temporários que nunca mutam o modelo estrutural.

```mermaid
flowchart LR
    UI["Toolbar · Command Bar · Viewport · Inspector"] --> SM["Interaction State Machine (interaction.ts)"]
    SM --> PRE["Non-Mutating Preview Layer"]
    SM --> PREC["Precision Engine (cplane.ts · snap.ts · numeric-input.ts)"]
    PREC --> CMD["Command Bus & Transactions (commands.ts · transactions.ts)"]
    CMD --> MODEL["StructuralProject (SI · Z-up · IDs estáveis)"]
    CMD --> HIST["Session Undo/Redo Stack (history.ts)"]
    CMD --> IDX["IncrementalStructuralIndex (spatial-index.ts)"]
    MODEL --> SCENE["Nodes & Lines + Physical Shared Viewport"]
```

## 2. Módulos introduzidos na V0.3.0

| Módulo | Responsabilidade |
|---|---|
| `transactions.ts` | `StructuralChangeSet` reversível, aplicação forward/inverse e diff estrutural por entidade. |
| `history.ts` | Pilha Undo/Redo de sessão sem clonar o projeto inteiro a cada movimento de cursor. |
| `cplane.ts` | Planos de construção (predefinidos, 3 pontos, offset, alinhamento), interseção raio–CPlane com guarda de paralelismo e grid dinâmico. |
| `numeric-input.ts` | Parser numérico determinístico (sem `eval()`) com separador `;`, vírgula decimal, prefixos `@` e `c:`, unidades `mm`/`cm`/`m` e ângulos `deg`/`rad`. |
| `spatial-index.ts` | Índice espacial 3D + adjacência e frames atualizados incrementalmente em $O(k)$ por `StructuralChangeSet`. |
| `snap.ts` | OSNAP estrutural (`node`, `endpoint`, `midpoint`, `intersection` 3D real, `perpendicular`, `nearest`, `grid`, `origin`), restrições (`Ortho`, `Axis Lock`, `Plane Lock`, `Direction Lock`, `Polar Tracking`) e políticas explícitas de conectividade. |
| `selection.ts` | Filtros (`all`, `nodes`, `members`, `surfaces`, `references`), seleção em retângulo Window (E→D) vs Crossing (D→E), incidentes, componente conexo, grupos e inversão. |
| `generators.ts` | Geradores paramétricos complementares (`portal-frame`, `spatial-frame`, `truss-simple`, `truss-warren`) com preview não mutante e sem fabricação de apoios, seções ou materiais. |
| `command-bar.ts` | Registro de comandos com aliases estáveis (`Node`, `Member`, `Polyline`, `Move`, `Copy`, `Rotate`, `Mirror`, `Array`, `Split`, `Merge`, `Delete`, `Undo`, `Redo`, `CPlane`, `Grid`, `Generate`) e autocomplete PT-BR/EN/FR. |
| `interaction.ts` | Máquina de estados formal (`Idle`, `Selecting`, `AwaitingFirstPoint`, `AwaitingSecondPoint`, `AwaitingReferencePoint`, `AwaitingNumericInput`, `Previewing`, `AwaitingConfirmation`, `Executing`, `Completed`, `Cancelled`). |
| `structural-modeler-ui.tsx` | Toolbar de autoria, Command Bar, painel contextual por ferramenta e Status Bar de precisão no workspace analítico. |

## 3. Edição de entidades derivadas de IFC

Arquivos IFC importados permanecem imutáveis. Quando o usuário edita coordenadas, rótulo ou orientação de uma entidade analítica derivada de IFC:

1. O domínio registra o snapshot original em `model.modifications` (`EntityModification`).
2. As referências originais (`SourceReference` / `GlobalId`) são preservadas na entidade editada, e jamais copiadas para entidades duplicadas por `Copy`, `Mirror` ou `Array`.
3. O diagnóstico `modified-from-ifc` e o indicador visual no Inspector permitem comparar o estado original com o atual e executar `restore-ifc-entity` com validação de comprimento mínimo.
4. Não há exportação ou sobrescrita de arquivo IFC na V0.3.0.

## 4. Persistência `*.aks.json`

A V0.3.0 preserva integralmente `schemaVersion: 1` e compatibilidade reversa com projetos V0.2.0, estendendo o contrato com campos opcionais validados em tempo de execução (`serialization.ts`):
- `model.groups`: grupos estruturais (distintos de conectividade mecânica).
- `model.modifications`: histórico de divergência controlada em relação à origem IFC.
- `project.modeling`: configuração de `cplane`, `grid` e incremento `polarIncrementDeg`.
- A pilha Undo/Redo é estritamente de sessão e não é serializada em disco.

## 5. Future Section Engine — V0.3.1

A V0.3.0 preserva todos os contratos que a etapa **V0.3.1 — Section Engine** consumirá sem quebrar projetos existentes:

- **Identidade e atribuição:** `StructuralMember.sectionId`, `StructuralMember.materialId`, `StructuralMember.referenceZ`, `StructuralMember.rollRad` e `StructuralMember.endOffsetsM` são preservados nas operações de `Copy`, `Rotate`, `Mirror`, `Array` e `Split` (com bloqueio explícito em `Split` quando há `endOffsetsM` não transferíveis).
- **Referenciais locais ortonormais dextrógiros:** o sistema local `(x, y, z)` com `(x × y) · z = +1` é mantido invariante sob rotação e espelhamento, garantindo base consistente para extrusão 3D de perfis, rotação de seção transversal (`rollRad`) e cálculo de inércias principais (`Iy`, `Iz`, `Iyz`).
- **Contratos de seção existentes:** `StructuralSection` (`category`, `profileType`, `dimensionsM`, `SectionGeometry` com múltiplos contornos externos e vazios internos, `SectionProperties` em SI) e `rectangularSection()` permanecem prontos para bibliotecas paramétricas, catálogos comerciais e futuras seções DXF (`V0.3.2`).
- **Visualização derivada:** o sistema de camadas analíticas está pronto para receber representação extrudada derivada das seções sem confundir visualização física com o eixo analítico nem fabricar propriedades ausentes.
