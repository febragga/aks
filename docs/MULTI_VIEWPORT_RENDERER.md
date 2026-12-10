# Renderer multivista

`viewport-cameras.ts` assume o frame com prioridade 1 no React Three Fiber, sobre `frameloop="demand"`. As regiões em CSS são convertidas uma vez em coordenadas WebGL, com origem inferior e limites alinhados ao DPR. Cada `WebGLRenderer.render` usa uma câmera com frustum e aspect próprios, viewport e scissor coincidentes. O auto-clear do Three.js respeita o scissor. O host restaura viewport, scissor, teste de scissor, cor e alpha de clear, render target, face, mip e política de contagem. Clipping e máscara da câmera são restaurados por passe.

O IFC tem um pai durante a sessão. `SceneDisplay` ativa sua visibilidade e aparência para o passe e mantém os buffers importados. As demais camadas usam máscaras Three.js. Materiais dos prismas são reutilizados por classe de programa. As configurações de um passe são aplicadas antes de cada draw. O padrão Split (físico + analítico) compartilha os buffers e faz duas submissões sobre a cena única.

O preset com IFC carregado mostra a representação original como padrão físico. Ao ativar IFC e prismas juntos em um painel, o material derivado aplica viés de profundidade de rasterização para faces coincidentes. O picking, os vértices e as medidas mantêm suas coordenadas.

No overlay, opacidade física menor que 1 desativa escrita de profundidade da superfície translúcida. O modo raios X explícito eleva linhas analíticas e símbolos e ignora profundidade. Com raios X desligado, a leitura respeita a profundidade de superfícies opacas e as regras de composição Three.js para superfícies transparentes. A ordenação de faces translúcidas por instância segue os limites da ordenação por objeto. O IFC translúcido usa o caminho original quando a ordenação de objetos exige.

O listener de perda chama `preventDefault()`. O rig suspende frames e invalida após a restauração do contexto. Three.js recria as alocações dos recursos CPU ainda vivos. Recursos externos ao viewport possuem seus próprios proprietários e listeners.
