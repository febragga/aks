# AKS — Architecture, Knowledge & Structures

**V0.3.5 · Dual View System**

*Physical precision. Analytical clarity.*

O AKS cria, prepara e inspeciona modelos estruturais tridimensionais localmente no navegador. A V0.3.5 integra modelagem interativa (CPlane, OSNAP, seções paramétricas e DXF), materiais constitutivos, apoios, liberações, carregamentos e visualização dupla coordenada (`Physical`, `Analytical`, `Overlay`, `Split`) sobre um núcleo estrutural independente em SI (`*.aks.json`) e importação OpenBIM (`IFC2x3`, `IFC4`, `IFC4.3` experimental). A validação pré-cálculo (`V0.4.0`), o solver linear (`V0.5.0`) e os resultados (`V0.6.0`) seguem no roadmap (`solverReady: false`).

---

## Ecossistema AK

- **AKG — Architecture, Knowledge & Geometry:** identidade azul aço (`#24668B` / `#B5DAF2`) · símbolo **Seção Triádica** (*Triadic Section*, preservado integralmente).
- **AKS — Architecture, Knowledge & Structures:** identidade vermelho mineral (`#9E3B3E` / `#E5B2B3`) · símbolo **Triadic Structural Complement** (derivado do espaço negativo externo do AKG, formando um quadrado exato `52 × 52 u` quando combinados).

Consulte [AK_ECOSYSTEM_BRAND_IDENTITY.md](AK_ECOSYSTEM_BRAND_IDENTITY.md) e a prancha digital em [docs/brand/ak-ecosystem-identity-board.html](docs/brand/ak-ecosystem-identity-board.html).

---

## Desenvolvimento local (`aks/`)

Requisitos: Node.js `>= 22.14.0`.

```bash
cd aks
npm ci
npm run dev
```

### Scripts principais

| Comando | Finalidade |
|---|---|
| `npm run dev` | Prepara runtimes locais (`web-ifc` WASM + worker geométrico) e inicia o servidor Next.js |
| `npm run typecheck` | Verificação TypeScript estrita (`tsc --noEmit`) |
| `npm run lint` | Verificação ESLint (`eslint`) |
| `npm test` | Suíte unitária completa (`184` testes: IFC, Knowledge Engine, Clash Math Core, Structural Core, Modeler, Sections, DXF, Materials, Loads & Supports, Dual View, Roadmap) |
| `npm run build` | Build de produção Next.js (`GEOGEN_STATIC_EXPORT=1 npm run build` para exportação estática) |
| `npm run test:dual-view:browser` | Verificação Playwright + Axe da V0.3.5 (Split, Overlay, Discrepancy Inspector, PT/EN/FR, claro/escuro) |
| `npm run test:rendering:browser` | Verificação de cache LRU, ciclos de layout e restauração nativa `WEBGL_lose_context` |
| `npm run test:roadmap:browser` | Verificação da Roadmap UI (`/#roadmap`, 19 marcos, PT/EN/FR, claro/escuro, Axe) |
| `npm run benchmark:dual-view` | Benchmarks de renderização e buffers incrementais (`FIX-M05`, `100 / 1.000 / 10.000` barras) |
| `npm run brand:assets` | Regenera SVGs paramétricos, favicons, PWA icons, Open Graph e prancha de identidade |

---

## Documentação principal

- [AK_ECOSYSTEM_BRAND_IDENTITY.md](AK_ECOSYSTEM_BRAND_IDENTITY.md) — Identidade visual complementar AKG & AKS
- [ARCHITECTURE.md](ARCHITECTURE.md) — Arquitetura e mapa de extração seletiva
- [Núcleo estrutural](docs/STRUCTURAL_CORE.md) — Contratos, comandos, referências e evolução
- [Dual View System (V0.3.5)](docs/DUAL_VIEW_SYSTEM.md) — Arquitetura multi-viewport, câmeras sincronizadas, seleção cruzada e discrepâncias
- [Revisão independente V0.3.5](docs/v035/V035_REVIEW.md) — Auditoria Phase C, oráculos, benchmarks, `FIX-M05` e avaliação de release
- [Arquitetura preliminar V0.4.0](docs/v040/V040_PRELIMINARY_ARCHITECTURE.md) — Preparação do Structural Validation Engine
- [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md) — Pipeline futuro e análise de estratégias de solver (incluindo candidato PyNite)
- [ROADMAP.md](ROADMAP.md) — Roadmap do AKS até a V1.0
- [HANDOFF.md](HANDOFF.md) — Estado real da entrega, testes executados e próximos passos

## Demonstração local

- [Criar estrutura](http://localhost:3000/viewer?project=new). Use **Adicionar nó**, **Adicionar barra** e **Salvar projeto AKS**.
- [IFC analítico e físico](http://localhost:3000/viewer?sample=analytical). Alterne **Nós e barras** e **Modelo físico**. Inspecione M2 e ative **Eixos locais** em **Visibilidade analítica**.
- [IFC físico](http://localhost:3000/viewer?sample=physical). Abra **Nós e barras** e consulte **Diagnósticos**.
- [Pórtico espacial](http://localhost:3000/viewer?example=spatial) e [estrutura desconectada](http://localhost:3000/viewer?example=disconnected). Exemplos sintéticos de geometria e topologia.
