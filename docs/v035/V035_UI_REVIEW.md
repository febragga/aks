# AKS V0.3.5 — UI/UX, Accessibility & Visual Evidence Review (Phase C)

- **Escopo verificado:** Presets (`Physical`, `Analytical`, `Overlay`, `Split H/V`), barra de controle por pane, divisor redimensionável ARIA, maximização/restauração, vinculação de câmeras, controles de opacidade/shading/clipping/rótulos, Discrepancy Inspector, Roadmap UI (`/#roadmap`), temas claro e escuro, idiomas `PT-BR`, `EN` e `FR`.
- **Conformidade de identidade visual:** Preserva integralmente a identidade **AKS Vermelho Mineral** (`#9E3B3E` claro / `#E5B2B3` escuro), símbolo *Triadic Structural Complement* e tokens CSS nativos com `@base-ui/react`, sem dependência visual de SaaS genérico ou tokens residuais azuis do AKG.

---

## 1. Inspeção Visual de Evidências & Refinamentos Aplicados

Todas as capturas de tela da V0.3.5 foram inspecionadas diretamente durante a Phase C:

| Evidência (`docs/v035/evidence/`) | Idioma / Tema / Viewport | Avaliação inicial Phase C | Ação tomada | Estado final |
|---|---|---|---|---|
| `desktop-split-pt-light.png` | `PT-BR` · Claro · `1440×900` | Split limpo, divisor central visível, hierarquia de controles clara, legenda e barras legíveis | Nenhuma necessária | **Aprovado** |
| `desktop-overlay-pt-light.png` | `PT-BR` · Claro · `1440×900` | Modelo físico semitransparente sobre modelo analítico com excelente legibilidade de nós, barras e cargas | Nenhuma necessária | **Aprovado** |
| `desktop-ifc-material-mismatch.png` | `PT-BR` · Claro · `1440×900` | **Defeito (`REV-DV04`):** `.aks-pane-bar` colidia com `.akg-selection-bar` ao selecionar elemento IFC em Split | **`FIX-DV04`** em `aks/app/globals.css:9618` + nova captura | **Aprovado pós-fix** |
| `touch-en-dark.png` | `EN` · Escuro · `768×1024` (touch) | Layout responsivo de tablet limpo, contraste adequado em modo escuro, `0px` overflow | Nenhuma necessária | **Aprovado** |
| `touch-fr-light.png` | `FR` · Claro · `375×812` (touch) | **Defeito (`REV-DV05`):** rótulo `Ombrage` e `<select>` colados horizontalmente em `.aks-dual-fields` | **`FIX-DV05`** em `aks/app/globals.css:9591` + nova captura | **Aprovado pós-fix** |
| `webgl-restored-split.png` | `PT-BR` · Claro · `1440×900` | Split View restaurado integralmente após `WEBGL_lose_context` → `restoreContext()` | Confirmado em Next.js e Static | **Aprovado** |

---

## 2. Acessibilidade (WCAG 2.2 AA / `@axe-core/playwright`) & Teclado

- **Violações Axe-core (`wcag2a`, `wcag2aa`, `wcag22aa`):** **`0` violações** em todos os estados verificados (`desktop-pt-light`, `touch-en-dark`, `touch-fr-light`, além da Roadmap UI em `PT-BR` claro desktop, `FR` escuro tablet e `EN` escuro mobile, tanto em build Next.js quanto em exportação estática).
- **Divisor interno de Split View:** opera como separador ARIA com suporte a teclado, ponteiro e captura de arraste, sem interferir no `react-resizable-panels` dos painéis laterais.
- **Overflow horizontal em telas estreitas:** **`0px`** em `768×1024` e `375×812`.
- **Paridade linguística (`PT-BR`, `EN`, `FR`):** todas as chaves da barra Dual View, presets, rótulos de câmera, Discrepancy Inspector e Roadmap UI (19 marcos) verificadas sem strings não traduzidas.

---

## 3. Auditoria da Roadmap UI (`/#roadmap`)

- Verificada via `aks/tests/roadmap.test.mjs` e `npm run test:roadmap:browser` (Next.js e Static):
  - **19 marcos** em **5 macrofases**, em sincronismo 1:1 com [ROADMAP.md](../../ROADMAP.md).
  - `V0.3.5 — Dual View System` promovida para **`implemented`** com limitações documentadas e links para os relatórios da Phase C.
  - Etapas MEP (`V0.7.1`–`V0.7.4`) preservadas como **`planned`**.
  - Abertura direta por `/#roadmap`, fechamento por botão e `Escape`, limpeza de hash, temas claro/escuro e `0` violações Axe.

---

## 4. Limitações de UX Documentadas

1. **Validação touch apenas em emulação (`REV-DV08`):** gestos multi-touch (pinça, órbita com dois dedos, arraste do divisor em Safari iPadOS / Chrome Android) requerem verificação em tablet físico.
2. **Tampas técnicas de corte (`REV-DV06`):** cortes independentes por pane ocultam corretamente o volume cortado sem renderizar tampas preenchidas individuais.
