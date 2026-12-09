# Apoios nodais

Cada nó admite um apoio editável. Cada apoio tem seis DOFs `tx..rz`. Os estados são `fixed`, `free` e `spring`. A rigidez elástica deve ser finita e positiva. A importação preserva `unknown` para componentes indisponíveis.

O engaste restringe os seis DOFs. O articulado restringe as translações. `roller-x`, `roller-y` e `roller-z` deixam livre a translação nomeada e as rotações. `roller-normal-z` restringe somente Z. Apoios elásticos e personalizados explicitam cada DOF. Um apoio orientado exige base ortonormal de mão direita.

A atribuição a vários nós é uma transação. A substituição mantém a identidade do apoio existente e fica no histórico. As definições IFC continuam disponíveis para inspeção com a condição declarada. [Liberações](MEMBER_RELEASE_ENGINE.md) · [IFC](IFC_LOADS_AND_SUPPORTS.md)
