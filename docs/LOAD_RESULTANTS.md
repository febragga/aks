# Resultantes mecânicas

Para ação concentrada, F é a força declarada em coordenadas globais e M = (r − O) × F + M₀. Para trecho linear, F = ℓ(q₀ + q₁)/2 e S = ℓ²(q₀ + 2q₁)/6. Assim, M = (rₐ − O) × F + t × S + ℓ(m₀ + m₁)/2. As expressões integram força e binário distribuído separadamente.

As consultas retornam vetores globais por ação, barra, caso e combinação. Um momento pode sobreviver com força resultante zero. O retorno usa F e M em torno de O = [0,0,0], sem atribuir uma posição única ao sistema de forças. As somas usam compensação de Neumaier em seis componentes. Uma avaliação que ultrapassa o intervalo numérico recebe diagnóstico.

Cada resumo carrega a completude e a lista de contribuições. Ações térmicas avaliadas mantêm sua cinemática separada. [Fixtures independentes](v034/V034_MATHEMATICAL_VERIFICATION.md)
