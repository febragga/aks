# Leitura e evolução do schema estrutural

A V0.4.2 mantém a versão numérica 1 com extensão de shape explícita. O leitor despacha pela variante de superfície. Arquivos v1 anteriores, inclusive os que carregavam superfícies IFC de referência com `contoursM`, `placement` e `attributes`, seguem legíveis com os dados preservados. Uma variante antiga exige revisão antes de ser substituída por uma idealização nativa. A leitura mantém campos opcionais ausentes e não cria superfícies, vínculos ou seções.

Campos novos são `surfaceSections?`, a variante `type: "planar"` com suas coleções de abertura, conexão e contorno, e `PhysicalAssociation.method: "ifc-derived"`. A leitura de JSON valida shapes fechados, números finitos, IDs globais únicos, proveniência e referências internas de material, seção, nós, barras e superfícies. A Validation Engine acrescenta validações geométricas e semânticas sobre dados carregáveis. Versões desconhecidas dão `project-version`; shapes inválidos, `project-schema`; IDs e referências quebradas, `project-references`.

Foi considerada uma versão 2 universal. Como os shapes históricos são preservados e os novos dados são discrimináveis sem inferir conversões, a extensão v1 evita regravar os projetos lineares. Aplicações antigas podem recusar projetos com as extensões novas por shape, inclusive com o mesmo número 1. Não há downgrade destrutivo automático nem promessa de leitura por versões anteriores.

Undo/Redo usam snapshots das coleções imutáveis no mesmo ChangeSet dos demais dados. Fingerprints ordenam coleções por ID e usam a ordem de vértices como dado geométrico. O JSON persiste somente entidades canônicas. Malhas do renderer, índices espaciais, caches e relatórios são derivados.
