# AKS — Arquitetura Futura da Engine Estrutural e Estratégias de Solver

- **Versão de referência:** `AKS V0.1.0` (contrato arquitetural; **sem execução de solver nesta versão**)
- **Responsável técnico:** Fernando Braga

---

## 1. Fronteiras Conceituais do Pipeline Estrutural

A camada estrutural do AKS (`aks/src/lib/aks/`) é estritamente independente de componentes React, do renderer WebGL e do estado da câmera. O pipeline completo previsto para a evolução do software organiza-se em dez estágios desacoplados:

```text
1. IFC Source (IFC2x3 / IFC4 / IFC4.3 experimental · web-ifc Worker)
        ↓
2. Physical Model (V0.1.0 ativo · elementos físicos, materiais, perfis, Qto, malhas)
        ↓
3. Analytical Model (V0.1.0 inventário · V0.2 interpretação geométrica e topológica)
        ↓
4. Structural Properties (V0.2 · seções efetivas, módulos elásticos, rigidezes com proveniência)
        ↓
5. Boundary Conditions & Loads (V0.2 · apoios, liberações, casos e combinações de carga)
        ↓
6. Validation (V0.2 · conectividade, estabilidade cinemática, graus de liberdade, tolerâncias)
        ↓
7. Solver Input (V0.3 · contrato JSON/binário versionado e determinístico, independente de solver)
        ↓
8. Solver (V0.3 · motor de cálculo desacoplado)
        ↓
9. Solver Output (V0.3 · reações, deslocamentos, esforços internos N/V/M/T, tensões)
        ↓
10. Results Visualization (V0.3 · deformada, diagramas e envelopes no viewport 3D)
```

### Regras de integridade obrigatórias
- **Proximidade ≠ Conectividade:** o núcleo geométrico preservado (`clash/engine.ts`, `geometry-distance.ts`, `SpatialQuery`, BVH) poderá auxiliar na detecção de nós próximos, barras duplicadas ou membros desconectados na `V0.2`, mas proximidade geométrica nunca deve ser tratada automaticamente como conexão analítica válida.
- **Sem fabricação de dados:** na `V0.1.0`, o AKS nunca inventa módulos de elasticidade ($E$), resistências ($f_{ck}$, $f_y$), eixos analíticos ou resultados estruturais.
- **Presença ≠ Prontidão:** a presença de entidades `IfcStructural*` no inventário nunca declara o modelo pronto para cálculo (`solverReady: false`).

---

## 2. Três Representações Fundamentais

1. **Physical Model (`V0.1.0` ativo):** geometria sólida e semântica original do IFC (`IfcColumn`, `IfcBeam`, `IfcSlab`, `IfcWall`, `IfcFooting`, `IfcPile`, etc.).
2. **Analytical Model (`V0.1.0` inventário / `V0.2` construção e validação):** nós, barras, superfícies analíticas, conexões, eixos locais, apoios, liberações e graus de liberdade.
3. **Results Model (`V0.1.0` contrato reservado em `RESULTS_MODEL_PLACEHOLDER` / `V0.3` execução):** reações de apoio, deslocamentos nodais, deformada, esforços normais ($N$), cortantes ($V$), momentos fletores ($M$), torção ($T$) e tensões.

---

## 3. Avaliação de Candidatos e Arquiteturas de Solver (`V0.3+`)

O **PyNite** (Python 3D structural finite element library para pórticos, treliças e placas) é o **candidato inicial** mais alinhado ao escopo didático e de engenharia estrutural do AKS. Sua adoção **não está definitivamente fechada** e deve ser comparada a alternativas conforme os requisitos de placas/cascas, não-linearidade e escala.

### Comparativo de Arquiteturas de Execução

| Estratégia | Tempo de execução | Memória | Escalabilidade | Custo operacional | Observações para o AKS |
|---|---|---|---|---|---|
| **1. Backend Python dedicado** (FastAPI + PyNite / OpenSeesPy) | Baixo para matrizes médias (BLAS/NumPy/SciPy nativo) | Controlada no servidor (`2–16 GB+`) | Alta com fila assíncrona (workers horizontais) | Médio (hospedagem de contêineres/workers) | Melhor fidelidade numérica com PyNite/SciPy completo; exige política clara de privacidade para envio do JSON de cálculo (nunca o IFC bruto sem consentimento). |
| **2. API independente de cálculo** (microserviço isolado por contrato `SolverInput` → `SolverOutput`) | Baixo; permite trocar PyNite por outro solver sem tocar no frontend | Isolada por job | Muito alta (autoscaling por fila) | Médio / variável por uso | **Arquitetura recomendada para produção:** mantém o frontend Next.js/Vercel leve e desacoplado do ecossistema Python. |
| **3. Solver remoto gerenciado** (serverless / GPU / HPC sob demanda) | Variável (cold start em serverless; excelente em jobs pesados) | Limitada em serverless padrão (`1–3 GB`), alta em batch | Excelente sob rajadas | Baixo em ociosidade, cresce com volume | Útil para análises pesadas (placas refinadas, dinâmica modal); cold start de SciPy/PyNite exige atenção. |
| **4. WebAssembly no navegador** (Pyodide + PyNite ou solver Rust/C++ compilado para WASM) | Moderado a alto (single-thread / SharedArrayBuffer) | Limitada pelo tab do navegador (`~1–2 GB` prático) | Infinita (executa no dispositivo do usuário) | **Zero custo de servidor** | Preserva 100% do modelo *local-first*; Pyodide tem download inicial pesado (~15–30 MB), enquanto um solver linear leve em Rust/WASM carrega em <1 MB mas exige desenvolvimento próprio. |
| **5. Processamento local híbrido** (WASM/desktop local para pórticos simples + API Python opcional para modelos maiores) | Ótimo no caso comum; robusto em casos pesados | Adaptativa ao porte do modelo | Alta | Baixo (maioria dos modelos roda localmente) | **Estratégia híbrida mais promissora a longo prazo:** pórticos 2D/3D leves e validação rodam 100% locais; modelos com muitas placas/combinações delegam opcionalmente à API Python com autorização explícita do usuário. |

### Critérios de decisão para a `V0.3`
1. Definir o contrato imutável `SolverInput v1` / `SolverOutput v1` antes de acoplar qualquer solver.
2. Benchmark real com pórticos de 50, 500 e 5.000 nós comparando Pyodide/PyNite vs API Python/PyNite vs solver Rust/WASM.
3. Preservar transparência absoluta: exibir sempre premissas do solver, matriz de rigidez/linearidade, unidades SI e avisos de instabilidade numérica.
