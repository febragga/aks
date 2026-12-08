# Criação manual

Em **Criar estrutura**, abra **Adicionar nó** no Explorador e informe X, Y e Z na unidade de exibição. Com dois nós disponíveis, abra **Adicionar barra** e escolha os extremos. O Inspector oferece edição de coordenadas, enquadramento, navegação por incidência e exclusão. O comando de exclusão é rejeitado enquanto houver membros, conexões, apoios, cargas, liberações ou associações dependentes.

`applyStructuralCommand(project, modelId, command)` recebe um snapshot e devolve um novo projeto ou um erro tipado. UI e exemplos geram IDs antes de invocar comandos. Posições inválidas e novos membros degenerados impedem a operação. As representações se atualizam a partir do snapshot. Modelos convertidos do IFC estão disponíveis para inspeção.

Use **Salvar projeto AKS** para gerar o JSON. No menu, **Abrir projeto AKS** recupera o documento. As páginas de exemplo incluem viga de 4 m, pórtico de quatro nós, treliça triangular com lados 5/5/6 m, pórtico espacial e componentes desconectados com dois nós coincidentes.
