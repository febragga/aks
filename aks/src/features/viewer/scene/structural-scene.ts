import { Box3, Group, Vector3 } from "three";
import type { StructuralModel, StructuralProject, Vector } from "../../../lib/aks/structural/model";
import type { StructuralQuery } from "../../../lib/aks/structural/query";
import { getHiddenEntityIds } from "../../../lib/aks/structural/selection.ts";
import { resolveActionSpan } from "../../../lib/aks/structural/loads/span.ts";
import { add } from "../../../lib/aks/structural/geometry.ts";
import { evaluateSurfaceGeometry, surfaceMidOffset, surfaceToWorld } from "../../../lib/aks/structural/surfaces/geometry.ts";
import { normalizeGltf, type ImportedScene } from "../../../lib/geogen/importers/akg-gltf.ts";
import type { LoadedScenePackage } from "../../../lib/geogen/importers/scene-package";

export interface StructuralViewOptions {
  nodes: boolean;
  members: boolean;
  labels: boolean;
  axes: boolean;
  references: boolean;
  diagnostics: boolean;
  sectionColors?: boolean;
  sectionLabels?: boolean;
  sectionFilter?: string;
  materialColors?: boolean;
  materialFilter?: string;
  unassignedLabel?: string;
}

export function projectViewport(project: StructuralProject): ImportedScene {
  const scene = new Group();
  const bounds = new Box3();
  const dispose = () => scene.clear();
  const viewport: LoadedScenePackage = {
    model: { scene, bounds, sourceNames: new WeakMap(), dispose },
    sceneGraph: {
      mode: "structural", fileName: project.name, projectTitle: project.name, fileSizeBytes: 0, revisionId: project.revisionId,
      geometryKind: "fullScale", scaleDenominator: null, displayUnit: project.displayLength, sourceApplication: null, sourceUnit: "m",
      totalNodes: 0, totalMeshes: 0, totalVertices: 0, totalTriangles: 0, sceneBoundsMeters: [0, 0, 0],
      components: {}, componentOrder: [], rootComponentIds: [], layers: {}, rootLayerIds: [], groups: {}, rootGroupIds: [],
      materials: {}, diagnostics: { sha256Verified: null, nodeMatchStrategy: "extras", warnings: [], matchedCount: 0 },
    },
    objectByComponentId: new Map(), resolveComponentId: () => null, dispose,
  };
  const scope = { projectId: project.id, modelId: project.id, revisionId: project.revisionId };
  const normalized = normalizeGltf(viewport, scope);
  const { bounds: modelBounds } = viewport.model;
  return { ...viewport, ...normalized, timings: {}, data: {
    ...normalized, scope, bounds: { min: modelBounds.isEmpty() ? [0, 0, 0] : modelBounds.min.toArray(),
      max: modelBounds.isEmpty() ? [0, 0, 0] : modelBounds.max.toArray() },
    source: { format: "structural", name: project.name, byteLength: 0, sha256: null, application: "AKS", units: "m",
      metersPerUnit: 1, upAxis: "Z", origin: [0, 0, 0] },
    async readProperties() { return []; },
  } };
}

/** CAD Z-up SI -> Three.js Y-up viewport space */
export function viewPosition(position: Vector, origin: Vector): Vector {
  return [position[0] - origin[0], position[2] - origin[1], -position[1] - origin[2]];
}

/** Exact inverse: Three.js Y-up viewport space -> CAD Z-up SI */
export function modelPosition(viewPos: Vector, origin: Vector): Vector {
  return [viewPos[0] + origin[0], -(viewPos[2] + origin[2]), viewPos[1] + origin[1]];
}

/** Direction vector inverse: Three.js Y-up direction -> CAD Z-up direction */
export function modelDirection(viewDir: Vector): Vector {
  return [viewDir[0], -viewDir[2], viewDir[1]];
}

export function structuralScene(model: StructuralModel, query: StructuralQuery, origin: Vector, tolerance: number) {
  const hidden = getHiddenEntityIds(model);
  const modifiedIds = new Set((model.modifications ?? []).map((m) => m.entityId));
  const points = model.nodes
    .filter((node) => !hidden.has(node.id))
    .map((node) => ({
      id: node.id,
      label: node.label,
      position: viewPosition(node.position, origin),
      modified: modifiedIds.has(node.id),
    }));
  const byId = new Map(points.map((point) => [point.id, point]));
  const lines = model.members.flatMap((member) => {
    if (hidden.has(member.id)) return [];
    const start = byId.get(member.startNodeId);
    const end = byId.get(member.endNodeId);
    const frame = query.getMemberFrame(member.id);
    if (!start || !end || !frame) return [];
    const length = query.getMemberLength(member.id)!;
    const span = member.endOffsetsM ? resolveActionSpan(member, modelPosition(start.position, origin), modelPosition(end.position, origin), "clear-span") : undefined;
    const offsets = member.endOffsetsM;
    const offsetStart = offsets?.start && add(start.position, viewPosition(offsets.start, [0, 0, 0]));
    const offsetEnd = offsets?.end && add(end.position, viewPosition(offsets.end, [0, 0, 0]));
    return [{
      id: member.id,
      memberType: member.type,
      label: member.label,
      section: query.getMemberSection(member.id),
      material: query.getMemberMaterial(member.id),
      sectionRotationRad: member.sectionRotationRad ?? 0,
      sectionReflected: member.sectionReflected ?? false,
      length,
      start: start.position,
      end: end.position,
      physicalSpan: span ? { start: viewPosition(span.start, origin), end: viewPosition(span.end, origin), length: span.lengthM } : undefined,
      offsetGeometry: offsets ? { start: offsetStart, end: offsetEnd } : undefined,
      directions: [frame.x, frame.y, frame.z].map((axis) => viewPosition(axis, [0, 0, 0])),
      axisLength: Math.min(length * 0.22, 2),
      modified: modifiedIds.has(member.id),
    }];
  });
  const linesById = new Map(lines.map((line) => [line.id, line]));
  const targets = [...new Set(model.supports.flatMap(({ target }) => target.kind === "node" ? [target.id] : []))];
  const supports = targets.flatMap((id) => byId.get(id) ?? []);
  const bounds = new Box3();
  const vector = new Vector3();
  for (const { position } of points) bounds.expandByPoint(vector.set(...position));
  const surfaceSections = new Map((model.surfaceSections ?? []).map((section) => [section.id, section]));
  const surfaces = model.surfaces.flatMap((surface) => {
    if (surface.type !== "planar" || hidden.has(surface.id)) return [];
    const geometry = evaluateSurfaceGeometry(surface, tolerance).properties;
    if (!geometry) return [];
    const section = surface.sectionId ? surfaceSections.get(surface.sectionId) : undefined;
    const thickness = section?.thicknessM ?? 0;
    const mid = surfaceMidOffset(surface, section);
    const surfaceBounds = new Box3();
    const heights = thickness > 0 && mid !== undefined ? [0, mid - thickness / 2, mid + thickness / 2] : [0];
    for (const point of surface.outer) for (const height of heights)
      surfaceBounds.expandByPoint(vector.set(...viewPosition(surfaceToWorld(surface.frame, point, height), origin)));
    bounds.union(surfaceBounds);
    return [{ surface, section, material: section?.materialId ? query.getMaterial(section.materialId) : undefined,
      bounds: surfaceBounds, centroid: geometry.centroidLocal }];
  });
  const surfacesById = new Map(surfaces.map((item) => [item.surface.id, item]));
  const fitBounds = (id?: string | null) => {
    const point = id && byId.get(id), line = id && linesById.get(id);
    if (point) return new Box3().setFromCenterAndSize(new Vector3(...point.position), new Vector3(1, 1, 1));
    if (line) return new Box3().setFromPoints([new Vector3(...line.start), new Vector3(...line.end)]);
    if (id && surfacesById.has(id)) return surfacesById.get(id)!.bounds.clone();
    return bounds;
  };
  return { points, lines, surfaces, supports, byId, linesById, surfacesById, bounds, fitBounds, origin, globalOrigin: viewPosition([0, 0, 0], origin) };
}

export type StructuralScene = ReturnType<typeof structuralScene>;
