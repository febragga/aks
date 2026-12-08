import type { CustomSectionImportMetadata, DxfUnit, Point2, SectionGeometry, StructuralSection } from "../model.ts";
import { projectDxfEntities, type DxfPlane, type DxfSegment, type GeometryIssue } from "./dxf-geometry.ts";
import { dxfMetersPerUnit, type DxfEntityInfo, type DxfInspection } from "./dxf-parser.ts";
import { reconstructDxfTopology, type DxfTopology, type TopologyIssue } from "./dxf-topology.ts";
import { evaluateSection, type SectionEvaluation } from "./engine.ts";
import type { SectionIssue } from "./geometry.ts";

export interface DxfOptions {
  readonly unit?: DxfUnit;
  readonly layers: readonly string[];
  readonly excludedEntityIds?: readonly string[];
  readonly gapToleranceM?: number;
  readonly applyRepairs?: boolean;
  readonly chordToleranceM?: number;
  readonly regionIndex?: number;
}

export type DxfIssue = GeometryIssue | TopologyIssue | SectionIssue | "missing-units" | "invalid-tolerance"
  | "unsupported-entity" | "curve-approximation" | "duplicate-segment" | "degenerate-segment" | "coincidence-snap";
export interface DxfDiagnostic {
  readonly code: DxfIssue;
  readonly severity: "error" | "warning" | "info";
  readonly points?: readonly Point2[];
  readonly entityIds?: readonly string[];
  readonly count?: number;
}
export interface DxfReconstruction {
  readonly diagnostics: readonly DxfDiagnostic[];
  readonly segments: readonly DxfSegment[];
  readonly plane?: DxfPlane;
  readonly topology?: DxfTopology;
  readonly geometry?: SectionGeometry;
  readonly evaluation?: SectionEvaluation;
  readonly importMetadata?: CustomSectionImportMetadata;
  readonly selectedCount: number;
  readonly excludedCount: number;
  readonly unsupportedCount: number;
  readonly repairLimitM?: number;
}

export function dxfInventory(document: DxfInspection) {
  return {
    fileName: document.fileName, size: document.size, encoding: document.encoding,
    version: document.version, declaredUnit: document.declaredUnit, declaredUnitCode: document.declaredUnitCode,
    layers: document.layers, blockDefinitions: document.blockDefinitions,
    entities: document.entities.map(({ id, type, layer, line, handle, status }): DxfEntityInfo => ({ id, type, layer, line, handle, status })),
  };
}

export function reconstructDxfSection(document: DxfInspection, options: DxfOptions): DxfReconstruction {
  const diagnostics: DxfDiagnostic[] = [];
  const layers = new Set(options.layers);
  const excluded = new Set(options.excludedEntityIds);
  const chosen = document.entities.filter(({ layer, id, status }) => layers.has(layer) && !excluded.has(id)
    && status !== "annotation" && status !== "paper");
  const supported = chosen.filter(({ status }) => status === "supported");
  const incompatible = chosen.filter(({ status }) => status === "unsupported");
  const invalid = chosen.filter(({ status }) => status === "invalid");
  const unsupportedCount = document.entities.filter(({ status }) => status === "unsupported" || status === "invalid").length;
  const preview = { diagnostics, segments: [], selectedCount: chosen.length,
    excludedCount: document.entities.length - chosen.length, unsupportedCount };
  const unit = options.unit;
  if (!unit || !Object.hasOwn(dxfMetersPerUnit, unit)) {
    diagnostics.push({ code: "missing-units", severity: "error" });
    return preview;
  }
  const gap = options.gapToleranceM ?? .0005;
  if (!Number.isFinite(gap) || gap < 0 || gap > .002 || (options.chordToleranceM !== undefined
    && (!Number.isFinite(options.chordToleranceM) || options.chordToleranceM <= 0))) {
    diagnostics.push({ code: "invalid-tolerance", severity: "error" });
    return preview;
  }
  if (incompatible.length) diagnostics.push({ code: "unsupported-entity", severity: "error",
    count: incompatible.length, entityIds: incompatible.map(({ id }) => id) });
  if (invalid.length) diagnostics.push({ code: "invalid-coordinates", severity: "error", count: invalid.length, entityIds: invalid.map(({ id }) => id) });
  const projected = projectDxfEntities(supported, unit, options.chordToleranceM);
  const state = { ...preview, segments: projected.segments, plane: projected.plane };
  if (projected.issue || !projected.plane) {
    diagnostics.push({ code: projected.issue ?? "invalid-coordinates", severity: "error", points: projected.witnesses,
      entityIds: projected.entityId ? [projected.entityId] : undefined });
    return state;
  }
  const plane = projected.plane;
  const repairLimitM = Math.min(.002, plane.sizeM * .01);
  const topology = reconstructDxfTopology(projected.segments, plane.coincidenceToleranceM,
    Math.min(gap, repairLimitM), options.applyRepairs);
  const hasChoice = topology.regions.length > 1 && options.regionIndex !== undefined && topology.regions[options.regionIndex];
  for (const item of topology.diagnostics) {
    diagnostics.push({ ...item, severity: hasChoice && (item.code === "disconnected-regions" || item.code === "nested-island") ? "warning" : "error" });
  }
  if (topology.duplicateSegmentsRemoved) diagnostics.push({ code: "duplicate-segment", count: topology.duplicateSegmentsRemoved, severity: "warning" });
  if (topology.degenerateSegmentsRemoved) diagnostics.push({ code: "degenerate-segment", count: topology.degenerateSegmentsRemoved, severity: "warning" });
  if (topology.maxCoincidenceShiftM) diagnostics.push({ code: "coincidence-snap", severity: "info" });
  const output = { ...state, topology, repairLimitM };
  if (diagnostics.some(({ severity }) => severity === "error")) return output;
  const region = topology.regions[options.regionIndex ?? 0];
  if (!region) {
    diagnostics.push({ code: "empty-selection", severity: "error" });
    return output;
  }
  const regionEntities = new Set(region.entityIds);
  const curves = projected.curves.filter(({ entityId }) => regionEntities.has(entityId));
  const maxChordDeviationM = curves.reduce((max, { chordDeviationM }) => Math.max(max, chordDeviationM), 0);
  const geometry: SectionGeometry = { outer: [region.outer], holes: region.holes, toleranceM: plane.coincidenceToleranceM,
    referenceOriginM: plane.originalOrigin,
    ...(curves.length && { approximated: true, maxChordDeviationM }) };
  const evaluation = evaluateSection({ id: "analysis", label: document.fileName, category: "custom",
    provenance: { origin: "cad" }, geometry });
  if ("issue" in evaluation) {
    diagnostics.push({ code: evaluation.issue, severity: "error" });
    return output;
  }
  if (curves.length) diagnostics.push({ code: "curve-approximation", severity: "info", count: curves.length });
  const importMetadata: CustomSectionImportMetadata = {
    format: "dxf", fileName: document.fileName, version: document.version, declaredUnitCode: document.declaredUnitCode,
    confirmedUnit: unit, metersPerUnit: dxfMetersPerUnit[unit],
    originWcsM: plane.originWcsM, yAxisWcs: plane.yAxisWcs, zAxisWcs: plane.zAxisWcs,
    planarDeviationM: plane.planarDeviationM, planarityToleranceM: plane.planarityToleranceM,
    coincidenceToleranceM: plane.coincidenceToleranceM, sourceEntityCount: document.entities.length,
    unsupportedEntityCount: unsupportedCount, selectedLayers: [...layers].sort(), selectedEntityIds: region.entityIds,
    regionIndex: hasChoice ? options.regionIndex : undefined,
    duplicateSegmentsRemoved: topology.duplicateSegmentsRemoved, degenerateSegmentsRemoved: topology.degenerateSegmentsRemoved,
    maxCoincidenceShiftM: topology.maxCoincidenceShiftM, advancedProperties: "unavailable", repairs: topology.repairs, curves,
  };
  return { ...output, geometry: { ...geometry, outer: [evaluation.contours.outer], holes: evaluation.contours.holes }, importMetadata, evaluation };
}

export function buildCustomSectionFromDxf(
  result: DxfReconstruction, id: string, label: string, options: { sha256?: string; useCadOrigin?: boolean } = {},
): StructuralSection | undefined {
  if (!result.geometry || !result.importMetadata || !result.plane || !id || !label.trim()) return;
  return {
    id, label: label.trim(), category: "custom", profileType: "DXF", geometry: result.geometry,
    provenance: { origin: "cad", method: "dxf-ascii-planar" }, revision: 1,
    insertionM: options.useCadOrigin ? result.plane.originalOrigin : undefined,
    customImport: { ...result.importMetadata, sha256: options.sha256 },
  };
}
