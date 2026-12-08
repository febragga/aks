# Baseline da V0.3.2

A branch local `feat/custom-sections` parte de `534a319` com a V0.3.1 no working tree e os cinco documentos de preparação do Gemini em `docs/v032/`. A execução anterior à implementação confirmou 99/99 testes e a presença do corpus IFC independente no diretório local ignorado pelo Git.

O parser ASCII focado permite limitar memória, contagem e sintaxe antes de converter coordenadas, sem incluir uma biblioteca que precise ser complementada para OCS, curvas e topologia. A interface usa a Biblioteca de seções, um worker dedicado e as transações existentes. O núcleo de propriedades, o schema nativo, a cena IFC e a extrusão permanecem nos contratos usados pela V0.3.1.

A implementação usa tolerância de coincidência numérica separada da tolerância de reparo. O reparo associa apenas candidatos sem alternativas dentro da distância escolhida. A flecha de tesselação é limitada também em função do raio, para que círculos pequenos tenham precisão compatível com o teste independente. A origem computacional é transladada para perto da geometria e o referencial gravado permite recuperar o posicionamento CAD.
