# Validação de materiais

- Módulos e resistências declarados devem ser positivos e finitos. Massa e peso específicos admitem zero explícito. Valores ausentes permanecem ausentes. O limite físico de Poisson é `-1 < ν < 0,5`. Um intervalo de $10^{-10}$ das singularidades é bloqueado como limite numérico. `ν ≥ 0,49` e materiais auxéticos geram aviso.
- A diferença relativa entre grandezas redundantes é calculada em relação a uma previsão coerente. Até 0,5% em $G,K$ ou 2,5% em $\gamma$, o arredondamento é registrado e as entradas originais preservadas. Acima desses limites o grupo relevante fica indisponível, com aviso até 5% e erro acima disso. A interface pede a resolução antes de gravar uma definição editável.
- A comparação de $f_u$ e $f_y$ usa bases equivalentes quando informadas. A disponibilidade elástica, de massa/peso, térmica e de resistência é avaliada por grupo. A prontidão do projeto requer verificação posterior.
- Conversão dimensional inválida, operação que transborda ou perde um valor positivo para zero e relações mal condicionadas bloqueiam os valores atingidos. O avaliador permite configurar a gravidade, com padrão de 9,80665 m/s². Com densidade declarada, o peso é calculado a partir do valor coerente de $\rho g$.

[Verificação matemática](v033/V033_MATHEMATICAL_VERIFICATION.md) · [Testes de engenharia](../aks/tests/material-engine.test.mjs) · [Testes de importação](../aks/tests/ifc-material.test.mjs)
