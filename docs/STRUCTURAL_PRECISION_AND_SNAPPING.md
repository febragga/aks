# AKS V0.3.0 — Planos de Construção, Grid, OSNAP e Input Numérico

## 1. Plano de Construção (CPlane) e Grid Estrutural

Implementado em [`cplane.ts`](../aks/src/lib/aks/structural/cplane.ts):
- **Predefinidos:** `World XY`, `World XZ`, `World YZ`, `Top`, `Bottom`, `Front`, `Back`, `Left`, `Right` (sem acoplamento cego entre orientação da câmera e CPlane).
- **Customizados:** por 3 pontos não colineares (`createCPlaneFromThreePoints`, rejeitando pontos colineares ou coincidentes), por deslocamento paralelo ao longo da normal (`offsetCPlane`) e por alinhamento a nó ou barra selecionada (`alignCPlaneToNode`, `alignCPlaneToMember`).
- **Validação matemática:** toda base `(u, v, normal)` é ortonormal dextrógira (`u × v = normal`).
- **Interseção raio–CPlane:** `intersectRayWithCPlane` rejeita raios paralelos ou quase paralelos (`|dir · normal| < 1e-3`), atrás da câmera ou além de `1e6 m`, evitando coordenadas absurdas em vistas rasantes.
- **Grid estrutural:** alinhado ao CPlane ativo, com espaçamento principal, subdivisões, extensão e visibilidade configuráveis. O espaçamento visual adaptativo ao zoom é desacoplado do espaçamento de snapping.

## 2. Structural OSNAP e Política Explícita de Conectividade

Implementado em [`snap.ts`](../aks/src/lib/aks/structural/snap.ts):
- **Modos suportados:** `node`, `endpoint`, `midpoint`, `intersection`, `perpendicular`, `nearest`, `grid`, `origin`, com prioridade determinística e tolerância em pixels de tela (`pixelTolerance`) distinta da tolerância geométrica do modelo (`toleranceM = 1e-8 m`).
- **Interseção 3D real vs cruzamento aparente:** `segmentSegmentClosestPoints` calcula a menor distância 3D entre segmentos. Barras reversas que apenas se cruzam na projeção 2D são explicitamente rejeitadas (`apparentCrossingRejected: true`).
- **Snapping ≠ Conectividade automática:** o snap resolve geometria de captura e devolve um `connectivityHint` conforme a política explícita escolhida pelo usuário:
  1. `connect-existing`: reutiliza o ID do nó capturado.
  2. `independent-node`: cria um novo nó independente na coordenada capturada (sem fusão silenciosa).
  3. `split-and-connect`: divide explicitamente a barra capturada no ponto intermediário e conecta no novo nó criado.

## 3. Restrições de direção

`applyDirectionConstraints` unifica:
- `Ortho`: restringe ao eixo dominante (`U`, `V` ou `Normal`) do CPlane ativo.
- `Axis Lock`: trava ao longo de `X`, `Y`, `Z`, `U`, `V` ou `N`.
- `Plane Lock`: projeta estritamente no plano do CPlane ativo (`w = 0`).
- `Direction Lock`: fixa direção unitária a partir do ponto âncora com distância exata em SI.
- `Polar Tracking`: captura ângulos múltiplos do incremento configurado (`90°`, `45°`, `30°` ou customizado) no CPlane ativo.

## 4. Input Numérico Sem Ambiguidade

Implementado em [`numeric-input.ts`](../aks/src/lib/aks/structural/numeric-input.ts) sem uso de `eval()`:
- Tuplas de coordenadas utilizam `;` como separador para nunca colidir com vírgula decimal (`PT-BR`/`FR`):
  - Absoluto global: `4; 0; 3` ou `4,5; -2,25; 3000 mm`
  - Relativo ao último ponto âncora: `@4; 0; 0` ou `@400 cm; 0; -1,5 m`
  - Local no CPlane ativo: `c:4; 2; 0` ou tupla 2D `4; 2`
  - Distância escalar: `4500 mm`, `350 cm`, `3.5 m`
  - Ângulos: `45 deg`, `45°`, `0.5 rad`
- Entradas mistas (`1,234.5`), `NaN`, `Infinity` ou expressões arbitrárias são rejeitadas deterministicamente.
