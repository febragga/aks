# AKS — Architecture, Knowledge & Structures

**V0.2.0 · Unified Structural Analytical Core**

*Physical precision. Analytical clarity.*

O AKS cria e inspeciona estruturas tridimensionais localmente no navegador. A V0.2.0 usa um núcleo estrutural independente em SI para projetos autorais e para as referências analíticas suportadas de IFC2x3, IFC4 e IFC4.3 experimental. A análise estrutural e os resultados estão no roadmap.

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
| `npm test` | Suíte unitária (IFC, Knowledge Engine, Clash Math Core, Structural Explorer, Analytical Inventory, Precision, i18n) |
| `npm run build` | Build de produção Next.js |
| `npm run test:aks` | Regressão de navegador e Axe da V0.1 |
| `npm run test:structural:browser` | Fluxos V0.2 no Chrome, incluindo tablet emulado e Axe |
| `npm run benchmark:structural` | Benchmarks sintéticos do núcleo e de importação IFC |
| `npm run brand:assets` | Regenera SVGs paramétricos, favicons, PWA icons, Open Graph e prancha de identidade |

---

## Documentação principal

- [AK_ECOSYSTEM_BRAND_IDENTITY.md](AK_ECOSYSTEM_BRAND_IDENTITY.md) — Identidade visual complementar AKG & AKS
- [ARCHITECTURE.md](ARCHITECTURE.md) — Arquitetura e mapa de extração seletiva
- [Núcleo estrutural](docs/STRUCTURAL_CORE.md) — Contratos, comandos, referências e evolução
- [Relatório técnico e demonstração V0.2](docs/v02/TECHNICAL_REPORT.md) — Testes, métricas, limitações e capturas
- [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md) — Pipeline futuro e análise de estratégias de solver (incluindo candidato PyNite)
- [ROADMAP.md](ROADMAP.md) — Roadmap do AKS até a V1.0
- [HANDOFF.md](HANDOFF.md) — Estado real da entrega, testes executados e próximos passos

## Demonstração local

- [Criar estrutura](http://localhost:3000/viewer?project=new). Use **Adicionar nó**, **Adicionar barra** e **Salvar projeto AKS**.
- [IFC analítico e físico](http://localhost:3000/viewer?sample=analytical). Alterne **Nós e barras** e **Modelo físico**. Inspecione M2 e ative **Eixos locais** em **Visibilidade analítica**.
- [IFC físico](http://localhost:3000/viewer?sample=physical). Abra **Nós e barras** e consulte **Diagnósticos**.
- [Pórtico espacial](http://localhost:3000/viewer?example=spatial) e [estrutura desconectada](http://localhost:3000/viewer?example=disconnected). Exemplos sintéticos de geometria e topologia.
