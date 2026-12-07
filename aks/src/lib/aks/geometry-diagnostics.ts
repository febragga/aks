import type { ImportedScene } from "../geogen/importers/akg-gltf.ts";
import type { GeometryDiagnosticsReport } from "./contracts.ts";

const VALID_IFC_GUID = /^[0-3][0-9A-Za-z_$]{21}$/;

/**
 * Produces an honest, measurement-backed geometric diagnostics summary for an imported IFC model.
 */
export function buildGeometryDiagnostics(scene: ImportedScene): GeometryDiagnosticsReport | null {
  const ifc = scene.ifc;
  if (!ifc) return null;

  const guidCounts = new Map<string, number>();
  let invalidGlobalIds = 0;
  for (const entity of ifc.index.byId.values()) {
    if (!entity.globalId) continue;
    guidCounts.set(entity.globalId, (guidCounts.get(entity.globalId) ?? 0) + 1);
    if (!VALID_IFC_GUID.test(entity.globalId)) invalidGlobalIds++;
  }
  let duplicateGlobalIds = 0;
  for (const count of guidCounts.values()) {
    if (count > 1) duplicateGlobalIds += count - 1;
  }

  const lengthUnit = ifc.units.LENGTHUNIT ?? null;

  return {
    schema: ifc.schema,
    experimentalSchema: ifc.schema.toUpperCase().startsWith("IFC4X3"),
    application: scene.sceneGraph.sourceApplication,
    lengthUnit: lengthUnit?.label ?? null,
    lengthUnitConfirmed: Boolean(lengthUnit && lengthUnit.siFactor != null),
    sourceEntities: ifc.sourceEntities,
    totalProducts: ifc.products,
    renderedProducts: ifc.rendered,
    productsWithoutRepresentation: ifc.withoutRepresentation,
    failedProducts: ifc.failedProducts.length,
    totalMeshes: scene.sceneGraph.totalMeshes,
    totalVertices: scene.sceneGraph.totalVertices,
    totalTriangles: scene.sceneGraph.totalTriangles,
    estimatedDrawCalls: scene.complexity.estimatedDrawCalls,
    sceneBoundsMeters: scene.sceneGraph.sceneBoundsMeters,
    duplicateGlobalIds,
    invalidGlobalIds,
    incompleteRelationships: ifc.index.sourceTables.relationshipIssues?.length ?? 0,
    warnings: [...ifc.warnings],
  };
}
