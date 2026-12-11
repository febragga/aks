# Seções e materiais de superfície

`SurfaceSection` representa uma seção homogênea de espessura constante em metros. ID, nome, proveniência, hipóteses e metadados pertencem à seção. O material é uma referência da biblioteca existente, separada do catálogo de seções transversais de barras. Alterar uma seção afeta todas as superfícies que a usam. A biblioteca permite criar, editar, duplicar e excluir seções. A exclusão verifica referências. Excluir material em uso exige substituição no mesmo comando.

A Material Engine fornece E, ν, G, massa específica, peso específico, coeficiente térmico e resistências declaradas. A caracterização linear usa constantes coerentes e um modelo isotrópico suportado. A rigidez teórica da placa fina é D = Eh³ / [12(1 − ν²)] em N·m. Massa superficial é ρh e volume geométrico é A_líquida h. A massa total é ρV. Peso superficial informativo usa γh em N/m². Nenhum desses valores gera carregamentos.

Na referência hipotética de 6 × 4 m, h = 0,12 m, E = 30 GPa, ν = 0,20 e ρ = 2.500 kg/m³, obtêm-se 2,88 m³, 7.200 kg, 300 kg/m² e D = 4.500.000 N·m. Com abertura passante de 1 × 2 m a área líquida é 22 m², o volume 2,64 m³ e a massa 6.600 kg.

O contrato futuro deve distinguir matrizes constitutivas de membrana, flexão e cisalhamento transversal, acoplamento membrana–flexão, integração ao longo da espessura e orientação de cada camada. Lajes nervuradas, multicamadas, fissuradas, ortotrópicas, não lineares ou de espessura variável requerem idealização específica. A V0.4.2 não implementa modificadores de rigidez, formulações ou dimensionamento.
