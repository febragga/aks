# Decisões arquiteturais do AKS

## ADR 001 · Projeto estrutural independente

**Aceita na V0.2.0.** O contrato usa dados SI, IDs próprios, coordenadas globais dextrógiras Z-up e agrupamentos explícitos. Os adaptadores de fonte produzem esse contrato. Derivar diretamente de `ModelData` restringiria a criação nativa e acoplaria futuras análises ao intercâmbio. Usar entidades da cena como registro primário perderia precisão e misturaria aparência e cálculo.

## ADR 002 · Conversão limitada por evidência

**Aceita na V0.2.0.** Consumir os índices semânticos IFC existentes e reter recursos alcançáveis de referências analíticas, com limites de profundidade, contagem e bytes. A conversão exige geometria explícita para cada entidade e preserva dados de origem fora do subconjunto interpretado. Contato físico, bounding boxes e distância entre nós independentes são insuficientes para inferir vínculos. A decisão evita um segundo parser e limita crescimento do payload.

## ADR 003 · Uma viewport para duas vistas

**Aceita na V0.2.0.** A vista analítica usa buffers de linhas e pontos próprios no canvas existente. Cada troca preserva a câmera e resolve os vínculos disponíveis por identidade. Usar cenas independentes exigiria sincronização, duplicação de controles e outra proveniência para seleção. O JSON fica disponível via abertura e download local. Carregar um projeto IFC previamente salvo recupera seu núcleo analítico e suas referências. A fonte física continua um arquivo externo.


## ADR 004 · Comandos transacionais, ChangeSet reversível e índice espacial incremental

**Aceita na V0.3.0.** Todas as mutações de autoria executam por `executeStructuralCommand` / `runStructuralTransaction` produzindo um `StructuralChangeSet` mínimo reversível para Undo/Redo de sessão e atualização $O(k)$ de `IncrementalStructuralIndex`. Evita clonar o projeto inteiro em eventos de ponteiro, garante atomicidade sem nós órfãos e mantém o `StructuralProject` desacoplado da cena WebGL.

## ADR — Definição única e extrusão prismática

**Aceita na V0.3.1.** O domínio mantém a descrição paramétrica ou os contornos explícitos como dados primários e conserva valores declarados junto à proveniência. Uma alternativa com propriedades medidas na malha acoplaria a precisão de cálculo ao renderer e à sua tesselação. O AKS avalia a definição no domínio e passa contornos ao adaptador Three.js. A alternativa de uma malha independente por barra elevaria a memória quando a definição é compartilhada. A camada agrupa prismas por definição e por reflexão, com escalamento apenas longitudinal. O projeto permanece no formato nativo com extensão opcional de campos SI. [Convenções e persistência](docs/SECTION_ENGINE.md)

## ADR 005 · Snapping desacoplado de conectividade e edição rastreada sobre IFC

**Aceita na V0.3.0.** Capturar geometria via OSNAP nunca implica fusão silenciosa ou criação automática de vínculo estrutural: a conectividade depende de política explícita (`connect-existing`, `independent-node`, `split-and-connect`). Interseções entre barras exigem coincidência espacial 3D dentro da tolerância, rejeitando cruzamentos aparentes em projeção. Entidades analíticas derivadas de IFC podem ser editadas no modelo interno com snapshot original preservado em `model.modifications` e restauração segura, sem alterar o arquivo IFC fonte nem propagar `GlobalId` para cópias.

## ADR 006 · DXF local e topologia explícita

**Aceita na V0.3.2.** A alternativa de envolver um parser externo foi avaliada no handoff. Um parser ASCII focado permite registrar grupos, limites, cancelamento e cobertura sem adicionar dependências. O worker retém o desenho bruto e reconstrói o subconjunto escolhido. A política de reparo exige aprovação do ponto médio de pares inequívocos e a região material é escolhida antes da gravação. A alternativa de somar regiões desconectadas perderia a distinção entre área material e hipótese de ação composta. A mesma Section Engine valida e calcula as propriedades finais. [Pipeline](docs/DXF_IMPORT_PIPELINE.md) · [Topologia](docs/SECTION_TOPOLOGY_RECONSTRUCTION.md)

## ADR 007 · Definição compartilhada e avaliação material em SI

**Implementada na V0.3.3, revisão independente pendente.** A modelagem mantém `materialId` por barra e uma definição por ID em `StructuralModel.materials`. Avaliar propriedades a partir das definições evita duplicação no arquivo e permite revisão e undo em uma transação. O schema 1 ganha campos opcionais e o catálogo viaja no arquivo quando incorporado. Os valores declarados e as evidências IFC ficam disponíveis para inspeção. A avaliação usa constantes coerentes dentro da tolerância documentada e suspende o cálculo relevante quando a divergência exige intervenção. Projetos antigos continuam legíveis com modelo constitutivo não especificado quando não registrado. [Contrato](DATA_SCHEMA.md) · [Constitutivos](docs/MATERIAL_CONSTITUTIVE_MODELS.md)
