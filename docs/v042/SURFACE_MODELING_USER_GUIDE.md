# Guia de modelagem de superfícies

1. No Explorador, abra **Seções de superfície**. Nomeie uma seção, informe a espessura na unidade exibida e selecione um material da biblioteca estrutural. A seção pode ser reutilizada.
2. Selecione **Criar superfície**. Para um retângulo, informe dois cantos locais. Use um par U; V por linha, como `0; 0` e `6; 4`. Para um polígono, use todos os vértices em ordem. O fechamento é implícito. A opção de marcação na vista usa o plano de trabalho ativo e o snap existente. Você também pode selecionar nós coplanares em ordem ou barras de um único ciclo fechado.
3. Revise a prévia, o tipo construtivo, o comportamento, o plano de referência e a seção. Aplique a operação para selecionar a nova superfície no Inspetor.
4. Abra **Aberturas** para informar dois cantos ou um contorno poligonal estritamente interno. Para editar, use o contorno existente. Translação e rotação operam nos eixos locais. Para duplicar, posicione a cópia fora de outros vazios.
5. Abra **Conexões** para detectar candidatos ou para declarar um vínculo diretamente. Revise as âncoras e o vetor de excentricidade, que sempre é global. Revise os graus de liberdade das **Condições de contorno**.
6. Alterne físico, analítico, sobreposição e dividido. O Inspetor informa área líquida, volume, massa e rigidez teórica quando há dados suficientes. Use **Enquadrar superfície**, desfazer e refazer durante a revisão.
7. Ao importar IFC, selecione uma superfície proposta para inspecionar dados e proveniência. Edite a idealização e confirme a proposta, ou rejeite-a para manter só o original físico. Salve e reabra o arquivo `*.aks.json` para preservar as decisões.

Ações de eixos mantêm as posições físicas. Use **Posição física** para transladar ou rotacionar uma superfície no próprio plano. Se houver restrições em eixos locais, revise a hipótese de vínculo antes de reorientar. O editor de condições oferece pontos, segmentos e bordas. Os presets fornecem valores iniciais de tipo construtivo e comportamento. A direção de transferência de cargas, cálculo e dimensionamento seguem etapas futuras.
