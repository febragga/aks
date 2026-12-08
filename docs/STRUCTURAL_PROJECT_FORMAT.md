# Formato de projeto AKS

O arquivo `*.aks.json` usa `schemaVersion: 1`, `units: "SI"` e `coordinateSystem: "right-handed-z-up"`. Armazena IDs, fontes, metadados, entidades e unidade linear de exibição. A especificação de campos está em `model.ts`, com verificação em `serialization.ts`.

`deserializeStructuralProject` verifica JSON, versão, tipos, valores finitos, unicidade de IDs, procedência de fontes e integridade das referências. A validade geométrica permanece consultável mesmo para um projeto armazenável com membros incompletos. A leitura tem orçamento de 64 MiB na interface. Versões futuras exigem migração explícita da estrutura. Coordenadas são serializadas como números JSON com precisão dupla.

O JSON contém registros analíticos, metadados de origem e vínculos físicos. Malhas e arquivo IFC permanecem na fonte. Câmera, seleção, buffers WebGL e índices de cálculo são estado transitório. Guardar o JSON é uma ação explícita no navegador.
