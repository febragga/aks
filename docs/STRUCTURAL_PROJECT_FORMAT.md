# Formato de projeto AKS

O arquivo `*.aks.json` usa `schemaVersion: 1`, `units: "SI"` e `coordinateSystem: "right-handed-z-up"`. Armazena IDs, fontes, metadados, entidades e unidade linear de exibição. A especificação de campos está em `model.ts`, com verificação em `serialization.ts`.

`deserializeStructuralProject` verifica JSON, versão, tipos, valores finitos, unicidade de IDs, procedência de fontes e integridade das referências. A validade geométrica permanece consultável mesmo para um projeto armazenável com membros incompletos. A leitura tem orçamento de 64 MiB na interface. Versões futuras exigem migração explícita da estrutura. Coordenadas são serializadas como números JSON com precisão dupla.

O JSON contém registros analíticos, metadados de origem e vínculos físicos. Malhas e arquivo IFC permanecem na fonte. Câmera, seleção, buffers WebGL e índices de cálculo são estado transitório. Guardar o JSON é uma ação explícita no navegador.

## Extensão de seções na V0.3.1

O leitor V0.3.1 aceita arquivos V0.2/V0.3.0 sem reescrever seus IDs, parâmetros ou atribuições. Os novos campos opcionais de `schemaVersion: 1` são persistidos quando presentes. Leitores estritos anteriores podem rejeitar arquivos gravados com os novos campos. Seções legadas que só possuem atributos ou propriedades declaradas preservam esses dados e podem apresentar geometria indisponível. A biblioteca pessoal, a seção ativa de autoria e o histórico são locais à sessão ou ao navegador, com os dados de uma seção incorporada preservados integralmente no arquivo.

Um perfil de catálogo mantém a versão da referência junto com seu próprio conjunto de parâmetros. O cálculo após reabertura usa essa definição armazenada. O histórico IFC pode guardar a atribuição e a orientação originais em `modifications[].original.sectionAssignment`. [Contrato e proveniência da Section Engine](SECTION_ENGINE.md)

## Extensão DXF na V0.3.2

`customImport` documenta basename, versão, hash opcional, unidade declarada e confirmada, fator SI, transformação WCS, tolerâncias, entidades, curvas e reparos. `advancedProperties: "unavailable"` identifica o estado das propriedades avançadas da seção arbitrária importada. `geometry` mantém os laços em SI e indica quando as curvas foram aproximadas. `insertionM` especifica um ponto explícito opcional no plano local.

A leitura aceita projetos V0.2, V0.3.0 e V0.3.1 com os mesmos IDs e atribuições. Leitores estritos anteriores podem rejeitar arquivos com os campos novos. Após salvar, o arquivo abre e extruda a seção a partir dos contornos persistidos. O DXF bruto e a avaliação derivada ficam fora do JSON. [Custom Section Engine](CUSTOM_SECTION_ENGINE.md)
