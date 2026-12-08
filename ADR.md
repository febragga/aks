# Decisões arquiteturais do AKS

## ADR 001 · Projeto estrutural independente

**Aceita na V0.2.0.** O contrato usa dados SI, IDs próprios, coordenadas globais dextrógiras Z-up e agrupamentos explícitos. Os adaptadores de fonte produzem esse contrato. Derivar diretamente de `ModelData` restringiria a criação nativa e acoplaria futuras análises ao intercâmbio. Usar entidades da cena como registro primário perderia precisão e misturaria aparência e cálculo.

## ADR 002 · Conversão limitada por evidência

**Aceita na V0.2.0.** Consumir os índices semânticos IFC existentes e reter recursos alcançáveis de referências analíticas, com limites de profundidade, contagem e bytes. A conversão exige geometria explícita para cada entidade e preserva dados de origem fora do subconjunto interpretado. Contato físico, bounding boxes e distância entre nós independentes são insuficientes para inferir vínculos. A decisão evita um segundo parser e limita crescimento do payload.

## ADR 003 · Uma viewport para duas vistas

**Aceita na V0.2.0.** A vista analítica usa buffers de linhas e pontos próprios no canvas existente. Cada troca preserva a câmera e resolve os vínculos disponíveis por identidade. Usar cenas independentes exigiria sincronização, duplicação de controles e outra proveniência para seleção. O JSON fica disponível via abertura e download local. Carregar um projeto IFC previamente salvo recupera seu núcleo analítico e suas referências. A fonte física continua um arquivo externo.


## ADR 004 · Comandos transacionais, ChangeSet reversível e índice espacial incremental

**Aceita na V0.3.0.** Todas as mutações de autoria executam por `executeStructuralCommand` / `runStructuralTransaction` produzindo um `StructuralChangeSet` mínimo reversível para Undo/Redo de sessão e atualização $O(k)$ de `IncrementalStructuralIndex`. Evita clonar o projeto inteiro em eventos de ponteiro, garante atomicidade sem nós órfãos e mantém o `StructuralProject` desacoplado da cena WebGL.

## ADR 005 · Snapping desacoplado de conectividade e edição rastreada sobre IFC

**Aceita na V0.3.0.** Capturar geometria via OSNAP nunca implica fusão silenciosa ou criação automática de vínculo estrutural: a conectividade depende de política explícita (`connect-existing`, `independent-node`, `split-and-connect`). Interseções entre barras exigem coincidência espacial 3D dentro da tolerância, rejeitando cruzamentos aparentes em projeção. Entidades analíticas derivadas de IFC podem ser editadas no modelo interno com snapshot original preservado em `model.modifications` e restauração segura, sem alterar o arquivo IFC fonte nem propagar `GlobalId` para cópias.
