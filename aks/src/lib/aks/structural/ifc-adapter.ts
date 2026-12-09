import type { IfcSceneInfo } from "../../geogen/importers/ifc/scene.ts";
import type { IfcEntity, IfcUnit } from "../../geogen/importers/ifc/types.ts";
import { distance, memberGeometry, transformDirection } from "./geometry.ts";
import { ifcClass, ifcGeometry, stepId, stepIds } from "./ifc-geometry.ts";
import { interpretIfcProfile } from "./sections/ifc-profile.ts";
import { interpretIfcMaterial } from "./materials/ifc-material.ts";
import {
  emptyStructuralModel, geometryToleranceM, importedId, type DofCondition, type DofConditions, type Entity,
  type Provenance, type SourceReference, type StructuralDiagnostic, type StructuralLoad, type StructuralMaterial,
  type StructuralModel, type StructuralNode, type StructuralProject, type StructuralSection, type StructuralSource, type Vector,
} from "./model.ts";

type IfcInput = Pick<IfcSceneInfo, "index" | "schema" | "units" | "structuralResources">;
const named = (item: IfcEntity | undefined, name: string) => ifcClass(item) === name.toUpperCase();
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : undefined;
const text = (value: unknown) => typeof value === "string" ? value : undefined;
const isItem = (item: IfcEntity) => /^IfcStructural(?:.*Member|.*Connection|.*Action|.*Reaction)/i.test(item.className);
const isMemberRelation = (className: string) => /^IfcRelConnects(?:StructuralMember|WithEccentricity)$/i.test(className);
const relevant = (item: IfcEntity) => /^Ifc(?:Structural|Boundary|RelConnectsStructural|RelConnectsWithEccentricity)/i.test(item.className);

function convert(value: number, unit?: IfcUnit) {
  if (unit?.siFactor == null || unit.siFactor <= 0 || unit.siOffset) return;
  return number(value * unit.siFactor);
}

const dofs = ["tx", "ty", "tz", "rx", "ry", "rz"] as const;
function readConditions(item: IfcEntity, units: IfcInput["units"], legacy: boolean): DofConditions {
  return Object.fromEntries(dofs.map((dof, i) => {
    const axis = "XYZ"[i % 3];
    const modern = i < 3 ? "TranslationalStiffness" : "RotationalStiffness";
    const alternate = i < 3 ? "LinearStiffness" : "RotationalStiffness";
    const raw = item.attributes[modern + axis] ?? item.attributes[alternate + axis];
    let condition: DofCondition = { type: "unknown" };
    if (raw === true || raw === "T" || (legacy && raw === -1)) condition = { type: "fixed" };
    else if (raw === false || raw === "F" || raw === 0) condition = { type: "free" };
    else if (typeof raw === "number" && raw > 0) {
      const stiffness = convert(raw, units[i < 3 ? "LINEARSTIFFNESSUNIT" : "ROTATIONALSTIFFNESSUNIT"]);
      if (stiffness !== undefined) condition = { type: "spring", stiffness };
    }
    return [dof, condition];
  }));
}

export function structuralProjectFromIfc(ifc: IfcInput, options: {
  name: string; sha256?: string | null; fallbackId?: string; crs?: string; hasPhysical: boolean; unassignedLabel?: string;
}): StructuralProject {
  const { index, units } = ifc;
  const revision = options.sha256 || options.fallbackId || crypto.randomUUID();
  const sourceId = "ifc:" + revision;
  const source: StructuralSource = {
    id: sourceId, revisionId: revision, format: "ifc", name: options.name, schema: ifc.schema,
    sha256: options.sha256 ?? undefined, crs: options.crs,
    units: Object.fromEntries(Object.entries(units).map(([key, value]) => [key, { unit: value.label, siFactor: value.siFactor, siOffset: value.siOffset }])),
  };
  const records = new Map(index.byId);
  for (const resource of ifc.structuralResources ?? []) if (!records.has(resource.expressId)) records.set(resource.expressId, resource);
  const get = (id: number | undefined) => id === undefined ? undefined : records.get(id);
  const from = (item: IfcEntity, field: string) => get(stepId(item.attributes[field]));
  const reference = (item: IfcEntity): SourceReference => ({
    sourceId, className: item.className, expressId: item.expressId, globalId: item.globalId ?? undefined,
  });
  const provenance = (item: IfcEntity, method?: string, extra: IfcEntity[] = []): Provenance => ({
    origin: method ? "ifc-derived" : "ifc-declared", method, references: [item, ...extra].map(reference),
  });
  const base = (scope: string, item: IfcEntity, method?: string, extra?: IfcEntity[]): Entity => ({
    id: importedId(scope, item.className, index.persistentGuid(item), item.expressId), label: item.name,
    provenance: provenance(item, method, extra),
  });
  const lengthFactor = convert(1, units.LENGTHUNIT);
  const geometry = ifcGeometry(records, lengthFactor, geometryToleranceM);
  const analytical = [...index.byId.values()].filter(relevant);
  const modelRecords = analytical.filter((item) => named(item, "IfcStructuralAnalysisModel"));
  const assignments = modelRecords.map((item) => {
    const edges = (index.outgoing.get(item.expressId) ?? []).filter(({ kind }) => kind === "group");
    const entities = new Map<number, IfcEntity>();
    const pending = [...edges.map(({ to }) => to), ...stepIds(item.attributes.LoadedBy), ...stepIds(item.attributes.HasResults)];
    for (let i = 0; i < pending.length; i++) {
      const id = pending[i];
      const entry = get(id);
      if (!entry || !relevant(entry) || entities.has(id)) continue;
      entities.set(id, entry);
      if (/^IfcStructuralLoad(?:Case|Group)$/i.test(entry.className)) {
        const relations = (index.outgoing.get(id) ?? []).filter(({ kind }) => kind === "group");
        for (const relation of relations) {
          pending.push(relation.to);
          edges.push(relation);
        }
      }
    }
    return { item, entities: [...entities.values()], edges };
  });
  const assigned = new Set(assignments.flatMap(({ entities }) => entities.map(({ expressId }) => expressId)));
  const unassigned = analytical.filter((item) => isItem(item) && !assigned.has(item.expressId));
  const shared = new Set(modelRecords.flatMap((item) => [
    ...stepIds(item.attributes.LoadedBy), ...stepIds(item.attributes.HasResults),
  ]));
  const unassignedGroups = analytical.filter((item) => !isItem(item) && !assigned.has(item.expressId) && !shared.has(item.expressId) &&
    /^IfcStructural(?:LoadCase|LoadGroup|ResultGroup)/i.test(item.className));
  const legacy = /^IFC2X3/i.test(ifc.schema);

  function convertModel(group: typeof assignments[number] | undefined, entities: readonly IfcEntity[]): StructuralModel {
    const modelEntity: Entity = group ? base(sourceId, group.item) : {
      id: sourceId + "/unassigned", label: modelRecords.length ? options.unassignedLabel ?? "Unassigned IFC items" : options.name,
      provenance: { origin: "ifc-derived", method: "unassigned-ifc" },
    };
    const model = emptyStructuralModel(modelEntity.id, modelEntity.label, modelEntity.provenance);
    const nodes = new Map<string, StructuralNode>();
    const nodeByExpress = new Map<number, { node: StructuralNode; key?: string }>();
    const vertexNodes = new Map<string, StructuralNode[]>();
    const sections = new Map<number, StructuralSection>();
    const materials = new Map<number, StructuralMaterial>();
    const objects = new Map<number, Entity>();
    const retained = new Map<number, StructuralModel["retained"][number]>();
    const members: StructuralModel["members"][number][] = [];
    const surfaces: StructuralModel["surfaces"][number][] = [];
    const supports: StructuralModel["supports"][number][] = [];
    const connections: StructuralModel["connections"][number][] = [];
    const physicalAssociations: StructuralModel["physicalAssociations"][number][] = [];
    const diagnostics: StructuralDiagnostic[] = [];
    const entityIds = new Set(entities.map(({ expressId }) => expressId));
    const modelScope = model.id;
    const sharedPlacement = stepId(group?.item.attributes.SharedPlacement);
    const addDiagnostic = (code: StructuralDiagnostic["code"], entity?: Entity, evidence?: StructuralDiagnostic["evidence"]) =>
      diagnostics.push({ code, category: "import", severity: code === "physical-only" || code === "physical-material-without-analytical-assignment" ? "info" : "warning",
        entityId: entity?.id, evidence, provenance: entity?.provenance ?? model.provenance });

    function retain(item: IfcEntity, depth = 0) {
      if (depth > 64 || retained.has(item.expressId)) return;
      const representationIds = (item.representations ?? []).flatMap(({ itemIds }) => itemIds);
      const record = { ...base(modelScope + "/record", item), attributes: item.attributes, representationIds };
      retained.set(item.expressId, record);
      const related = [
        ...representationIds, ...(item.representations ?? []).flatMap(({ contextId }) => contextId ?? []),
        ...Object.values(item.attributes).flatMap(stepIds),
      ];
      for (const id of related) {
        const entry = get(id);
        if (entry && (!index.byId.has(id) || relevant(entry) && !isItem(entry))) retain(entry, depth + 1);
      }
      return record;
    }

    function registerMaterial(root: IfcEntity) {
      const existing = materials.get(root.expressId);
      if (existing) return existing;
      const { material, missingUnits, conflicts, ambiguousClass } = interpretIfcMaterial(index, root, modelScope, sourceId);
      materials.set(root.expressId, material);
      if (missingUnits.length) addDiagnostic("missing-material-properties", material, missingUnits);
      if (conflicts.length || ambiguousClass) addDiagnostic("ambiguous-property", material, conflicts);
      return material;
    }

    function propertyAssignments(item: IfcEntity) {
      const assignment = index.materialAssignment(item.expressId);
      const details = index.materialTree(assignment.effective);
      const profileRelations = (index.outgoing.get(item.expressId) ?? []).filter(({ className }) => className === "IfcRelAssociatesProfileProperties");
      const additionalProfiles = profileRelations.flatMap(({ to }) => {
        const properties = get(to);
        if (!properties) return [];
        retain(properties);
        return from(properties, "ProfileDefinition") ?? [];
      });
      const sweptProfiles = (item.representations ?? []).flatMap(({ itemIds }) => itemIds.flatMap((id) => {
        const solid = get(id);
        if (ifcClass(solid) !== "IFCEXTRUDEDAREASOLID") return [];
        const profile = from(solid!, "SweptArea");
        return profile ? [profile] : [];
      }));
      const profiles = [...new Set([...details.filter(({ className }) => /ProfileDef$/i.test(className)), ...additionalProfiles, ...sweptProfiles])];
      if (profiles.length > 1) addDiagnostic("ambiguous-property", base(modelScope, item));
      if (assignment.effective.length > 1) addDiagnostic("ambiguous-assignment", base(modelScope, item),
        assignment.effective.map(({ expressId }) => expressId));
      if (assignment.overridden.some((root) => !assignment.effective.includes(root))) {
        addDiagnostic("ambiguous-property", base(modelScope, item),
          ["occurrence-material-overrides-type", ...assignment.overridden.map(({ expressId }) => expressId)]);
      }
      const profile = profiles.length === 1 ? profiles[0] : undefined;
      for (const root of [...details, ...assignment.overridden]) {
        if (named(root, "IfcMaterial") || assignment.effective.includes(root) || assignment.overridden.includes(root)) registerMaterial(root);
      }
      const root = assignment.effective.length === 1 ? assignment.effective[0] : undefined;
      const profileSet = named(root, "IfcMaterialProfileSet") ? root
        : root && named(root, "IfcMaterialProfileSetUsage") ? from(root, "ForProfileSet") : undefined;
      const profileItems = stepIds(profileSet?.attributes.MaterialProfiles);
      const profileItem = profileItems.length === 1 && !profileSet?.attributes.CompositeProfile ? get(profileItems[0]) : undefined;
      const homogeneous = profileItem && profile && from(profileItem, "Profile") === profile ? from(profileItem, "Material") : undefined;
      const material = homogeneous && named(homogeneous, "IfcMaterial") ? materials.get(homogeneous.expressId)
        : root ? materials.get(root.expressId) : undefined;
      if (profile && !sections.has(profile.expressId)) {
        const dimensionsM: Record<string, number> = {};
        const fields = /(?:Dim|Radius|Width|Depth|Thickness|SemiAxis\d)$/i;
        for (const [key, value] of Object.entries(profile.attributes)) {
          if (!fields.test(key) || typeof value !== "number") continue;
          const si = convert(value, units.LENGTHUNIT);
          if (si !== undefined) dimensionsM[key] = si;
        }
        const properties: { areaM2?: number; iyM4?: number; izM4?: number } = {};
        const declaredProfileProperties = profileRelations.map(({ to }) => get(to)).filter((entry) => entry && from(entry, "ProfileDefinition") === profile);
        if (declaredProfileProperties.length === 1) {
          const attrs = declaredProfileProperties[0]!.attributes;
          const area = number(attrs.CrossSectionArea);
          if (area !== undefined) properties.areaM2 = convert(area, units.AREAUNIT);
          // IFC2x3 profile-axis conventions need a separate orientation mapping before assigning inertia.
        }
        sections.set(profile.expressId, { ...base(modelScope, profile, undefined, declaredProfileProperties.filter((entry): entry is IfcEntity => entry !== undefined)),
          label: text(profile.attributes.ProfileName) || profile.name,
          category: "ifc", profileType: profile.className, attributes: profile.attributes, dimensionsM, properties,
          ...interpretIfcProfile(profile, get, lengthFactor, legacy) });
      }
      const ifcMaterialAssociations = assignment.relations.map(({ expressId, className }) => {
        const relation = get(expressId);
        if (relation) retain(relation);
        return relation ? reference(relation) : { sourceId, expressId, className };
      });
      return { sectionId: profile && sections.get(profile.expressId)?.id, materialId: material?.id,
        ...(ifcMaterialAssociations.length && { ifcMaterialAssociations }) };
    }

    if (group) {
      retain(group.item);
      for (const { expressId } of group.edges) {
        const relation = get(expressId);
        if (relation) retain(relation);
      }
    }
    if (!group && modelRecords.length && entities.some(isItem)) addDiagnostic("unassigned-items");
    if (options.hasPhysical && !analytical.length) addDiagnostic("physical-only");
    if (entities.some(isItem) && !lengthFactor) addDiagnostic("unknown-length-unit");

    for (const item of entities) {
      retain(item);
      if (isItem(item) && sharedPlacement !== undefined && item.placement !== null && item.placement !== sharedPlacement) {
        addDiagnostic("ambiguous-assignment", retained.get(item.expressId), [sharedPlacement, item.placement]);
      }
      if (!named(item, "IfcStructuralPointConnection")) continue;
      const entity = base(modelScope, item);
      const rep = geometry.reference(item, sharedPlacement);
      const point = rep?.ids.length === 1 ? geometry.vertex(rep.ids[0], rep.frame) : undefined;
      if (!point || !rep) {
        addDiagnostic("unsupported-representation", retained.get(item.expressId), [item.expressId]);
        continue;
      }
      const vertex = point.vertexId === undefined ? undefined : get(point.vertexId);
      const node: StructuralNode = { ...entity, position: point.position,
        provenance: provenance(item, "ifc-reference-in-project-frame", vertex ? [vertex] : []) };
      const key = point.vertexId === undefined ? undefined : rep.scope + "/" + point.vertexId;
      nodes.set(node.id, node);
      objects.set(item.expressId, node);
      nodeByExpress.set(item.expressId, { node, key });
      if (key) {
        const list = vertexNodes.get(key) ?? [];
        list.push(node);
        vertexNodes.set(key, list);
      }
      const condition = from(item, "AppliedCondition");
      const frameId = stepId(item.attributes.ConditionCoordinateSystem);
      const frame = frameId === undefined ? undefined : geometry.conditionFrame(frameId, rep.frame);
      if (condition && named(condition, "IfcBoundaryNodeCondition") && (frameId === undefined || frame)) {
        retain(condition);
        const support = { ...base(modelScope, condition), id: node.id + "/support", target: { kind: "node" as const, id: node.id },
          conditions: readConditions(condition, units, legacy), frame };
        supports.push(support);
        if (Object.values(support.conditions).some(({ type }) => type === "unknown")) addDiagnostic("partial-conditions", support);
      } else if (stepId(item.attributes.AppliedCondition) !== undefined) addDiagnostic("partial-conditions", node);
    }

    for (const item of entities) {
      const entity = base(modelScope, item);
      const rep = isItem(item) ? geometry.reference(item, sharedPlacement) : undefined;
      if (/^IfcStructuralSurfaceMember/i.test(item.className)) {
        const contours = rep?.ids.length === 1 ? geometry.face(rep.ids[0], rep.frame) : undefined;
        const surface = { ...entity, type: "surface" as const, contoursM: contours,
          placement: rep && geometry.projectFrame(rep.frame), attributes: item.attributes };
        surfaces.push(surface);
        objects.set(item.expressId, surface);
        addDiagnostic(contours ? "unsupported-record" : "unsupported-representation", surface, [item.expressId]);
      }
      if (!named(item, "IfcStructuralCurveMember")) continue;
      const ends = rep?.ids.length === 1 ? geometry.member(rep.ids[0], rep.frame) : undefined;
      if (!ends || !rep || !memberGeometry(ends.start.position, ends.end.position).frame) {
        addDiagnostic("unsupported-representation", retained.get(item.expressId), [item.expressId]);
        continue;
      }
      const declared = (index.outgoing.get(item.expressId) ?? []).filter(({ className }) => isMemberRelation(className));
      const attached = declared.flatMap((edge) => {
        const node = nodeByExpress.get(edge.to);
        return edge.className.toUpperCase() === "IFCRELCONNECTSSTRUCTURALMEMBER" && node ? [node.node] : [];
      });
      function endpoint(point: { position: Vector; vertexId?: number }, side: "start" | "end") {
        const key = point.vertexId === undefined ? undefined : rep!.scope + "/" + point.vertexId;
        const explicit = [...new Set(attached.filter(({ position }) => distance(point.position, position) <= geometryToleranceM))];
        const shared = key ? vertexNodes.get(key) ?? [] : [];
        const candidates = explicit.length ? explicit : shared;
        if (candidates.length === 1) return candidates[0];
        if (candidates.length > 1) addDiagnostic("unresolved-connection", retained.get(item.expressId), candidates.map(({ id }) => id));
        const resource = key && candidates.length === 0 ? get(point.vertexId) : undefined;
        const nodeId = resource ? importedId(modelScope + "/" + key, resource.className, null, resource.expressId) : entity.id + "/" + side;
        const existing = nodes.get(nodeId);
        if (existing) return existing;
        const node = { id: nodeId, label: resource ? "#" + resource.expressId : entity.label + " · " + (side === "start" ? "A" : "B"),
          position: point.position, provenance: provenance(resource ?? item, "reference-topology-endpoint") };
        nodes.set(nodeId, node);
        return node;
      }
      const start = endpoint(ends.start, "start"), end = endpoint(ends.end, "end");
      if (start.id === end.id || !memberGeometry(start.position, end.position).frame) {
        addDiagnostic("unresolved-connection", retained.get(item.expressId), [start.id, end.id]);
        continue;
      }
      const axisId = stepId(item.attributes.Axis);
      const axis = geometry.direction(axisId);
      if (axisId !== undefined && !axis) addDiagnostic("unsupported-record", entity, [axisId]);
      const member = { ...entity, provenance: provenance(item, "ifc-reference-in-project-frame"),
        startNodeId: start.id, endNodeId: end.id, type: "generic" as const, declaredType: text(item.attributes.PredefinedType),
        referenceZ: axis && transformDirection(rep.frame, axis), ...propertyAssignments(item) };
      members.push(member);
      objects.set(item.expressId, member);
      for (const edge of declared) {
        const relation = get(edge.expressId);
        if (!relation) continue;
        const raw = retain(relation);
        const node = nodeByExpress.get(edge.to)?.node;
        const side: "start" | "end" | undefined = node === start ? "start" : node === end ? "end" : undefined;
        if (!node || !side || named(relation, "IfcRelConnectsWithEccentricity")) {
          addDiagnostic("unresolved-connection", raw, [edge.from, edge.to]);
          continue;
        }
        const condition = from(relation, "AppliedCondition");
        const conditionId = stepId(relation.attributes.ConditionCoordinateSystem);
        const frame = conditionId === undefined ? undefined : geometry.conditionFrame(conditionId, rep.frame);
        const conditions = condition && named(condition, "IfcBoundaryNodeCondition") && (conditionId === undefined || frame)
          ? readConditions(condition, units, legacy) : undefined;
        const link: StructuralModel["connections"][number] = { ...base(modelScope, relation), memberId: member.id, nodeId: node.id, end: side,
          status: "declared" as const, conditions, frame };
        connections.push(link);
        if ((stepId(relation.attributes.AppliedCondition) !== undefined && !conditions) ||
          Object.values(conditions ?? {}).some(({ type }) => type === "unknown")) addDiagnostic("partial-conditions", link);
      }
    }

    const membersWithoutMaterial = new Set(members.filter(({ materialId }) => !materialId).map(({ id }) => id));
    for (const [id, analyticalEntity] of objects) {
      for (const edge of index.incoming.get(id) ?? []) {
        if (!/^IfcRel(?:AssignsToProduct|ConnectsStructuralElement)$/i.test(edge.className)) continue;
        const physical = index.byId.get(edge.from), relation = get(edge.expressId);
        if (!physical || physical.kind !== "product" || isItem(physical) || !relation) continue;
        retain(relation);
        physicalAssociations.push({ analyticalId: analyticalEntity.id, physical: reference(physical), relation: reference(relation), method: "ifc-explicit" });
        if (membersWithoutMaterial.has(analyticalEntity.id)) {
          const assignment = index.materialAssignment(physical.expressId).effective;
          if (assignment.length) addDiagnostic("physical-material-without-analytical-assignment", analyticalEntity,
            [physical.expressId, ...assignment.map(({ expressId }) => expressId)]);
        }
      }
    }
    const loadedBy = stepIds(group?.item.attributes.LoadedBy).flatMap((id) => get(id) ?? []);
    const cases = new Map([...entities, ...loadedBy].filter((item) => named(item, "IfcStructuralLoadCase")).map((item) =>
      [item.expressId, { ...base(modelScope, item), category: text(item.attributes.ActionType) }]));
    const loads: StructuralLoad[] = [];
    for (const item of entities) {
      if (!named(item, "IfcStructuralPointAction")) continue;
      const targets = (index.incoming.get(item.expressId) ?? []).filter(({ className }) => className === "IfcRelConnectsStructuralActivity");
      const attachedCases = (index.incoming.get(item.expressId) ?? []).flatMap(({ from, kind }) => kind === "group" && cases.has(from) ? [cases.get(from)!] : []);
      const target = targets.length === 1 ? nodeByExpress.get(targets[0].from)?.node : undefined;
      const load = from(item, "AppliedLoad");
      if (!target || !load || !named(load, "IfcStructuralLoadSingleForce") || item.attributes.GlobalOrLocal !== "GLOBAL_COORDS" ||
        item.attributes.DestabilizingLoad === true || item.attributes.DestabilizingLoad === "T" || attachedCases.length > 1) continue;
      function vector(fields: string[], unit: IfcUnit | undefined): Vector | undefined {
        const values = fields.map((field) => number(load!.attributes[field])).map((value) => value === undefined ? undefined : convert(value, unit));
        if (values.every((value): value is number => value !== undefined)) return [values[0], values[1], values[2]];
      }
      const forceN = vector(["ForceX", "ForceY", "ForceZ"], units.FORCEUNIT);
      const momentNm = vector(["MomentX", "MomentY", "MomentZ"], units.TORQUEUNIT);
      if (!forceN && !momentNm) continue;
      const relation = get(targets[0].expressId);
      loads.push({ ...base(modelScope, item, "global-point-force", relation ? [load, relation] : [load]), caseId: attachedCases[0]?.id,
        target: { kind: "node", id: target.id }, frame: "global", action: { type: "point", forceN, momentNm } });
      objects.set(item.expressId, loads[loads.length - 1]);
    }
    for (const item of entities) {
      if (isItem(item) && !objects.has(item.expressId) && !["IFCSTRUCTURALCURVEMEMBER", "IFCSTRUCTURALPOINTCONNECTION"].includes(ifcClass(item) ?? "")) {
        addDiagnostic("unsupported-record", retained.get(item.expressId), [item.expressId]);
      }
      for (const { expressId, className } of index.incident.get(item.expressId) ?? []) {
        if (!isMemberRelation(className) && !/^IfcRelConnectsStructuralActivity$/i.test(className)) continue;
        const relation = get(expressId);
        if (relation) retain(relation);
      }
    }
    for (const issue of index.sourceTables.relationshipIssues ?? []) {
      const relation = get(issue.expressId);
      if (!relation || !relevant(relation)) continue;
      const ids = Object.values(relation.attributes).flatMap(stepIds);
      if (ids.some((id) => entityIds.has(id)) || !group && !ids.some((id) => assigned.has(id))) {
        addDiagnostic("unresolved-connection", retained.get(issue.expressId) ?? retain(relation),
          [issue.expressId, issue.field, ...(issue.target ? [issue.target] : [])]);
      }
    }
    if (group?.item === assignments[0]?.item || !group && !assignments.length) {
      const roots = new Set(index.sourceTables.edges.filter(({ kind }) => kind === "material").map(({ to }) => to));
      for (const entry of index.byId.values()) if (named(entry, "IfcMaterial") || roots.has(entry.expressId)) registerMaterial(entry);
    }
    return { ...model, nodes: [...nodes.values()], members, surfaces, sections: [...sections.values()], materials: [...materials.values()],
      supports, connections, physicalAssociations, loadCases: [...cases.values()], loads, retained: [...retained.values()], importDiagnostics: diagnostics };
  }

  const models = assignments.map((group) => convertModel(group, group.entities));
  const referenced = new Set(models.flatMap(({ retained }) => retained.flatMap((record) => record.provenance.references?.[0]?.expressId ?? [])));
  const unassignedRecords = analytical.filter((item) => !referenced.has(item.expressId) && !isItem(item) &&
    !unassignedGroups.includes(item) && !modelRecords.includes(item));
  if (unassigned.length || unassignedGroups.length || unassignedRecords.length || !models.length) {
    models.push(convertModel(undefined, [...unassigned, ...unassignedGroups, ...unassignedRecords]));
  }
  return { id: sourceId + "/project", revisionId: revision, schemaVersion: 1, name: options.name, units: "SI", displayLength: "m",
    coordinateSystem: "right-handed-z-up", toleranceM: geometryToleranceM, sources: [source], models };
}
