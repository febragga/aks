# AKS V0.3.5 — GPU Resource, Lifecycle & Context Restoration Review (Phase C)

- **Stack verificado:** `three@0.187.0`, `@react-three/fiber@9.8.2`, Chromium `159.0.8154.59` / Edge `158.0.4370.61` sob ANGLE SwiftShader.
- **Objetivo:** Auditar contextos WebGL, descarte de geometrias/materiais/texturas, atributos instanciados, caches limitados e recuperação real após perda de contexto.

---

## 1. Arquitetura de Contexto WebGL & Passes

| Aspecto | Estado verificado | Evidência |
|---|---|---|
| Quantidade de contextos WebGL | **1** (`<canvas>` único) | Mantido em `Physical`, `Analytical`, `Overlay`, `Split H`, `Split V`, maximização e restauração. |
| Passes por quadro | `1` (Single/Overlay) ou `2` (Split) | Loop manual em `viewport-cameras.ts` com `setViewport`, `setScissor`, `setScissorTest(true)` e `clearDepth()`. |
| Desmontagem do Canvas ao alternar layout | **Não ocorre** | Verificado em `verify-dual-view.mjs` (mesma instância de canvas preservada em todas as trocas). |
| Compartilhamento de geometrias | **Ativo via `GeometryResourceRegistry`** | Prismas unitários compartilhados por chave de definição + reflexão com contagem de referência explícita. |
| Atributos de cor por pane | **Sob demanda (`distinctColors`)** | Criado apenas quando shading ou visibilidade de seleção (`FIX-DV02`) divergem entre panes, com descarte explícito quando não necessário. |

---

## 2. Auditoria de `three@0.187.0` (`updateRanges` e `webglcontextrestored`)

A inspeção direta do código-fonte instalado (`aks/node_modules/three/src/renderers/webgl/WebGLAttributes.js:147`) confirmou:
1. O renderer limpa `attribute.clearUpdateRanges()` automaticamente imediatamente após `gl.bufferSubData(...)`, evitando acúmulo de intervalos de upload entre quadros.
2. Em `webglcontextrestored`, o `WebGLRenderer` recria os objetos WebGL internos e reenvia os buffers ainda vivos em `BufferGeometry` e `InstancedBufferAttribute`.

---

## 3. Teste Nativo de Perda e Restauração de Contexto (`WEBGL_lose_context`)

Executado em `npm run test:rendering:browser` (Next.js e exportação estática `GEOGEN_STATIC_EXPORT=1`) com extensão nativa `WEBGL_lose_context`:

| Etapa do ensaio (`rendering-browser.json`) | Geometrias (`renderer.info`) | Texturas | Draw Calls | Triângulos | Observação |
|---|---:|---:|---:|---:|---|
| Antes da perda de contexto (Split + ciclos de layout) | `15` | `1` | `18` | `3.900` | Estado nominal estável |
| Após `loseContext()` → `restoreContext()` | `13` | `1` | `19` | `3.912` | Cena Split restaurada visualmente (`webgl-restored-split.png`), `0` erros de console/página |

---

## 4. Ciclos de Troca e Reabertura de Modelos & Limites de Cache

### 4.1 Troca de Modelo Nativo (`rendering-browser.json`)
- Modelo A (inicial): **`15` geometrias**, `1` textura, `15` draw calls, `3.190` triângulos.
- Troca para Modelo B (menor): **`12` geometrias**, `1` textura, `12` draw calls, `2.028` triângulos (geometrias do Modelo A descartadas corretamente).
- Reabertura do Modelo A: **`15` geometrias**, `1` textura, `15` draw calls, `3.190` triângulos (contagem exata recuperada — **sem vazamento acumulativo de `BufferGeometry` ou `Texture`**).

### 4.2 Política de Limite do `LoadGraphicsCache`
- Evicção **LRU** controlada simultaneamente por número de entradas e teto estimado de bytes.
- Em `10.000` barras com dois casos (`290.000` + `72.500` segmentos): consumo estimado de **`13.384.444 bytes` (`12,76 MiB`)**, estável após múltiplos ciclos de alternância.
- Após `dispose()` / troca de projeto: **`bytesAfterDispose === 0`** e `disposed_geometries_zero === true` confirmados pelo oráculo independente.

---

## 5. Riscos e Limitações de Recursos

1. **Memória física de VRAM não medida diretamente:** o WebGL em navegador não expõe telemetria física de VRAM; a auditoria combina `renderer.info.memory`, estimativa de bytes de `TypedArray` no cache e contadores de registro de geometria.
2. **Sem validação em GPU dedicada física:** contadores de chamadas (`17` draw calls em Split `10.000` barras) e memória indicam baixa sobrecarga de driver, mas o comportamento térmico e de throughput em placas dedicadas e GPUs móveis (iPadOS/Android) ainda precisa de medição física (`REV-DV08`).
