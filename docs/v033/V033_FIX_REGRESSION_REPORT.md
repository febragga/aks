# V0.3.3 · Regressão do checkpoint

Branch `feat/loads-supports`, base `f88320c`. A suíte da base passou em 146 testes. No checkpoint, `npm test` passou em 149 testes, `npm run typecheck` e `npm run lint` passaram e `npm run test:ifc-reference` passou nos cinco modelos do corpus.

A compilação Next.js e o build de exportação estática passaram. Em Next.js, passaram `test:aks`, `test:structural:browser`, `test:modeler:browser`, `test:sections:browser`, `test:custom-sections:browser`, `test:materials:browser` e `test:roadmap:browser`. Na exportação estática, passaram as seis suítes específicas, de estrutural a roadmap. O navegador simula o tablet.

Os casos novos comparam o tensor de seção com quadratura de triângulos, verificam a composição de rotação e reflexão, cobrem os seis pares elásticos e distinguem inferência IFC, metadados, densidade e uso térmico. [Evidência por correção](V033_POST_FIX_VERIFICATION.md).

FIX-M05 permanece rastreado na V0.3.5. A V0.3.3 segue em `pending-review`.

A Phase B da V0.3.4 acrescentou regressão específica para a troca de carregamento ativo. Em 15 trocas entre casos e combinações, o navegador verificou identidade estável do grupo de prismas, pose da câmera e dimensões do canvas. Atualizações físicas incrementais após edição de seção ou material continuam em FIX-M05. [Evidência V0.3.4](../v034/evidence/next-loads.json)
