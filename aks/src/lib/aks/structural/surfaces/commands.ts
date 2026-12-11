import type { CommandError } from "../commands.ts";
import type { PlanarStructuralSurface, StructuralModel, SurfaceSection, Vector } from "../model.ts";
import { evaluateSurfaceBoundary, evaluateSurfaceConnection, surfaceModelIndex } from "./engine.ts";
import { evaluateSurfaceGeometry, reframeSurface, surfaceToLocal, surfaceToWorld } from "./geometry.ts";

export type SurfaceCommand =
  | { readonly type: "create-surface" | "update-surface"; readonly surface: PlanarStructuralSurface }
  | { readonly type: "delete-surface"; readonly id: string }
  | { readonly type: "create-surface-section" | "update-surface-section"; readonly section: SurfaceSection }
  | { readonly type: "delete-surface-section"; readonly id: string }
  | { readonly type: "reframe-surface"; readonly id: string; readonly direction: Vector; readonly flipNormal?: boolean };

type EditResult = { readonly model: StructuralModel; readonly id: string; readonly created: boolean } | CommandError;

export function editSurfaceModel(model: StructuralModel, command: SurfaceCommand, usedIds: Set<string>,
  tolerance: number): EditResult {
  switch (command.type) {
    case "create-surface-section":
    case "update-surface-section": {
      const section = { ...command.section, label: command.section.label.trim() };
      const sections = model.surfaceSections ?? [];
      const created = command.type === "create-surface-section";
      if (created ? usedIds.has(section.id) : !sections.some(({ id }) => id === section.id))
        return created ? "duplicate-id" : "missing-entity";
      if (!section.id.trim() || !section.label || !Number.isFinite(section.thicknessM) || section.thicknessM <= 0
        || (section.materialId && !model.materials.some(({ id }) => id === section.materialId))) return "invalid-parameters";
      return { model: { ...model, surfaceSections: created ? [...sections, section]
        : sections.map((item) => item.id === section.id ? section : item) }, id: section.id, created };
    }
    case "delete-surface-section": {
      if (!model.surfaceSections?.some(({ id }) => id === command.id)) return "missing-entity";
      if (model.surfaces.some((surface) => surface.type === "planar" && surface.sectionId === command.id)) return "has-dependencies";
      return { model: { ...model, surfaceSections: model.surfaceSections.filter(({ id }) => id !== command.id) },
        id: command.id, created: false };
    }
    case "delete-surface": {
      if (!model.surfaces.some(({ id }) => id === command.id)) return "missing-entity";
      if (model.loads.some(({ target }) => target.kind === "surface" && target.id === command.id)
        || model.supports.some(({ target }) => target.kind === "surface" && target.id === command.id)
        || model.groups?.some(({ entityIds }) => entityIds.includes(command.id))
        || model.importDiagnostics.some(({ entityId }) => entityId === command.id)
        || model.surfaces.some((surface) => surface.type === "planar"
          && surface.connections.some(({ target }) => target.kind === "surface" && target.id === command.id))) return "has-dependencies";
      return { model: { ...model, surfaces: model.surfaces.filter(({ id }) => id !== command.id),
        physicalAssociations: model.physicalAssociations.filter(({ analyticalId }) => analyticalId !== command.id) },
        id: command.id, created: false };
    }
    case "reframe-surface": {
      const old = model.surfaces.find(({ id }) => id === command.id);
      if (!old || old.type !== "planar") return "missing-entity";
      // Conditions tied to local axes need an explicit engineering decision before reorientation.
      if (old.boundaries.some(({ frame }) => frame === "surface-local")
        || old.connections.some(({ conditions, frame }) => conditions && frame === "surface-local")) return "has-dependencies";
      const surface = reframeSurface(old, command.direction, command.flipNormal);
      if (!surface) return "invalid-axis";
      const point = (p: Parameters<typeof surfaceToWorld>[1]) => {
        const [x, y] = surfaceToLocal(surface.frame, surfaceToWorld(old.frame, p));
        return [x, y] as const;
      };
      const surfaces = model.surfaces.map((item) => {
        if (item.id === surface.id) return surface;
        if (item.type !== "planar" || !item.connections.some(({ target }) => target.id === surface.id)) return item;
        return { ...item, connections: item.connections.map((connection) => {
          const d = connection.targetDomain;
          if (connection.target.kind !== "surface" || connection.target.id !== surface.id || !d) return connection;
          return { ...connection, targetDomain: d.kind === "point" ? { ...d, point: point(d.point) }
            : { ...d, start: point(d.start), end: point(d.end) } };
        }) };
      });
      return { model: { ...model, surfaces }, id: surface.id, created: false };
    }
    case "create-surface":
    case "update-surface": {
      const created = command.type === "create-surface";
      const old = model.surfaces.find(({ id }) => id === command.surface.id);
      const surface = { ...command.surface, label: command.surface.label.trim() };
      if (created ? usedIds.has(surface.id) : old?.type !== "planar") return created ? "duplicate-id" : "missing-entity";
      if (!surface.id.trim() || !surface.label || evaluateSurfaceGeometry(surface, tolerance).issues.length
        || (surface.reference.kind === "custom" && !Number.isFinite(surface.reference.offsetM))) return "invalid-parameters";
      const previouslyOwned = new Set(old?.type === "planar"
        ? [...old.openings, ...old.connections, ...old.boundaries].map(({ id }) => id) : []);
      const nestedIds = new Set([surface.id]);
      for (const child of [...surface.openings, ...surface.connections, ...surface.boundaries]) {
        if (!child.id.trim() || !child.label.trim() || nestedIds.has(child.id)
          || (usedIds.has(child.id) && !previouslyOwned.has(child.id))) return "duplicate-id";
        nestedIds.add(child.id);
      }
      const next = { ...model, surfaces: created ? [...model.surfaces, surface]
        : model.surfaces.map((item) => item.id === surface.id ? surface : item) };
      const index = surfaceModelIndex(next);
      if (surface.sectionId && !index.sections.has(surface.sectionId)) return "missing-entity";
      if (surface.connections.some((item) => {
        const issue = evaluateSurfaceConnection(surface, item, index, tolerance);
        return issue === "orphan" || (item.confirmation === "confirmed" && issue !== undefined);
      }) || surface.boundaries.some((item) => evaluateSurfaceBoundary(surface, item, tolerance))) return "invalid-parameters";
      return { model: next, id: surface.id, created };
    }
  }
}

export function preservesSurfaceReferences(before: StructuralModel, after: StructuralModel, tolerance: number) {
  if (before.surfaces.length === 0 || (before.surfaces === after.surfaces && before.nodes === after.nodes && before.members === after.members)) return true;
  const previous = surfaceModelIndex(before);
  const next = surfaceModelIndex(after);
  for (const surface of after.surfaces) {
    if (surface.type !== "planar") continue;
    const old = previous.surfaces.get(surface.id);
    const previousConnections = new Map(old?.type === "planar" ? old.connections.map((item) => [item.id, item]) : []);
    for (const item of surface.connections) {
      const issue = evaluateSurfaceConnection(surface, item, next, tolerance);
      if (issue === "orphan") return false;
      const original = previousConnections.get(item.id);
      if (issue && original?.confirmation === "confirmed" && item.confirmation === "confirmed" && old?.type === "planar"
        && !evaluateSurfaceConnection(old, original, previous, tolerance)) return false;
    }
  }
  return true;
}
