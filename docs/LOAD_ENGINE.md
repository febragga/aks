# Motor de cargas

`structural/loads/` separa coordenadas, vão, resultantes, consulta, comandos e leitura IFC. `point` expressa força e/ou binário em nó ou posição na barra. `line` expressa força e/ou binário por metro, com extremos de intensidade independentes e intervalo de aplicação. `temperature` guarda variação uniforme e gradientes opcionais. `self-weight` declara gravidade e escopo. Os tipos históricos `surface` e `displacement` permanecem disponíveis para inspeção.

A autoria exige um caso existente. Valores mecânicos usam N, N·m, N/m, N·m/m, N/m translacional e N·m/rad rotacional. Comprimentos usam m, aceleração m/s² e variações térmicas K. O editor converte kN, kgf e tf nas grandezas mecânicas correspondentes. A origem do documento é o polo do momento global.

Ações existentes são reavaliadas após mudanças de geometria e de definições compartilhadas. Cada consulta distingue contribuição calculada, advertência e avaliação indisponível. [Contrato](v034/V034_LOADS_DATA_CONTRACT.md) · [Resultantes](LOAD_RESULTANTS.md)
