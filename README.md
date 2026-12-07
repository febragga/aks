# AKS — Architecture, Knowledge & Structures (`V0.1.0`)

**Structural OpenBIM inspection and analytical preparation for IFC.**  
*Physical precision. Analytical clarity.*

O **AKS** é uma aplicação web independente, derivada seletivamente do **AKG — Architecture, Knowledge & Geometry**, dedicada à interpretação, visualização, preparação, validação e futura análise estrutural de modelos **IFC** (`IFC2x3`, `IFC4` e `IFC4.3` experimental).

> **Escopo honesto da `V0.1.0`:** esta versão entrega a fundação técnica, a identidade complementar do ecossistema AK e o **Structural Workspace** (Modelo Físico, Explorador de Informações Estruturais, Inventário de Dados Analíticos e Diagnóstico Geométrico). **Nenhum solver estrutural é executado** e **nenhum resultado estrutural é simulado** nesta versão.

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
npm install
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
| `npm run brand:assets` | Regenera SVGs paramétricos, favicons, PWA icons, Open Graph e prancha de identidade |

---

## Documentação principal

- [AK_ECOSYSTEM_BRAND_IDENTITY.md](AK_ECOSYSTEM_BRAND_IDENTITY.md) — Identidade visual complementar AKG & AKS
- [ARCHITECTURE.md](ARCHITECTURE.md) — Arquitetura do AKS V0.1.0 e mapa de extração seletiva
- [docs/AKS_SOLVER_ARCHITECTURE.md](docs/AKS_SOLVER_ARCHITECTURE.md) — Pipeline futuro e análise de estratégias de solver (incluindo candidato PyNite)
- [ROADMAP.md](ROADMAP.md) — Roadmap independente do AKS (`V0.1.0` → `V0.4`)
- [HANDOFF.md](HANDOFF.md) — Estado real da entrega, testes executados e próximos passos
