import type {
  LoadCase,
  LoadCombination,
  EntityModification,
  MemberRelease,
  PhysicalAssociation,
  StructuralConnection,
  StructuralGroup,
  StructuralLoad,
  StructuralMember,
  StructuralMaterial,
  StructuralModel,
  StructuralNode,
  StructuralProject,
  StructuralRigidLink,
  StructuralSection,
  StructuralSurface,
  StructuralSupport,
  SurfaceSection,
} from "./model.ts";

export interface EntityUpdate<T> {
  readonly before: T;
  readonly after: T;
}

export interface StructuralChangeSet {
  readonly modelId: string;
  readonly surfaces?: EntityUpdate<readonly StructuralSurface[]>;
  readonly surfaceSections?: EntityUpdate<StructuralModel["surfaceSections"]>;
  readonly nodesAdded?: readonly StructuralNode[];
  readonly nodesRemoved?: readonly StructuralNode[];
  readonly nodesUpdated?: readonly EntityUpdate<StructuralNode>[];
  readonly membersAdded?: readonly StructuralMember[];
  readonly membersRemoved?: readonly StructuralMember[];
  readonly membersUpdated?: readonly EntityUpdate<StructuralMember>[];
  readonly sectionsAdded?: readonly StructuralSection[];
  readonly sectionsRemoved?: readonly StructuralSection[];
  readonly sectionsUpdated?: readonly EntityUpdate<StructuralSection>[];
  readonly materialsAdded?: readonly StructuralMaterial[];
  readonly materialsRemoved?: readonly StructuralMaterial[];
  readonly materialsUpdated?: readonly EntityUpdate<StructuralMaterial>[];
  readonly materialOrder?: Readonly<{ before: readonly string[]; after: readonly string[] }>;
  readonly groupsAdded?: readonly StructuralGroup[];
  readonly groupsRemoved?: readonly StructuralGroup[];
  readonly groupsUpdated?: readonly EntityUpdate<StructuralGroup>[];
  readonly modificationsAdded?: readonly EntityModification[];
  readonly modificationsRemoved?: readonly EntityModification[];
  readonly modificationsUpdated?: readonly EntityUpdate<EntityModification>[];
  readonly supportsAdded?: readonly StructuralSupport[];
  readonly supportsRemoved?: readonly StructuralSupport[];
  readonly supportsUpdated?: readonly EntityUpdate<StructuralSupport>[];
  readonly supportsOrder?: CollectionOrder;
  readonly loadsAdded?: readonly StructuralLoad[];
  readonly loadsRemoved?: readonly StructuralLoad[];
  readonly loadsUpdated?: readonly EntityUpdate<StructuralLoad>[];
  readonly loadsOrder?: CollectionOrder;
  readonly releasesAdded?: readonly MemberRelease[];
  readonly releasesRemoved?: readonly MemberRelease[];
  readonly releasesUpdated?: readonly EntityUpdate<MemberRelease>[];
  readonly releasesOrder?: CollectionOrder;
  readonly loadCasesAdded?: readonly LoadCase[];
  readonly loadCasesRemoved?: readonly LoadCase[];
  readonly loadCasesUpdated?: readonly EntityUpdate<LoadCase>[];
  readonly loadCasesOrder?: CollectionOrder;
  readonly combinationsAdded?: readonly LoadCombination[];
  readonly combinationsRemoved?: readonly LoadCombination[];
  readonly combinationsUpdated?: readonly EntityUpdate<LoadCombination>[];
  readonly combinationsOrder?: CollectionOrder;
  readonly connectionsAdded?: readonly StructuralConnection[];
  readonly connectionsRemoved?: readonly StructuralConnection[];
  readonly connectionsUpdated?: readonly EntityUpdate<StructuralConnection>[];
  readonly rigidLinksAdded?: readonly StructuralRigidLink[];
  readonly rigidLinksRemoved?: readonly StructuralRigidLink[];
  readonly rigidLinksUpdated?: readonly EntityUpdate<StructuralRigidLink>[];
  readonly physicalAssociationsAdded?: readonly PhysicalAssociation[];
  readonly physicalAssociationsRemoved?: readonly PhysicalAssociation[];
  readonly physicalAssociationsUpdated?: readonly EntityUpdate<PhysicalAssociation>[];
}

type CollectionOrder = Readonly<{ before: readonly string[]; after: readonly string[] }>;

export function isEmptyChangeSet(change: StructuralChangeSet): boolean {
  return !(
    change.surfaces || change.surfaceSections || change.nodesAdded?.length ||
    change.nodesRemoved?.length ||
    change.nodesUpdated?.length ||
    change.membersAdded?.length ||
    change.membersRemoved?.length ||
    change.membersUpdated?.length ||
    change.sectionsAdded?.length ||
    change.sectionsRemoved?.length ||
    change.sectionsUpdated?.length ||
    change.materialsAdded?.length || change.materialsRemoved?.length || change.materialsUpdated?.length ||
    change.groupsAdded?.length ||
    change.groupsRemoved?.length ||
    change.groupsUpdated?.length ||
    change.modificationsAdded?.length ||
    change.modificationsRemoved?.length ||
    change.modificationsUpdated?.length ||
    change.supportsAdded?.length || change.supportsRemoved?.length || change.supportsUpdated?.length || change.supportsOrder ||
    change.loadsAdded?.length || change.loadsRemoved?.length || change.loadsUpdated?.length || change.loadsOrder ||
    change.releasesAdded?.length || change.releasesRemoved?.length || change.releasesUpdated?.length || change.releasesOrder ||
    change.loadCasesAdded?.length || change.loadCasesRemoved?.length || change.loadCasesUpdated?.length || change.loadCasesOrder ||
    change.combinationsAdded?.length || change.combinationsRemoved?.length || change.combinationsUpdated?.length || change.combinationsOrder ||
    change.connectionsAdded?.length || change.connectionsRemoved?.length || change.connectionsUpdated?.length ||
    change.rigidLinksAdded?.length || change.rigidLinksRemoved?.length || change.rigidLinksUpdated?.length ||
    change.physicalAssociationsAdded?.length || change.physicalAssociationsRemoved?.length || change.physicalAssociationsUpdated?.length
  );
}

export function invertChangeSet(change: StructuralChangeSet): StructuralChangeSet {
  const invertUpdates = <T,>(items?: readonly EntityUpdate<T>[]) =>
    items?.length ? items.map(({ before, after }) => ({ before: after, after: before })).reverse() : undefined;

  return {
    modelId: change.modelId,
    surfaces: change.surfaces && { before: change.surfaces.after, after: change.surfaces.before },
    surfaceSections: change.surfaceSections && { before: change.surfaceSections.after, after: change.surfaceSections.before },
    nodesAdded: change.nodesRemoved?.length ? [...change.nodesRemoved] : undefined,
    nodesRemoved: change.nodesAdded?.length ? [...change.nodesAdded] : undefined,
    nodesUpdated: invertUpdates(change.nodesUpdated),
    membersAdded: change.membersRemoved?.length ? [...change.membersRemoved] : undefined,
    membersRemoved: change.membersAdded?.length ? [...change.membersAdded] : undefined,
    membersUpdated: invertUpdates(change.membersUpdated),
    sectionsAdded: change.sectionsRemoved,
    sectionsRemoved: change.sectionsAdded,
    sectionsUpdated: invertUpdates(change.sectionsUpdated),
    materialsAdded: change.materialsRemoved,
    materialsRemoved: change.materialsAdded,
    materialsUpdated: invertUpdates(change.materialsUpdated),
    materialOrder: change.materialOrder && { before: change.materialOrder.after, after: change.materialOrder.before },
    groupsAdded: change.groupsRemoved?.length ? [...change.groupsRemoved] : undefined,
    groupsRemoved: change.groupsAdded?.length ? [...change.groupsAdded] : undefined,
    groupsUpdated: invertUpdates(change.groupsUpdated),
    modificationsAdded: change.modificationsRemoved?.length ? [...change.modificationsRemoved] : undefined,
    modificationsRemoved: change.modificationsAdded?.length ? [...change.modificationsAdded] : undefined,
    modificationsUpdated: invertUpdates(change.modificationsUpdated),
    supportsAdded: change.supportsRemoved,
    supportsRemoved: change.supportsAdded,
    supportsUpdated: invertUpdates(change.supportsUpdated),
    supportsOrder: change.supportsOrder && { before: change.supportsOrder.after, after: change.supportsOrder.before },
    loadsAdded: change.loadsRemoved,
    loadsRemoved: change.loadsAdded,
    loadsUpdated: invertUpdates(change.loadsUpdated),
    loadsOrder: change.loadsOrder && { before: change.loadsOrder.after, after: change.loadsOrder.before },
    releasesAdded: change.releasesRemoved,
    releasesRemoved: change.releasesAdded,
    releasesUpdated: invertUpdates(change.releasesUpdated),
    releasesOrder: change.releasesOrder && { before: change.releasesOrder.after, after: change.releasesOrder.before },
    loadCasesAdded: change.loadCasesRemoved,
    loadCasesRemoved: change.loadCasesAdded,
    loadCasesUpdated: invertUpdates(change.loadCasesUpdated),
    loadCasesOrder: change.loadCasesOrder && { before: change.loadCasesOrder.after, after: change.loadCasesOrder.before },
    combinationsAdded: change.combinationsRemoved,
    combinationsRemoved: change.combinationsAdded,
    combinationsUpdated: invertUpdates(change.combinationsUpdated),
    combinationsOrder: change.combinationsOrder && { before: change.combinationsOrder.after, after: change.combinationsOrder.before },
    connectionsAdded: change.connectionsRemoved,
    connectionsRemoved: change.connectionsAdded,
    connectionsUpdated: invertUpdates(change.connectionsUpdated),
    rigidLinksAdded: change.rigidLinksRemoved,
    rigidLinksRemoved: change.rigidLinksAdded,
    rigidLinksUpdated: invertUpdates(change.rigidLinksUpdated),
    physicalAssociationsAdded: change.physicalAssociationsRemoved,
    physicalAssociationsRemoved: change.physicalAssociationsAdded,
    physicalAssociationsUpdated: invertUpdates(change.physicalAssociationsUpdated),
  };
}

function patchCollection<T extends { id: string }>(
  current: readonly T[],
  added?: readonly T[],
  removed?: readonly T[],
  updated?: readonly EntityUpdate<T>[],
  order?: CollectionOrder,
): readonly T[] {
  if (!added?.length && !removed?.length && !updated?.length && !order) return current;
  const removedIds = removed?.length ? new Set(removed.map((item) => item.id)) : null;
  const updatedById = updated?.length ? new Map(updated.map((item) => [item.before.id, item.after])) : null;
  const next: T[] = [];
  for (const item of current) {
    if (removedIds?.has(item.id)) continue;
    const replacement = updatedById?.get(item.id);
    next.push(replacement ?? item);
  }
  if (added?.length) {
    const existing = new Set(next.map((item) => item.id));
    for (const item of added) {
      if (!existing.has(item.id)) {
        next.push(item);
        existing.add(item.id);
      }
    }
  }
  if (!order) return next;
  const byId = new Map(next.map((item) => [item.id, item]));
  return order.after.map((id) => byId.get(id)!);
}

function patchModifications(
  current: readonly EntityModification[] | undefined,
  added?: readonly EntityModification[],
  removed?: readonly EntityModification[],
  updated?: readonly EntityUpdate<EntityModification>[]
): readonly EntityModification[] | undefined {
  if (!added?.length && !removed?.length && !updated?.length) return current;
  const base = current ?? [];
  const removedIds = removed?.length ? new Set(removed.map((item) => item.entityId)) : null;
  const updatedById = updated?.length ? new Map(updated.map((item) => [item.before.entityId, item.after])) : null;
  const next: EntityModification[] = [];
  for (const item of base) {
    if (removedIds?.has(item.entityId)) continue;
    const replacement = updatedById?.get(item.entityId);
    next.push(replacement ?? item);
  }
  if (added?.length) {
    const existing = new Set(next.map((item) => item.entityId));
    for (const item of added) {
      if (!existing.has(item.entityId)) {
        next.push(item);
        existing.add(item.entityId);
      }
    }
  }
  return next.length > 0 ? next : undefined;
}

function associationKey(a: PhysicalAssociation): string {
  return `${a.analyticalId}|${a.physical.sourceId}|${a.physical.expressId}|${a.relation.expressId}`;
}

function patchAssociations(
  current: readonly PhysicalAssociation[],
  added?: readonly PhysicalAssociation[],
  removed?: readonly PhysicalAssociation[],
  updated?: readonly EntityUpdate<PhysicalAssociation>[]
): readonly PhysicalAssociation[] {
  if (!added?.length && !removed?.length && !updated?.length) return current;
  const removedKeys = removed?.length ? new Set(removed.map(associationKey)) : null;
  const updatedMap = updated?.length ? new Map(updated.map((u) => [associationKey(u.before), u.after])) : null;
  const next: PhysicalAssociation[] = [];
  for (const item of current) {
    const k = associationKey(item);
    if (removedKeys?.has(k)) continue;
    next.push(updatedMap?.get(k) ?? item);
  }
  if (added?.length) {
    const existing = new Set(next.map(associationKey));
    for (const item of added) {
      const k = associationKey(item);
      if (!existing.has(k)) {
        next.push(item);
        existing.add(k);
      }
    }
  }
  return next;
}

export function applyModelChangeSet(model: StructuralModel, change: StructuralChangeSet): StructuralModel {
  const nextNodes = patchCollection(model.nodes, change.nodesAdded, change.nodesRemoved, change.nodesUpdated);
  const nextMembers = patchCollection(model.members, change.membersAdded, change.membersRemoved, change.membersUpdated);
  const nextGroups =
    change.groupsAdded?.length || change.groupsRemoved?.length || change.groupsUpdated?.length
      ? patchCollection(model.groups ?? [], change.groupsAdded, change.groupsRemoved, change.groupsUpdated)
      : model.groups;
  const nextMods = patchModifications(
    model.modifications,
    change.modificationsAdded,
    change.modificationsRemoved,
    change.modificationsUpdated
  );
  const nextConnections = patchCollection(model.connections, change.connectionsAdded, change.connectionsRemoved, change.connectionsUpdated);
  const nextRigidLinks =
    change.rigidLinksAdded?.length || change.rigidLinksRemoved?.length || change.rigidLinksUpdated?.length
      ? patchCollection(model.rigidLinks ?? [], change.rigidLinksAdded, change.rigidLinksRemoved, change.rigidLinksUpdated)
      : model.rigidLinks;
  const nextPhysical = patchAssociations(
    model.physicalAssociations,
    change.physicalAssociationsAdded,
    change.physicalAssociationsRemoved,
    change.physicalAssociationsUpdated,
  );
  const materials = patchCollection(model.materials, change.materialsAdded, change.materialsRemoved, change.materialsUpdated);
  const materialsById = change.materialOrder && new Map(materials.map((material) => [material.id, material]));

  const result: StructuralModel = {
    ...model,
    nodes: nextNodes,
    surfaces: change.surfaces?.after ?? model.surfaces,
    members: nextMembers,
    sections: patchCollection(model.sections, change.sectionsAdded, change.sectionsRemoved, change.sectionsUpdated),
    materials: materialsById && change.materialOrder ? change.materialOrder.after.map((id) => materialsById.get(id)!) : materials,
    supports: patchCollection(model.supports, change.supportsAdded, change.supportsRemoved, change.supportsUpdated, change.supportsOrder),
    loads: patchCollection(model.loads, change.loadsAdded, change.loadsRemoved, change.loadsUpdated, change.loadsOrder),
    releases: patchCollection(model.releases, change.releasesAdded, change.releasesRemoved, change.releasesUpdated, change.releasesOrder),
    loadCases: patchCollection(model.loadCases, change.loadCasesAdded, change.loadCasesRemoved, change.loadCasesUpdated, change.loadCasesOrder),
    combinations: patchCollection(model.combinations, change.combinationsAdded, change.combinationsRemoved, change.combinationsUpdated, change.combinationsOrder),
    connections: nextConnections,
    physicalAssociations: nextPhysical,
  };
  if (change.surfaceSections) {
    const mutable = result as { surfaceSections?: readonly SurfaceSection[] };
    if (change.surfaceSections.after) mutable.surfaceSections = change.surfaceSections.after;
    else delete mutable.surfaceSections;
  }
  if (nextRigidLinks && nextRigidLinks.length > 0) {
    (result as { rigidLinks?: readonly StructuralRigidLink[] }).rigidLinks = nextRigidLinks;
  } else {
    delete (result as { rigidLinks?: readonly StructuralRigidLink[] }).rigidLinks;
  }
  if (nextGroups && nextGroups.length > 0) {
    (result as { groups?: readonly StructuralGroup[] }).groups = nextGroups;
  } else {
    delete (result as { groups?: readonly StructuralGroup[] }).groups;
  }
  if (nextMods && nextMods.length > 0) {
    (result as { modifications?: readonly EntityModification[] }).modifications = nextMods;
  } else {
    delete (result as { modifications?: readonly EntityModification[] }).modifications;
  }
  return result;
}

export function applyProjectChangeSet(
  project: StructuralProject,
  change: StructuralChangeSet,
  direction: "forward" | "inverse" = "forward"
): StructuralProject {
  const effective = direction === "forward" ? change : invertChangeSet(change);
  return {
    ...project,
    models: project.models.map((model) =>
      model.id === effective.modelId ? applyModelChangeSet(model, effective) : model
    ),
  };
}

export function computeModelChangeSet(before: StructuralModel, after: StructuralModel): StructuralChangeSet {
  const diffById = <T extends { id: string }>(prev: readonly T[], next: readonly T[]) => {
    if (prev === next) return {};
    const prevMap = new Map(prev.map((item) => [item.id, item]));
    const nextMap = new Map(next.map((item) => [item.id, item]));
    const added: T[] = [];
    const removed: T[] = [];
    const updated: EntityUpdate<T>[] = [];
    for (const item of prev) {
      const nextItem = nextMap.get(item.id);
      if (!nextItem) removed.push(item);
      else if (nextItem !== item) updated.push({ before: item, after: nextItem });
    }
    for (const item of next) {
      if (!prevMap.has(item.id)) added.push(item);
    }
    const expectedOrder = [...prev.filter(({ id }) => nextMap.has(id)), ...added];
    const order = removed.length || next.some(({ id }, i) => expectedOrder[i]?.id !== id)
      ? { before: prev.map(({ id }) => id), after: next.map(({ id }) => id) } : undefined;
    return {
      order,
      added: added.length ? added : undefined,
      removed: removed.length ? removed : undefined,
      updated: updated.length ? updated : undefined,
    };
  };

  const nodes = diffById(before.nodes, after.nodes);
  const members = diffById(before.members, after.members);
  const sections = diffById(before.sections, after.sections);
  const materials = before.materials === after.materials ? undefined : diffById(before.materials, after.materials);
  const groups = diffById(before.groups ?? [], after.groups ?? []);
  const supports = diffById(before.supports, after.supports);
  const loads = diffById(before.loads, after.loads);
  const releases = diffById(before.releases, after.releases);
  const loadCases = diffById(before.loadCases, after.loadCases);
  const combinations = diffById(before.combinations, after.combinations);
  const connections = diffById(before.connections, after.connections);
  const rigidLinks = diffById(before.rigidLinks ?? [], after.rigidLinks ?? []);

  const prevMods = new Map((before.modifications ?? []).map((m) => [m.entityId, m]));
  const nextMods = new Map((after.modifications ?? []).map((m) => [m.entityId, m]));
  const modsAdded: EntityModification[] = [];
  const modsRemoved: EntityModification[] = [];
  const modsUpdated: EntityUpdate<EntityModification>[] = [];
  for (const [id, m] of prevMods) {
    const nm = nextMods.get(id);
    if (!nm) modsRemoved.push(m);
    else if (nm !== m) modsUpdated.push({ before: m, after: nm });
  }
  for (const [id, m] of nextMods) {
    if (!prevMods.has(id)) modsAdded.push(m);
  }

  const physAdded: PhysicalAssociation[] = [];
  const physRemoved: PhysicalAssociation[] = [];
  const physUpdated: EntityUpdate<PhysicalAssociation>[] = [];
  if (before.physicalAssociations !== after.physicalAssociations) {
    if (before.physicalAssociations.length === after.physicalAssociations.length) {
      for (let i = 0; i < before.physicalAssociations.length; i++) {
        if (before.physicalAssociations[i] !== after.physicalAssociations[i]) {
          physUpdated.push({ before: before.physicalAssociations[i], after: after.physicalAssociations[i] });
        }
      }
    } else {
      const prevMap = new Map(before.physicalAssociations.map((a) => [associationKey(a), a]));
      const nextMap = new Map(after.physicalAssociations.map((a) => [associationKey(a), a]));
      for (const [k, a] of prevMap) if (!nextMap.has(k)) physRemoved.push(a);
      for (const [k, a] of nextMap) if (!prevMap.has(k)) physAdded.push(a);
    }
  }

  return {
    modelId: after.id,
    surfaces: before.surfaces !== after.surfaces ? { before: before.surfaces, after: after.surfaces } : undefined,
    surfaceSections: before.surfaceSections !== after.surfaceSections ? { before: before.surfaceSections, after: after.surfaceSections } : undefined,
    nodesAdded: nodes.added,
    nodesRemoved: nodes.removed,
    nodesUpdated: nodes.updated,
    membersAdded: members.added,
    membersRemoved: members.removed,
    membersUpdated: members.updated,
    sectionsAdded: sections.added,
    sectionsRemoved: sections.removed,
    sectionsUpdated: sections.updated,
    materialsAdded: materials?.added,
    materialsRemoved: materials?.removed,
    materialsUpdated: materials?.updated,
    materialOrder: materials?.removed?.length ? { before: before.materials.map(({ id }) => id), after: after.materials.map(({ id }) => id) } : undefined,
    groupsAdded: groups.added,
    groupsRemoved: groups.removed,
    groupsUpdated: groups.updated,
    modificationsAdded: modsAdded.length ? modsAdded : undefined,
    modificationsRemoved: modsRemoved.length ? modsRemoved : undefined,
    modificationsUpdated: modsUpdated.length ? modsUpdated : undefined,
    supportsAdded: supports.added,
    supportsRemoved: supports.removed,
    supportsUpdated: supports.updated,
    supportsOrder: supports.order,
    loadsAdded: loads.added,
    loadsRemoved: loads.removed,
    loadsUpdated: loads.updated,
    loadsOrder: loads.order,
    releasesAdded: releases.added,
    releasesRemoved: releases.removed,
    releasesUpdated: releases.updated,
    releasesOrder: releases.order,
    loadCasesAdded: loadCases.added,
    loadCasesRemoved: loadCases.removed,
    loadCasesUpdated: loadCases.updated,
    loadCasesOrder: loadCases.order,
    combinationsAdded: combinations.added,
    combinationsRemoved: combinations.removed,
    combinationsUpdated: combinations.updated,
    combinationsOrder: combinations.order,
    connectionsAdded: connections.added,
    connectionsRemoved: connections.removed,
    connectionsUpdated: connections.updated,
    rigidLinksAdded: rigidLinks.added,
    rigidLinksRemoved: rigidLinks.removed,
    rigidLinksUpdated: rigidLinks.updated,
    physicalAssociationsAdded: physAdded.length ? physAdded : undefined,
    physicalAssociationsRemoved: physRemoved.length ? physRemoved : undefined,
    physicalAssociationsUpdated: physUpdated.length ? physUpdated : undefined,
  };
}

export interface TransactionRecord {
  readonly id: string;
  readonly commandType: string;
  readonly summaryKey: string;
  readonly summaryParams?: Readonly<Record<string, string | number>>;
  readonly changeSet: StructuralChangeSet;
  readonly timestamp: number;
}
