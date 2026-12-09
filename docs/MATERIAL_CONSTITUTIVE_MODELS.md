# Modelos constitutivos

A V0.3.3 calcula elasticidade linear isotrópica em dupla precisão. Após o checkpoint, os pares em ordem de precedência são `(E, ν)`, `(E, G)`, `(G, ν)`, `(K, G)`, `(E, K)` e `(K, ν)`. A expansão mantém a verificação dos limites físicos e de constantes redundantes.

| Quantidade | Relação |
|---|---|
| $G$ | $E/[2(1+\nu)]$ |
| $K$ | $E/[3(1-2\nu)]$ |
| $\lambda$ | $K-2G/3$, calculado na forma equivalente $G\nu/(0{,}5-\nu)$ para reduzir cancelamento |
| $\nu$ de $E,G$ | $(E/G)/2-1$ |
| $E$ de $G,\nu$ | $2G(1+\nu)$ |
| $E,\nu$ de $K,G$ | $9KG/(3K+G)$, $(3K-2G)/(2(3K+G))$, calculados com razões escaladas |
| $\nu,G$ de $E,K$ | $(3K-E)/(6K)$, $3KE/(9K-E)$ com $0 < E < 9K$ |
| $E$ de $K,\nu$ | $3K(1-2\nu)$ |
| $\gamma$ | $\rho g$ |

O gráfico representa $\sigma=E\varepsilon$ entre −2 e +2 ‰. Os valores de resistência permanecem declarados e podem registrar a base média, nominal, característica ou de cálculo. A conversão de bases e os fatores normativos exigem métodos futuros. [Relações de elasticidade de A. F. Bower](https://solidmechanics.org/Text/Chapter3_2/Chapter3_2.php)

`constitutiveModel` permite registrar ortotropia, anisotropia, plasticidade, concreto fissurado, não linearidade, compósitos, dependência temporal e térmica. `extendedParameters` reserva valores adicionais para futuras versões. Esses modelos ficam indisponíveis para cálculo. Madeira, alvenaria e compósitos cadastrados podem receber uma idealização isotrópica por escolha explícita, que gera diagnóstico. Composições documentadas no IFC permanecem indisponíveis para a avaliação homogênea.
