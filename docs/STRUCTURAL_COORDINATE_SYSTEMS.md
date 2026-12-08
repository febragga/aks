# Referenciais estruturais

O projeto armazena XYZ Z-up em metros. Para a barra de A a B, `x = (B − A) / |B − A|`. O vetor de referência é interpretado como indicação do eixo local z. Calcula-se `y = normalizar(zRef × x)` e `z = x × y`. Isso ajusta a referência transversal ao plano perpendicular à barra.

Uma referência ausente, nula ou quase paralela usa o eixo cartesiano menos alinhado com x, com regra fixa para empates. Nessa situação o quadro é derivado. Uma referência declarada degenerada gera diagnóstico. A rotação de seção positiva segue a regra da mão direita em torno de x. Segmentos com comprimento menor ou igual à tolerância não possuem quadro válido.

A importação preserva a orientação IFC quando declarada e utilizável. Positionamentos locais aninhados, contexto de representação e origem visual são tratados como operações distintas. A visualização converte `(x, y, z)` para `(x, z, −y)` e subtrai a origem de cena. O domínio guarda valores de precisão dupla. A cena pode usar buffers Float32 localmente.
