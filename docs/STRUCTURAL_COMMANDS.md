# AKS V0.3.0 — Comandos, Transações e Undo/Redo

## 1. Arquitetura centralizada de comandos

Toda mutação do `StructuralProject` passa por `executeStructuralCommand(project, modelId, command)` ou `runStructuralTransaction(project, modelId, commands)` em [`commands.ts`](../aks/src/lib/aks/structural/commands.ts). O wrapper `applyStructuralCommand` da V0.2.0 permanece preservado.

### Catálogo de comandos tipados
- **Criação e atualização:** `create-node`, `update-node`, `create-member`, `create-polyline`, `generate-structure`.
- **Transformações:** `move-entities`, `copy-entities`, `rotate-entities`, `mirror-entities`, `array-entities` (`linear`, `rectangular`, `spatial`, `polar`).
- **Topologia:** `split-member` (`midpoint`, `parameter`, `distance`, `point`, `equal-segments`), `merge-nodes` (`first`, `last`, `target`, `centroid`), `delete-node`, `delete-member`, `delete-entities`.
- **Organização e proveniência:** `rename-entity`, `renumber-entities`, `create-group`, `rename-group`, `delete-group`, `assign-group`, `remove-from-group`, `set-group-visibility`, `restore-ifc-entity`.

## 2. Transações atômicas

Comandos compostos (como `create-polyline`, criação de barra com novos nós ou `runStructuralTransaction`) validam cada passo sobre um estado intermediário imutável. Se qualquer passo falhar (por exemplo, segmento abaixo de `toleranceM`), o comando retorna `{ ok: false, error }` sem aplicar qualquer alteração ao `StructuralProject`, impedindo nós órfãos ou referências pendentes.

## 3. Undo / Redo reversível por ChangeSet

Cada transação bem-sucedida gera um `StructuralChangeSet` ([`transactions.ts`](../aks/src/lib/aks/structural/transactions.ts)) contendo apenas as entidades adicionadas, removidas e modificadas (`{ before, after }`).

- `undoStructuralProject` aplica `invertChangeSet(changeSet)`, restaurando exatamente IDs originais, coordenadas em precisão dupla SI, conectividade, grupos, rótulos e registros de modificação IFC.
- `redoStructuralProject` reaplica o `changeSet` original.
- Qualquer novo commit invalida a pilha de Redo.
- Preferências de visualização, câmera, idioma e tema não entram na pilha de Undo do modelo estrutural.
- O histórico é de sessão (máximo configurável, padrão 100 passos) e não é gravado em `*.aks.json`.

## 4. Command Bar e aliases estáveis

A barra de comandos ([`command-bar.ts`](../aks/src/lib/aks/structural/command-bar.ts)) aceita aliases canônicos estáveis em inglês (`Node`, `Member`, `Polyline`, `Move`, `Copy`, `Rotate`, `Mirror`, `Array`, `Split`, `Merge`, `Delete`, `Undo`, `Redo`, `CPlane`, `Grid`, `Ortho`, `Polar`, `OSNAP`, `Generate`, `Group`, `Renumber`, `Cancel`), equivalentes localizados em PT-BR/EN/FR e entrada numérica direta.
