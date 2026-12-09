# Peso próprio

O projeto guarda uma ação de modelo com caso, vetor global de aceleração, fator e escopo. O padrão da interface é [0,0,−9.80665] m/s². O motor usa densidade de massa ρ e área A efetivas para formar massa por metro ρ A, intensidade q = fator ρ A g e força total q L.

A expansão em memória gera um registro por barra com identidade construída a partir de ação e barra. O registro inclui caso, definição de material e seção, revisões disponíveis, vão, densidade, área, massa, intensidade e força. Edições imutáveis nas definições ou nos nós produzem nova consulta. Um dado essencial indisponível produz diagnóstico por barra.

O Command Bus rejeita sobreposição de escopos no mesmo caso. A consulta de combinação sinaliza contribuições sobrepostas ativas e conserva os vetores de gravidade independentes. Fatores de combinação zero deixam de contribuir. [Combinações](LOAD_CASES_AND_COMBINATIONS.md)
