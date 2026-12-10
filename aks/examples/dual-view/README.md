# Modelos sintéticos para Dual View

Abra os arquivos localmente no AKS. Os exemplos usam metros, propriedades declaradas e geometrias sintéticas.

| Exemplo | Reprodução |
| --- | --- |
| Pórtico espacial e carga distribuída | `spatial-frame.aks.json`, escolha Sobreposição ou Dividida. |
| IFC físico e analítico | [`aks-analytical-frame.ifc`](../../public/samples/aks-analytical-frame.ifc), com associações IFC explícitas. |
| Offsets, excentricidade e apoio inclinado | `offset-structure.aks.json`, examine as camadas Offsets e Apoios. |
| Divergência de material e eixo | `material-axis-mismatch.ifc`, derivado da amostra IFC4 do AKS. A viga `#84` declara concreto e eixo deslocado 0,20 m. A barra `#226` declara aço e mantém sua associação explícita à viga. |
| Físico sem associação analítica | [`aks-physical-frame.ifc`](../../public/samples/aks-physical-frame.ifc), disponível também como amostra do viewer. |
| Seção assimétrica refletida | `reflected-asymmetric.aks.json`. |
| Contorno DXF com vazio | [`hollow-section.dxf`](../custom-sections/hollow-section.dxf), importe pela Biblioteca de seções e atribua a uma barra. |
| Carga densa e rótulos concorrentes | `dense-load-case.aks.json`, selecione `Q` e alterne Automático, Todos e Nenhum. |
| Modelos grandes | Execute `npm run benchmark:loads -- --browser-fixtures` em `aks/`. Abra `test-results/v034/benchmark-10000.aks.json`. Os arquivos gerados de 100 e 1.000 barras usam as mesmas regras. |

`npm run examples:dual-view` regenera os arquivos deste diretório.
