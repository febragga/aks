# Modelo de dados estrutural

Um `StructuralProject` possui identidade e revisão próprias, versão de schema, nome, fontes, modelos, sistema global, tolerância em metros e unidade linear de exibição. Um `StructuralModel` pode ser vazio ou conter apenas nós. Seus membros referenciam nós iniciais e finais por ID. Comprimentos e sistemas locais derivam dessas referências e podem ser recalculados.

| Entidades e vínculos | Contrato |
|---|---|
| Nó e barra | XYZ em metros. Barra reta orientada do início ao fim, tipo, rotação local e referências opcionais de propriedades e offsets. |
| Superfície | Tipo, contornos reconhecidos em metros, quadro opcional e atributos de origem. |
| Seção | Categoria IFC, paramétrica, de catálogo ou personalizada. Contornos no plano local, dimensões e propriedades independentes. |
| Material | Elasticidade, resistência, densidade, propriedades térmicas, valores declarados e modelo constitutivo opcionais. |
| Conexão, apoio e liberação | Alvo explícito, graus livres, fixos, desconhecidos ou com mola. Um registro de conexão pode ter quadro, extremo e excentricidade. |
| Carga, caso e combinação | Vetores e escalares de grandezas distintas, quadro global/local ou explícito, alvo e fatores para casos. |
| Associação física | Referências IFC para entidade analítica, entidade física e relação de origem, com cardinalidade muitos para muitos. |
| Retenção | Registros IFC identificáveis, atributos simples, referências STEP e IDs de itens de representação. |

Os campos dimensionais são nomeados pelo SI. Comprimento e rotação usam m e rad. Área, volume e inércia usam m², m³ e m⁴. Força, momento e tensão usam N, N·m e Pa. Densidade usa kg/m³. Cargas distribuídas usam N/m ou Pa. Molas translacionais usam N/m e rotacionais N·m/rad. As unidades declaradas da fonte preservam rótulo, fator e offset. Valores de material podem carregar o valor original e o SI. Alterar unidades de exibição modifica a apresentação e a leitura do formulário.

Cada entidade possui `provenance.origin`, método e referências quando disponíveis. Confiança é metadado independente. Identidades manuais usam UUID e podem ser guardadas sem IFC. IDs de importação são determinísticos no escopo da fonte/revisão e do modelo, com GlobalId único e válido quando disponível. Na falta dele, o Express ID entra como discriminador restrito ao arquivo identificado. Um hash de conteúdo separa revisões e fontes diferentes. Atributos preservam GlobalIds brutos, inclusive quando a qualidade deles impede seu uso como chave. Reconciliação entre revisões ficará em uma camada própria.
