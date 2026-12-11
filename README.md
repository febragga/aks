# AKS — Architecture, Knowledge & Structures

**V0.4.2 · Analytical Surface Core**

*Physical precision. Analytical clarity.*

O AKS cria, valida e inspeciona modelos estruturais tridimensionais localmente no navegador. A V0.4.2 integra modelagem interativa 1D/2D (nós, barras, superfícies planares com aberturas, CPlane, OSNAP, seções paramétricas e DXF), materiais constitutivos, apoios, liberações, carregamentos, Dual View System (`Physical`, `Analytical`, `Overlay`, `Split`), Structural Validation Engine (`67` regras determinísticas) e Connectivity & Stability Engine sobre um núcleo estrutural independente em SI (`*.aks.json`) e importação OpenBIM (`IFC2x3`, `IFC4`, `IFC4.3` experimental). A transferência de cargas superficiais (`V0.4.3`), a malha FEM (`V0.4.4`), a interface de solver (`V0.4.5`), o solver linear (`V0.5.0`) e os resultados (`V0.6.0`) seguem no roadmap (`solverReady: false`).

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
| `npm test` | Suíte unitária completa (`217` testes em `30` arquivos: IFC, Knowledge Engine, Clash Math Core, Structural Core, Modeler, Sections, DXF, Materials, Loads & Supports, Dual View, Validation, Connectivity, Surfaces e Roadmap) |
| `npm run build` | Build de produção Next.js (`GEOGEN_STATIC_EXPORT=1 npm run build` para exportação estática) |
| `npm run test:surfaces:browser` | Verificação Playwright + Axe da V0.4.2 (superfícies planares, aberturas, vínculos e Dual View) |
| `npm run test:connectivity:browser` | Verificação Playwright + Axe da V0.4.1 (grafo de conectividade, merge/split, rigid links e triagem) |
| `npm run test:validation:browser` | Verificação Playwright + Axe da V0.4.0 (Structural Validation Workspace, 67 regras e Readiness Gate) |
| `npm run test:dual-view:browser` | Verificação Playwright + Axe da V0.3.5 (Split, Overlay, Discrepancy Inspector, PT/EN/FR, claro/escuro) |
| `npm run test:roadmap:browser` | Verificação da Roadmap UI (`/#roadmap`, 39 marcos, PT/EN/FR, claro/escuro, Axe) |
| `npm run brand:assets` | Regenera SVGs paramétricos, favicons, PWA icons, Open Graph e prancha de identidade |

---

## Documentação principal

- [AK_ECOSYSTEM_BRAND_IDENTITY.md](AK_ECOSYSTEM_BRAND_IDENTITY.md) — Identidade visual complementar AKG & AKS
- [ARCHITECTURE.md](ARCHITECTURE.md) — Arquitetura e mapa de extração seletiva
- [Núcleo estrutural](docs/STRUCTURAL_CORE.md) — Contratos, comandos, referências e evolução
- [Dual View System (V0.3.5)](docs/DUAL_VIEW_SYSTEM.md) — Arquitetura multi-viewport, câmeras sincronizadas, seleção cruzada e discrepâncias
- [Revisão independente V0.3.5](docs/v035/V035_REVIEW.md) — Auditoria Phase C, oráculos, benchmarks, `FIX-M05` e avaliação de release
- [Structural Validation Engine (V0.4.0)](docs/v040/V040_TECHNICAL_REPORT.md) — 49 regras base, correções transacionais e Readiness Gate
- [Connectivity & Stability Engine (V0.4.1)](docs/v041/V041_TECHNICAL_REPORT.md) — Grafo topológico, merge/split com conservação de cargas, rigid links e triagem de mecanismos
- [Analytical Surface Core (V0.4.2)](docs/v042/V042_TECHNICAL_REPORT.md) — Superfícies planares nativas, aberturas, vínculos 0D–1D–2D e [Handoff V0.4.3](docs/v042/V042_FINAL_HANDOFF_TO_V043.md)
- [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md) — Pipeline futuro e análise de estratégias de solver (incluindo candidato PyNite)
- [ROADMAP.md](ROADMAP.md) — Roadmap do AKS até a V1.0
- [HANDOFF.md](HANDOFF.md) — Estado real da entrega, testes executados e próximos passos

## Demonstração local

- [Criar estrutura](http://localhost:3000/viewer?project=new). Use **Adicionar nó**, **Adicionar barra** e **Salvar projeto AKS**.
- [IFC analítico e físico](http://localhost:3000/viewer?sample=analytical). Alterne **Nós e barras** e **Modelo físico**. Inspecione M2 e ative **Eixos locais** em **Visibilidade analítica**.
- [IFC físico](http://localhost:3000/viewer?sample=physical). Abra **Nós e barras** e consulte **Diagnósticos**.
- [Pórtico espacial](http://localhost:3000/viewer?example=spatial) e [estrutura desconectada](http://localhost:3000/viewer?example=disconnected). Exemplos sintéticos de geometria e topologia.
