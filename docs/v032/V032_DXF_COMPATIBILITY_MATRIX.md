# AKS V0.3.2 — DXF Format Investigation & Compatibility Matrix

## 1. Estrutura do formato DXF (AutoCAD Drawing Interchange Format)

Um arquivo DXF ASCII consiste em pares ordenados `(groupCode, value)` em linhas alternadas, divididos em seções delimitadas por `(0, SECTION)` … `(0, ENDSEC)` e encerradas por `(0, EOF)`:
1. **`HEADER`**: variáveis globais identificadas por código `9` (`$ACADVER`, `$INSUNITS`, `$MEASUREMENT`, `$EXTMIN`, `$EXTMAX`).
2. **`TABLES`**: definições de camadas (`LAYER`, tabela de nomes/cores/flags), estilos, etc.
3. **`BLOCKS`**: definições nomeadas de blocos (referenciadas por `INSERT`).
4. **`ENTITIES`**: entidades geométricas no espaço do modelo (`67 = 0` ou ausente) ou espaço do papel (`67 = 1`, que deve ser ignorado/sinalizado por padrão em seções transversais).

### 1.1 DXF ASCII vs DXF Binário vs DWG
- **DXF ASCII:** suportado (UTF-8 / Latin-1 / CRLF ou LF).
- **DXF Binário:** inicia pela assinatura de 22 bytes `AutoCAD Binary DXF\r\n\x1a\0`. **Não suportado na V0.3.2**, mas obrigatoriamente detectado no pré-validador de arquivo com mensagem explícita orientando exportar em DXF ASCII.
- **DWG:** formato binário proprietário fora de escopo (rejeitado por extensão e assinatura).

### 1.2 Versões do DXF (`$ACADVER`)
- `AC1009` (R12): não possui `LWPOLYLINE` (usa `POLYLINE` + `VERTEX` + `SEQEND`) e frequentemente omite `$INSUNITS`.
- `AC1014` (R14), `AC1015` (2000), `AC1018` (2004), `AC1021` (2007), `AC1024` (2010), `AC1027` (2013), `AC1032` (2018+): suportam `LWPOLYLINE` e `$INSUNITS`.
- O Rhino exporta frequentemente em R12 (usando `POLYLINE` ou `LINE`) ou 2004/2007 (usando `LWPOLYLINE`, `ARC`, `CIRCLE`, `SPLINE`); o AutoCAD exporta por padrão `LWPOLYLINE` em versões 2000+.

---

## 2. Unidades (`$INSUNITS`)

Códigos oficiais Autodesk DXF no `HEADER`:

| Código `$INSUNITS` | Unidade DXF | Fator para SI (`m`) | Política na V0.3.2 |
|---:|---|---:|---|
| `0` ou ausente | Unitless / Não declarado | `null` | **Confirmação obrigatória pelo usuário** (jamais assumir silenciosamente `mm` ou `m`; usar `$MEASUREMENT` apenas como dica visual, nunca como conversão automática). |
| `1` | Polegadas (`in`) | `0.0254` | Suportado com confirmação explícita na UI. |
| `2` | Pés (`ft`) | `0.3048` | Suportado com confirmação explícita na UI. |
| `4` | Milímetros (`mm`) | `0.001` | Suportado (caso mais comum para seções estruturais). |
| `5` | Centímetros (`cm`) | `0.01` | Suportado. |
| `6` | Metros (`m`) | `1.0` | Suportado. |
| Outros (`3`, `7`–`20`) | Milhas, micrômetros, jardas, etc. | Não suportado ou conversão explícita sob confirmação | Reportar código declarado e exigir seleção de unidade suportada ou rejeitar com diagnóstico claro. |

---

## 3. Sistemas de coordenadas: WCS, OCS, Elevação e Arbitrary Axis Algorithm

### 3.1 Entidades em WCS vs OCS
- **`LINE`** e **`POLYLINE` 3D (flag bit `8`)**: vértices armazenados em **WCS** (`10/20/30`, `11/21/31`).
- **`LWPOLYLINE`**, **`POLYLINE` 2D**, **`ARC`**, **`CIRCLE`**: vértices/centros armazenados em **OCS** (Object Coordinate System) da própria entidade:
  - Direção de extrusão (normal do OCS): códigos `210` ($N_x$), `220` ($N_y$), `230` ($N_z$); padrão `(0, 0, 1)`.
  - Elevação ao longo de $N$: código `38` em `LWPOLYLINE` (ou `30` em `POLYLINE`/`ARC`/`CIRCLE`); padrão `0`.

### 3.2 Arbitrary Axis Algorithm (Autodesk oficial)
Dado o vetor de extrusão normalizado $\mathbf{N} = (N_x, N_y, N_z)$:
1. Se $|N_x| < \frac{1}{64}$ e $|N_y| < \frac{1}{64}$:
   $$\mathbf{A}_x = \text{normalize}(\mathbf{W}_y \times \mathbf{N}), \quad \mathbf{W}_y = (0, 1, 0)$$
2. Caso contrário:
   $$\mathbf{A}_x = \text{normalize}(\mathbf{W}_z \times \mathbf{N}), \quad \mathbf{W}_z = (0, 0, 1)$$
3. Eixo Y do OCS pela regra da mão direita:
   $$\mathbf{A}_y = \text{normalize}(\mathbf{N} \times \mathbf{A}_x)$$
4. Conversão de ponto OCS $(x_{\text{ocs}}, y_{\text{ocs}}, z_{\text{ocs}})$ para WCS:
   $$\mathbf{P}_{\text{wcs}} = x_{\text{ocs}} \mathbf{A}_x + y_{\text{ocs}} \mathbf{A}_y + z_{\text{ocs}} \mathbf{N}$$

Ignorar `210/220/230` ou `38` distorce ou espelha entidades desenhadas em vistas frontais/laterais (ex.: seções desenhadas no plano XZ/YZ no Rhino ou AutoCAD com extrusão `(0, -1, 0)` ou `(0, 0, -1)`).

### 3.3 Projeção para o plano 2D da seção transversal $(y, z)$
Após converter todas as entidades selecionadas para **WCS 3D em metros**:
1. Ajustar plano comum por centróide + normal (via produto vetorial de vetores de arestas não colineares ou PCA/SVD $3\times 3$ dos vértices).
2. Validar planaridade: medir desvio máximo ortogonal $d_{\max} = \max_i |(\mathbf{P}_i - \mathbf{O}) \cdot \mathbf{n}|$. Se $d_{\max} > \varepsilon_{\text{plan}}$, **rejeitar como geometria não coplanar** (nunca achatar silenciosamente geometria 3D não planar!).
3. Definir base ortonormal dextrógira $(\mathbf{u}, \mathbf{v}, \mathbf{n})$ no plano da seção:
   - Se $\mathbf{n} \parallel \pm \mathbf{Z}_{\text{wcs}}$ (plano XY padrão): $\mathbf{u} = (1, 0, 0)$, $\mathbf{v} = (0, 1, 0)$ (mapeando $X_{\text{dxf}} \to y_{\text{seção}}$, $Y_{\text{dxf}} \to z_{\text{seção}}$).
   - Se $\mathbf{n} \parallel \pm \mathbf{Y}_{\text{wcs}}$ (plano XZ): $\mathbf{u} = (1, 0, 0)$, $\mathbf{v} = (0, 0, 1)$.
   - Se $\mathbf{n} \parallel \pm \mathbf{X}_{\text{wcs}}$ (plano YZ): $\mathbf{u} = (0, 1, 0)$, $\mathbf{v} = (0, 0, 1)$.
   - Para plano inclinado arbitrário: derivar $(\mathbf{u}, \mathbf{v})$ determinísticos pelo Arbitrary Axis Algorithm / projeção do eixo global horizontal, preservando escala exata 1:1 (isometria) e registrando na UI que o perfil foi extraído de um plano inclinado.

---

## 4. Matriz de compatibilidade de entidades DXF (V0.3.2)

| Entidade DXF | Escopo V0.3.2 | Códigos de grupo lidos | Conversão geométrica e observações |
|---|---|---|---|
| `LINE` | **Obrigatório (Fase 1)** | `5` (handle), `8` (layer), `67` (space), `10/20/30`, `11/21/31` | Segmento reto 3D em WCS. |
| `LWPOLYLINE` | **Obrigatório (Fase 1)** | `5`, `8`, `67`, `70` (bit 1 = fechado), `38` (elevação), `210/220/230` (OCS), repetidos `10/20` e `42` (bulge) | Sequência de segmentos retos (e arcos quando `bulge ≠ 0`, Fase 2) convertidos de OCS→WCS. Se `bit 1` ativo, fecha último vértice ao primeiro (inclusive respeitando bulge do último vértice). |
| `POLYLINE` (2D) + `VERTEX` + `SEQEND` | **Obrigatório (Fase 1)** | `5`, `8`, `67`, `70` (bits `1` fechado, `8` 3D, `16`/`64` mesh), `30` (elevação), `210/220/230`; por `VERTEX`: `10/20/30`, `42` (bulge), `70` (pular vértices de ajuste/spline `8`/`16`) | Rejeitar/classificar como não suportado se bit `16` ou `64` (malha poligonal/polyface). Suportar `POLYLINE` 2D (OCS) e `POLYLINE` 3D linear (WCS, validada pela planaridade global). |
| `ARC` | **Extensão prioritária (Fase 2)** | `5`, `8`, `67`, `10/20/30` (centro OCS), `40` (raio), `50` (ângulo inicial em graus), `51` (ângulo final em graus, sempre CCW no OCS), `210/220/230` | Discretização adaptativa por flecha máxima (sagitta) $\delta_{\max}$ com limite de cordas por arco; marca `approximated: true` e registra desvio máximo real. Pontos inicial e final exatos garantem conectividade com `LINE`s adjacentes! |
| `CIRCLE` | **Extensão prioritária (Fase 2)** | `5`, `8`, `67`, `10/20/30` (centro OCS), `40` (raio), `210/220/230` | Laço fechado discretizado por flecha máxima / mínimo 64–128 cordas com pontos cardinais; marca `approximated: true`. Ideal para furos circulares ou perfis tubulares. |
| `LWPOLYLINE` / `VERTEX` com `bulge` (`42 ≠ 0`) | **Extensão prioritária (Fase 2)** | `42` = $\tan(\theta/4)$ | Converte par $(P_i, P_{i+1}, b)$ em centro, raio $R = \frac{L}{2 \sin(|\theta|/2)}$ e ângulo varrido $\theta = 4 \arctan(b)$, discretizado por flecha máxima $\delta_{\max}$; marca `approximated: true`. |
| `ELLIPSE` | **Não suportado (inventariado)** | `5`, `8` | Contabilizado no inventário de entidades com aviso explícito (`unsupported-entity: ELLIPSE`). |
| `SPLINE` | **Não suportado (inventariado)** | `5`, `8` | Contabilizado no inventário com aviso explícito (`unsupported-entity: SPLINE`); recomenda-se converter para polilinha/arcos no CAD antes de exportar. |
| `HATCH` | **Não suportado (inventariado)** | `5`, `8` | Contabilizado no inventário (`unsupported-entity: HATCH`) e ignorado na reconstrução de contornos para evitar duplicação com bordas existentes. |
| `INSERT` / `BLOCK` | **Não suportado (inventariado)** | `5`, `8`, `2` (nome do bloco) | Contabilizado no inventário (`unsupported-entity: INSERT`); orientar o usuário a explodir blocos no CAD antes da exportação (evita transformações não-uniformes em blocos aninhados na V0.3.2). |
| `TEXT`, `MTEXT`, `DIMENSION`, `LEADER`, `POINT`, `SOLID`, `3DFACE`, `VIEWPORT`, etc. | **Não suportado (ignorado/inventariado)** | `5`, `8` | Contabilizados no inventário por tipo/layer como entidades não geométricas/não suportadas, sem abortar a importação dos contornos suportados. |

---

## 5. Avaliação comparativa de bibliotecas e recomendação

| Critério | `dxf-parser` (`gdsestimating`) | `dxf-render/parser` (`dxf-kit`) | `@dxfjs/parser` | `dxf` (`bjnortier`) | `dxf-json` | **Parser DXF ASCII próprio em TS (Recomendado)** |
|---|---|---|---|---|---|---|
| **Licença** | MIT | MIT | MIT | MIT | **GPL-3.0 (incompatível)** | **Código proprietário/do projeto (zero restrição)** |
| **Manutenção** | Baixa (`v1.1.2`, sem releases recentes) | Ativa (monorepo focado em renderer) | Moderada/baixa | Baixa | Baixa/moderada | **Controle total no repositório AKS** |
| **Tipagem TS** | `.d.ts` embutidos (parciais/fracos em OCS/elevation) | TS nativo | TS nativo | JS (tipos externos) | TS nativo | **TypeScript estrito 100% alinhado ao domínio** |
| **Tamanho de bundle** | ~188 kB unpacked (~40–50 kB gz) + `loglevel` | Médio (subpath de monorepo) | Pequeno | ~80 kB | Pequeno | **~8–12 kB min (~3–4 kB gz), zero dependências** |
| **Browser & Web Worker** | Sim | Sim | Sim | Sim (depende de bundler) | Sim | **Nativo (Node `--experimental-strip-types`, Browser, Worker, static export)** |
| **DXF Binário** | Não (falha com erro genérico) | Não | Não | Não | Não | **Detecção explícita por sentinel de 22 bytes + diagnóstico claro** |
| **Cobertura `38`, `42`, `70`, `67`, `210/220/230`, `$INSUNITS`** | Parcial (alguns campos ausentes ou inconsistentes entre entidades; exige pós-processamento completo) | Boa | Parcial | Parcial | Boa | **100% determinístico para o subconjunto especificado + inventário exato de entidades não suportadas** |
| **Limites de segurança / AbortSignal / erros por linha** | Não (carrega arquivo inteiro sem teto de entidades/cancelamento) | Não | Não | Não | Não | **Nativo (limite de bytes, entidades, vértices, `AbortSignal`, linha exata do erro)** |

### Recomendação arquitetônica
**Adotar um parser DXF ASCII focado, puro TypeScript e sem dependências externas** em `aks/src/lib/aks/structural/sections/dxf-parser.ts` (~350–450 linhas):
1. O formato DXF ASCII tem gramática extremamente regular (pares `(código inteiro, valor)` em duas linhas); toda a complexidade real da V0.3.2 está no **Arbitrary Axis Algorithm (OCS→WCS), discretização controlada de arcos/bulges, validação de planaridade, grafo de reconstrução topológica, política de tolerâncias/reparos e classificação região/vazios** — nenhuma biblioteca JS/TS resolve essas etapas de engenharia!
2. Elimina dependências abandonadas (`dxf-parser@1.1.2` + `loglevel`) e incompatibilidades de licença (`dxf-json` GPL-3.0).
3. Funciona diretamente no `node --experimental-strip-types --test` (sem build step), no browser, em Web Worker futuro e no build estático (`GEOGEN_STATIC_EXPORT=1`).
4. Permite impor desde a tokenização os limites de segurança (`<= 16 MiB`, `<= 100.000` entidades brutas, `<= 8.192` vértices finais na seção, `AbortSignal`) e produzir um inventário exato de entidades suportadas e não suportadas.

*(Nota para o Codex: antes de iniciar a implementação, confirmar rapidamente se há qualquer razão operacional para encapsular `dxf-parser` como fallback; caso contrário, seguir com o parser próprio puro TypeScript atrás do contrato `parseDxfAscii(content, options)`.)*
