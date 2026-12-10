# Handoff para revisão independente da V0.3.5

Use `feat/dual-view-system` sobre `63892bc`. Leia o [relatório técnico](TECHNICAL_REPORT.md), os [oráculos](V035_GEOMETRIC_VERIFICATION.md) e os [benchmarks](../RENDERING_BENCHMARKS.md). A V0.3.5 está com revisão pendente no roadmap de 19 marcos.

1. Rode `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:dual-view:browser` e `npm run test:rendering:browser` em `aks/`.
2. Repita com `GEOGEN_STATIC_EXPORT=1` no build e `AKS_TEST_STATIC=1` nos scripts Playwright. Use a mesma versão do navegador de referência quando comparar tempos.
3. Refaça os oráculos de orientação, corte e escala em uma fonte independente. Confira o arquivo IFC sintético de discrepância e as ausências de associação. Tente seleção e isolamento com duas panes físicas de aparências diferentes.
4. Reproduza os três tamanhos do benchmark em dispositivo real com GPU. Verifique os tempos de frame no orbit e pan, a legibilidade em tablet físico e a restauração do contexto após ciclos de troca de modelo.

Para V0.4.0, mantenha o domínio de validação separado do inspector geométrico. A fonte de dados continua sendo o projeto. O slot visual de validação será utilizado quando houver resultados reais da etapa.
