# AKS — aplicação web V0.3.3

Aplicação Next.js independente do AKG. O workspace oferece autoria de nós e barras, seções paramétricas e importadas de DXF, inspeção IFC e visualização analítica e física derivada.

## Executar

Com Node.js 22.14 ou compatível, execute nesta pasta:

```sh
npm ci
npm run dev
```

Abra a [página local](http://localhost:3000). Os exemplos IFC incorporados usam arquivos sintéticos. Projetos manuais podem ser salvos como `*.aks.json`.

## Verificar

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:aks
npm run test:structural:browser
npm run test:modeler:browser
npm run test:sections:browser
npm run test:custom-sections:browser
npm run benchmark:structural
npm run benchmark:sections
npm run benchmark:custom-sections
```

O build de exportação estática usa a variável `GEOGEN_STATIC_EXPORT=1`. Sirva `out/` na raiz do host para disponibilizar `/viewer/` e os runtimes em `/_akg/`. Os testes de navegador usam um build padrão e Chrome com WebGL.

- [Roadmap](../ROADMAP.md)
- [Arquitetura](../ARCHITECTURE.md)
- [Demonstração e relatório V0.2](../docs/v02/TECHNICAL_REPORT.md)
- [Section Engine, exemplos e workflow](../docs/SECTION_ENGINE.md)
- [Relatório técnico V0.3.1](../docs/v031/TECHNICAL_REPORT.md)
- [Custom Sections, exemplos e fluxo DXF](../docs/CUSTOM_SECTION_ENGINE.md)
- [Relatório técnico V0.3.2](../docs/v032/TECHNICAL_REPORT.md)
- [Handoff](../HANDOFF.md)
