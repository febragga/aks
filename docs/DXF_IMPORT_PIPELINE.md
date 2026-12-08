# Pipeline local de importação DXF

| Etapa | Implementação | Contrato de saída |
|---|---|---|
| Leitura e limites | `dxf-parser.ts` | Pares de grupos ASCII com número de linha, erros estruturados ou inventário |
| Seleção e normalização | `dxf-import.ts`, `dxf-geometry.ts` | Segmentos 2D em SI, transformação WCS e metadados de curvas |
| Reconstrução | `dxf-topology.ts` | Ciclos, regiões, vazios, contatos e propostas de reparo |
| Avaliação | `sections/engine.ts` | Propriedades, proveniência de método e geometria validada |
| Confirmação | `SectionLibrary`, `commands.ts` | Projeto atualizado atomicamente |

`inspectDxf(Uint8Array, name, signal?)` verifica extensão, assinatura, encoding, estrutura e orçamento. Admite ASCII com dados UTF-8 ou decodificação Windows-1252 para legado ocidental. Rejeita binário, DWG renomeado, NUL em texto, arquivo truncado e contadores acima dos limites. A leitura de grupos percorre as linhas sem pré-alocar uma tabela com todo o texto dividido. `reconstructDxfSection(document, options)` recebe unidade confirmada, camadas, entidades excluídas, região e opções de reparo. `buildCustomSectionFromDxf` só materializa um rascunho quando a reconstrução produz geometria válida.

O navegador mede o arquivo antes de ler, transfere o ArrayBuffer ao worker e recebe inventário sem entidades analíticas brutas. O documento parseado fica no worker para novas escolhas de unidade ou camada. O cancelamento encerra o worker e invalida respostas antigas. `predev` e `prebuild` geram o worker com esbuild em `public/_akg/dxf-1/`. O mesmo asset está presente na exportação estática. Os dados do arquivo permanecem no navegador.

Os tetos são 16 MiB, 500.000 pares de grupos, 20.000 registros de entidades no espaço `ENTITIES`, 20.000 segmentos após tesselação, 8.192 vértices de contornos e 2 milhões de comparações de topologia. As coordenadas numéricas e raios são limitados a `10¹²` por componente nas etapas de leitura e conversão. Os arquivos de origem são identificados por basename, versão quando declarada e hash opcional.

Entidades suportadas de camadas ativas entram na reconstrução. Entidades geométricas incompatíveis em camada ativa bloqueiam a confirmação até a exclusão explícita ou troca de camada. Anotações e papel aparecem no inventário como exclusões definidas por tipo. `BLOCKS` informa o número de definições. `INSERT` permanece uma entidade incompatível de espaço de modelo. [Matriz de entidades](DXF_COMPATIBILITY.md)
