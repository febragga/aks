# V0.3.3 · Verificação após as correções

Base `f88320c`, branch `feat/loads-supports`. A revisão independente da Phase C permanece pendente.

## Orientação

Se $R$ é a rotação plana e $S=\operatorname{diag}(-1,1)$, a extrusão aplica $R(b) S R(a)$ quando há reflexão. Como $S R(a)=R(-a)S$, o tensor pode usar primeiro a reflexão e depois o ângulo efetivo $b-a$. Sem reflexão o ângulo é $b+a$. A integração independente do triângulo transformado usa quadratura exata de segunda ordem nas três arestas.

## Evidência IFC

O teste STEP distingue categoria explícita, sugestão por nome e modelo constitutivo. Casos IFC4 em três idiomas verificam categoria e disponibilidade. O caso IFC2x3 com categoria ausente preserva os módulos e requer confirmação de idealização. Madeira e alvenaria não recebem isotropia automática. Material declarado apenas no vínculo físico produz diagnóstico sem atribuição analítica.

[Correções](V033_POST_REVIEW_FIXES.md) · [Resultados de regressão](V033_FIX_REGRESSION_REPORT.md)
