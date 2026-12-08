# AKS — aplicação web V0.2.0

Aplicação Next.js independente do AKG. O workspace oferece criação estrutural mínima, inspeção IFC e as vistas **Nós e barras** e **Modelo físico**.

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
npm run benchmark:structural
```

O build de exportação estática usa a variável `GEOGEN_STATIC_EXPORT=1`. Sirva `out/` na raiz do host para disponibilizar `/viewer/` e os runtimes em `/_akg/`. Os testes de navegador usam um build padrão e Chrome com WebGL.

- [Roadmap](../ROADMAP.md)
- [Arquitetura](../ARCHITECTURE.md)
- [Demonstração e relatório V0.2](../docs/v02/TECHNICAL_REPORT.md)
- [Handoff](../HANDOFF.md)
