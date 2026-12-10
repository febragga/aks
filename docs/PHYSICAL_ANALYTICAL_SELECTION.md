# Seleção física e analítica

A bridge indexa associações `ifc-explicit` em ambas as direções, por fonte e `expressId`. Uma extrusão usa a identidade da barra que a originou. Índices de incidência ligam nós a barras. Cargas, apoios e liberações têm acesso direto ao alvo ou membro registrado.

As duas representações exibem o conjunto de seleção vinculado. Um clique físico pode resolver múltiplas entidades analíticas. Uma barra pode realçar múltiplos componentes do IFC. O Inspector mantém a entidade canônica e as relações de origem. Entidades coincidentes sem relação IFC explícita conservam seleções próprias.

A sobreposição oferece prioridade analítica ou física. O picking usa câmera, pinça e tolerância em pixels do painel envolvido. A seleção de janela na vista analítica usa pontos e segmentos projetados, cortados contra os planos visuais. `Fit` combina limites dos itens selecionados e aplica os planos desse painel.
