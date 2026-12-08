# AKS V0.3.0 — Transformações, Topologia e Geradores Paramétricos

## 1. Engine compartilhada de transformações

Todas as transformações operam sobre `resolveAffectedNodesAndMembers(model, entityIds)`, deduplicando nós compartilhados entre múltiplas barras selecionadas para garantir que **nenhum nó seja transformado duas vezes** na mesma operação.

| Operação | Comportamento e garantias |
|---|---|
| `Move` | Translada nós únicos afetados; valida comprimento mínimo de todas as barras; emite diagnóstico `affected-adjacent-members` quando barras adjacentes não selecionadas são deformadas. |
| `Copy` | Gera novos IDs únicos, preserva conectividade interna das barras copiadas, **nunca copia `GlobalId` ou referências IFC** e registra proveniência como cópia autoral (`user`). |
| `Rotate` | Rotação 3D por centro, eixo unitário e ângulo (fórmula de Rodrigues), atualizando `position` e `referenceZ` sem alterar `rollRad` (rotação de seção transversal permanece independente). |
| `Mirror` | Reflexão em plano (`planeOrigin`, `planeNormal`) ou linha no CPlane, com opção `keepOriginal` (`true`/`false`). Recalcula orientação local para manter sempre base **ortonormal dextrógira** (`(x × y) · z = +1`) e diagnostica propriedades direcionais não transformáveis (`non-transferable-property`). |
| `Array` | Modos `Linear`, `Rectangular`, `Spatial` e `Polar` com política explícita `includeOriginal`, limite de segurança (`MAX_ARRAY_ENTITIES = 20.000`), preservação de topologia interna e sem fusão silenciosa de nós coincidentes. |

## 2. Operações topológicas

- **`Split Member`:** suporta `midpoint`, `distance`, `parameter` ($0 < t < 1$), `point` projetado e `equal-segments` ($N$ segmentos iguais). Preserva conectividade nas extremidades, seções, materiais, tipo e orientação. **Bloqueia e diagnostica (`non-transferable-property`)** quando a barra contém cargas, liberações, conexões, apoios distribuídos ou excentricidades (`endOffsetsM`).
- **`Merge Nodes`:** suporta políticas `first`, `last`, `target` e `centroid`. Remapeia barras incidentes, apoios, cargas nodais, conexões e vínculos físicos para o nó sobrevivente. **Bloqueia** se a união colapsar alguma barra existente (`merge-creates-degenerate-member`) ou se houver apoios/cargas conflitantes entre nós distintos (`conflicting-boundary-condition`). Detecta barras duplicadas e permite remoção explícita (`removeDuplicateMembers`).
- **`Delete`:** política explícita `abort` (padrão) ou `cascade-members` (exclui barras incidentes a nós removidos). Em ambos os modos, protege apoios, cargas, liberações, conexões e associações físicas IFC contra exclusão silenciosa (`has-dependencies`).

## 3. Geradores paramétricos complementares

Implementados em [`generators.ts`](../aks/src/lib/aks/structural/generators.ts) (`portal-frame`, `spatial-frame`, `truss-simple`, `truss-warren`):
- `previewGeneratedStructure(spec)` gera nós e barras temporários para pré-visualização 3D em tempo real sem mutar o `StructuralProject`.
- A confirmação cria entidades estruturais reais (`provenance.origin = "parametric"`).
- **Honestidade estrutural:** nenhum gerador fabrica apoios, seções, materiais, cargas ou alega estabilidade estrutural.
