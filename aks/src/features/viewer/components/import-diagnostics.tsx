"use client";

import { useI18n } from "../../../lib/akg/i18n/provider";
import type { PerformanceProfile } from "../../../lib/akg/performance";
import type { ImportedScene } from "../../../lib/geogen/importers/akg-gltf";
import { buildGeometryDiagnostics } from "../../../lib/aks/geometry-diagnostics";
import { buildAnalyticalDataInventory } from "../../../lib/aks/analytical-inventory";
import { downloadFile } from "./download-file";

export const performanceProfiles: Record<PerformanceProfile, string> = {
  auto: "Automático",
  high: "Alta",
  balanced: "Equilibrada",
  performance: "Desempenho",
};

export function ImportDiagnostics({
  model,
}: {
  model: ImportedScene;
  chosen?: PerformanceProfile;
  applied?: string;
  largeModelReason?: string | null;
}) {
  const { format } = useI18n();
  const diag = buildGeometryDiagnostics(model);
  const ifc = model.ifc;
  if (!diag || !ifc) return null;

  const inventory = buildAnalyticalDataInventory({
    scope: model.data.scope,
    schema: ifc.schema,
    index: ifc.index,
  });

  function exportJson() {
    downloadFile(
      new Blob([JSON.stringify({ geometry: diag, analytical: inventory }, null, 2)], { type: "application/json" }),
      `${model.sceneGraph.fileName.replace(/\.[^.]+$/, "")}-aks-diagnostics.json`
    );
  }

  return (
    <details className="gg-v05-details">
      <summary>Diagnóstico IFC e Geometria</summary>
      <dl className="gg-dl gg-mono" style={{ fontSize: "var(--gg-text-xs)" }}>
        <dt>Schema</dt>
        <dd>{diag.schema}{diag.experimentalSchema ? " (experimental)" : ""}</dd>
        <dt>Unidade linear</dt>
        <dd>{diag.lengthUnit ?? "Não confirmada"}{diag.lengthUnitConfirmed ? " · SI" : ""}</dd>
        <dt>Entidades STEP</dt>
        <dd>{format.integer(diag.sourceEntities)}</dd>
        <dt>Produtos / Renderizados</dt>
        <dd>{format.integer(diag.totalProducts)} / {format.integer(diag.renderedProducts)}</dd>
        <dt>Sem representação</dt>
        <dd>{format.integer(diag.productsWithoutRepresentation)}</dd>
        <dt>Falhas geométricas</dt>
        <dd>{format.integer(diag.failedProducts)}</dd>
        <dt>Triângulos</dt>
        <dd>{format.integer(diag.totalTriangles)}</dd>
        <dt>GlobalIds dup. / inv.</dt>
        <dd>{format.integer(diag.duplicateGlobalIds)} / {format.integer(diag.invalidGlobalIds)}</dd>
        <dt>Dados analíticos</dt>
        <dd>{format.integer(inventory.totalAnalyticalEntities)} ({inventory.status})</dd>
      </dl>
      {diag.warnings.length > 0 && (
        <ul className="gg-v05-hint" style={{ paddingLeft: 16, display: "grid", gap: 4 }}>
          {diag.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
      <button type="button" className="gg-btn gg-btn--secondary gg-btn--sm" onClick={exportJson}>
        Exportar diagnóstico JSON
      </button>
    </details>
  );
}
