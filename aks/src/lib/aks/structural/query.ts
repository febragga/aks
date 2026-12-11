import { distance, finiteVector, memberGeometry } from "./geometry.ts";
import { evaluateSection, hasSectionGeometry } from "./sections/engine.ts";
import { evaluateMaterial } from "./materials/engine.ts";
import { evaluateMemberStiffness } from "./materials/member.ts";
import { geometryToleranceM, type Entity, type PhysicalAssociation, type StructuralDiagnostic, type StructuralMember, type StructuralModel, type Vector } from "./model.ts";

export const entityCollections = ["nodes", "members", "surfaces", "sections", "materials", "connections", "supports",
  "releases", "loadCases", "loads", "combinations", "retained"] as const;

const geometryCache = new WeakMap<StructuralMember, {
  start: Vector; end: Vector; toleranceM: number; geometry: ReturnType<typeof memberGeometry>;
}>();

export function structuralQuery(model: StructuralModel, toleranceM = geometryToleranceM) {
  const nodes = byId(model.nodes);
  const members = byId(model.members);
  const sections = byId(model.sections);
  const materials = byId(model.materials);
  const entities = new Map<string, Entity>();
  for (const kind of entityCollections) for (const entity of model[kind]) entities.set(entity.id, entity);
  for (const link of model.rigidLinks ?? []) entities.set(link.id, link);
  const adjacency = new Map(model.nodes.map((node) => [node.id, [] as StructuralMember[]]));
  const sectionMembers = new Map<string, StructuralMember[]>();
  const materialMembers = new Map<string, StructuralMember[]>();
  const geometry = new Map<string, ReturnType<typeof memberGeometry>>();
  const physical = new Map<string, PhysicalAssociation[]>();
  const analytical = new Map<string, PhysicalAssociation[]>();
  for (const association of model.physicalAssociations) {
    append(physical, association.analyticalId, association);
    append(analytical, JSON.stringify([association.physical.sourceId, association.physical.expressId]), association);
  }
  for (const member of model.members) {
    if (member.sectionId) append(sectionMembers, member.sectionId, member);
    if (member.materialId) append(materialMembers, member.materialId, member);
    adjacency.get(member.startNodeId)?.push(member);
    if (member.endNodeId !== member.startNodeId) adjacency.get(member.endNodeId)?.push(member);
    const start = nodes.get(member.startNodeId), end = nodes.get(member.endNodeId);
    if (start && end) {
      let cached = geometryCache.get(member);
      if (!cached || cached.start !== start.position || cached.end !== end.position || cached.toleranceM !== toleranceM) {
        cached = { start: start.position, end: end.position, toleranceM,
          geometry: memberGeometry(start.position, end.position, member.referenceZ, member.rollRad, toleranceM) };
        geometryCache.set(member, cached);
      }
      geometry.set(member.id, cached.geometry);
    }
  }

  function getConnectedComponents() {
    const seen = new Set<string>();
    const components: string[][] = [];
    for (const { id } of model.nodes) {
      if (seen.has(id)) continue;
      const connected = [id];
      seen.add(id);
      for (let i = 0; i < connected.length; i++) {
        const current = connected[i];
        for (const member of adjacency.get(current) ?? []) {
          const other = member.startNodeId === current ? member.endNodeId : member.startNodeId;
          if (seen.has(other) || !nodes.has(other)) continue;
          seen.add(other);
          connected.push(other);
        }
      }
      components.push(connected);
    }
    return components;
  }
  function getDiagnostics() {
    const result = [...model.importDiagnostics];
    function report(code: StructuralDiagnostic["code"], category: StructuralDiagnostic["category"],
      severity: StructuralDiagnostic["severity"], entity: Entity, evidence?: StructuralDiagnostic["evidence"]) {
      result.push({ code, category, severity, entityId: entity.id, evidence, provenance: entity.provenance });
    }
    // Retain one witness per occupied cell. Dense coincident imports stay bounded.
    const cells = new Map<number, Map<number, Map<number, { id: string; position: Vector }>>>();
    const cellSize = Math.max(toleranceM / 2, Number.MIN_VALUE);
    for (const node of model.nodes) {
      if (!finiteVector(node.position)) {
        report("invalid-position", "integrity", "error", node);
        continue;
      }
      if (!adjacency.get(node.id)?.length) report("isolated-node", "geometry", "info", node);
      const [x, y, z] = node.position.map((coordinate) => Math.floor(coordinate / cellSize));
      let witness: string | undefined;
      for (let i = -2; i <= 2 && !witness; i++) {
        const plane = cells.get(x + i);
        if (!plane) continue;
        for (let j = -2; j <= 2 && !witness; j++) {
          const row = plane.get(y + j);
          if (!row) continue;
          for (let k = -2; k <= 2 && !witness; k++) {
            const candidate = row.get(z + k);
            if (candidate && distance(candidate.position, node.position) <= toleranceM) witness = candidate.id;
          }
        }
      }
      if (witness) report("coincident-nodes", "geometry", "warning", node, [witness, toleranceM]);
      let plane = cells.get(x);
      if (!plane) { plane = new Map(); cells.set(x, plane); }
      let row = plane.get(y);
      if (!row) { row = new Map(); plane.set(y, row); }
      if (!row.has(z)) row.set(z, node);
    }
    const pairs = new Map<string, string>();
    for (const member of model.members) {
      const { startNodeId, endNodeId } = member;
      const key = JSON.stringify([startNodeId, endNodeId].sort());
      const duplicate = pairs.get(key);
      if (duplicate) report("duplicate-member", "geometry", "warning", member, [duplicate]);
      else pairs.set(key, member.id);
      const shape = geometry.get(member.id);
      if (!shape) report("invalid-reference", "integrity", "error", member, [startNodeId, endNodeId]);
      else if (shape.lengthM <= toleranceM) report("short-member", "geometry", "error", member, [shape.lengthM, toleranceM]);
      else if (!shape.frame || shape.rejectedReference) report("invalid-frame", "geometry", shape.frame ? "warning" : "error", member);
      const section = member.sectionId && sections.get(member.sectionId);
      const material = member.materialId && materials.get(member.materialId);
      if (!section) report(member.sectionId ? "invalid-reference" : "missing-section", member.sectionId ? "integrity" : "readiness", member.sectionId ? "error" : "info", member);
      else if (!section.properties?.areaM2 && !hasSectionGeometry(evaluateSection(section))) {
        report("missing-section-properties", "readiness", "info", member, [section.id]);
      }
      if (member.sectionRotationRad !== undefined && !Number.isFinite(member.sectionRotationRad)) {
        report("invalid-section-orientation", "integrity", "error", member);
      }
      if (!material) report(member.materialId ? "invalid-reference" : "missing-material", member.materialId ? "integrity" : "readiness", member.materialId ? "error" : "info", member);
      else if (!evaluateMaterial(material).readiness.linearIsotropicElastic) {
        report("missing-material-properties", "readiness", "info", member, [material.id]);
      }
    }
    for (const material of model.materials) for (const issue of evaluateMaterial(material).issues) {
      report(issue.code, "readiness", issue.severity, material,
        [...(issue.property ? [issue.property] : []), ...(issue.relativeDifference !== undefined ? [issue.relativeDifference] : [])]);
    }
    for (const section of model.sections) {
      const evaluation = evaluateSection(section);
      if (evaluation.status === "unsupported" || evaluation.status === "incomplete") {
        report("unsupported-section-geometry", "geometry", "info", section, [evaluation.issue]);
      } else if (evaluation.status === "invalid") {
        report("invalid-section-geometry", "geometry", "error", section, [evaluation.issue]);
      } else if (evaluation.status === "partial" && evaluation.declared.torsion.value === null) {
        report("missing-section-torsion", "readiness", "info", section);
      }
    }
    for (const mod of model.modifications ?? []) {
      const entity = entities.get(mod.entityId);
      if (entity) report("modified-from-ifc", "authoring", "info", entity, [mod.reason ?? "edited"]);
    }
    return result;
  }

  return {
    getEntity: (id: string) => entities.get(id),
    getNode: (id: string) => nodes.get(id),
    getMember: (id: string) => members.get(id),
    getModification: (id: string) => model.modifications?.find((m) => m.entityId === id),
    getGroupsForEntity: (id: string) => (model.groups ?? []).filter((g) => g.entityIds.includes(id)),
    getMemberNodes: (id: string) => {
      const member = members.get(id);
      return member ? [nodes.get(member.startNodeId), nodes.get(member.endNodeId)] as const : undefined;
    },
    getIncidentMembers: (id: string): readonly StructuralMember[] => adjacency.get(id) ?? [],
    getMemberLength: (id: string) => geometry.get(id)?.lengthM,
    getMemberFrame: (id: string) => geometry.get(id)?.frame,
    getMemberSection: (id: string) => sections.get(members.get(id)?.sectionId ?? ""),
    getSection: (id: string) => sections.get(id),
    getSectionMembers: (id: string): readonly StructuralMember[] => sectionMembers.get(id) ?? [],
    getMemberMaterial: (id: string) => materials.get(members.get(id)?.materialId ?? ""),
    getMaterial: (id: string) => materials.get(id),
    getMaterialMembers: (id: string): readonly StructuralMember[] => materialMembers.get(id) ?? [],
    getMemberStiffness: (id: string, gravityMS2?: number) => {
      const member = members.get(id);
      const section = sections.get(member?.sectionId ?? "");
      const material = materials.get(member?.materialId ?? "");
      const shape = geometry.get(id);
      return member && section && material && shape?.frame && shape.lengthM > toleranceM
        ? evaluateMemberStiffness(evaluateSection(section), evaluateMaterial(material, gravityMS2), member, shape.lengthM) : undefined;
    },
    getSourceReferences: (id: string) => entities.get(id)?.provenance.references ?? [],
    getPhysicalAssociations: (id: string): readonly PhysicalAssociation[] => physical.get(id) ?? [],
    getAnalyticalAssociations: (sourceId: string, expressId: number): readonly PhysicalAssociation[] =>
      analytical.get(JSON.stringify([sourceId, expressId])) ?? [],
    getIsolatedNodes: () => model.nodes.filter(({ id }) => !adjacency.get(id)?.length),
    getDiagnostics,
    getConnectedComponents,
    getSummary: () => ({
      nodes: nodes.size, members: members.size, surfaces: model.surfaces.length, components: getConnectedComponents().length,
      analysisReadiness: "not-evaluated" as const,
    }),
  };
}
export type StructuralQuery = ReturnType<typeof structuralQuery>;

function byId<T extends Entity>(entities: readonly T[]) {
  return new Map(entities.map((entity) => [entity.id, entity]));
}
function append<K, T>(map: Map<K, T[]>, key: K, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
