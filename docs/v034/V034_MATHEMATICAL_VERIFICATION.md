# V0.3.4 · Verificação matemática

As referências abaixo foram calculadas por multiplicação direta, área do diagrama, centroide escalar ou produto vetorial. `aks/tests/loads-engine.test.mjs` compara as grandezas em SI.

| Fixture | Cálculo independente | Valor esperado |
| --- | --- | --- |
| 01 · Peso próprio | 7850 × 0,02 × 3 × 9,80665 | 157 kg/m, 471 kg, qz = −1539,64405 N/m, Fz = −4618,93215 N |
| 02 · Uniforme | Retângulo de base 6 m e intensidade −10 kN/m | Fz = −60 kN, My = 180 kN·m |
| 03 · Triangular | Área 6 × −12 / 2, centroide em 4 m | Fz = −36 kN, My = 144 kN·m |
| 04 · Trapezoidal | Retângulo −16 kN em x = 2 m e triângulo −12 kN em x = 8/3 m | Fz = −28 kN, My = 64 kN·m, x = 16/7 m |
| 05 · Projetada | 6 cos 60° × −10 kN/m | Fz = −30 kN |
| 06 · Térmica | 12 × 10⁻⁶ × 30 × 6 m | ε = 0,00036, ΔL = 0,00216 m |
| 07 · Combinação | −10 × 1,2 − 6 × 1,6 | Fz = −21,6 kN |
| 08 · Braço de força | [2,0,0] × [0,0,−5000] | My = +10 kN·m |

Casos adicionais verificam inclinações de 0°, 30°, 45°, 60° e 90°, direção arbitrária de projeção, offsets, força nula com momento não nulo, eixos locais e reflexões, gradientes, molas inválidas, cancelamento, overflow, mudanças de propriedades e vão, atribuição e divisão reversíveis. A projeção de binários distribuídos permanece indisponível. [Fórmulas](../LOAD_RESULTANTS.md)
