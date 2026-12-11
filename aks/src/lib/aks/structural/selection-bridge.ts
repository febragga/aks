import type { SourceReference, StructuralModel } from "./model.ts";

export function structuralSelectionBridge(model: StructuralModel, sourceId?: string, components?: ReadonlyMap<number, string>) {
  const physicalByEntity = new Map<string, Set<string>>();
  const analyticalByPhysical = new Map<string, Set<string>>();
  const incident = new Map<string, Set<string>>();
  const references = new Map<string, SourceReference[]>();
  const host = new Map<string, string>();
  const derivedIds = new Set([...model.members.map(({ id }) => id), ...model.surfaces.map(({ id }) => id)]);
  const append = (map: Map<string, Set<string>>, key: string, value: string) => {
    const entries = map.get(key);
    if (entries) entries.add(value);
    else map.set(key, new Set([value]));
  };
  for (const { id, startNodeId, endNodeId } of model.members) {
    append(incident, startNodeId, id);
    append(incident, endNodeId, id);
  }
  for (const release of model.releases) host.set(release.id, release.memberId);
  for (const item of [...model.loads, ...model.supports]) if (item.target.kind !== "model") host.set(item.id, item.target.id);
  for (const { analyticalId, physical } of model.physicalAssociations) {
    const list = references.get(analyticalId);
    if (list) list.push(physical);
    else references.set(analyticalId, [physical]);
    const component = physical.sourceId === sourceId ? components?.get(physical.expressId) : undefined;
    if (!component) continue;
    append(physicalByEntity, analyticalId, component);
    append(analyticalByPhysical, component, analyticalId);
  }
  return {
    physicalByEntity, analyticalByPhysical, incident, host, references,
    resolve(analyticalIds: readonly string[], physicalIds: readonly string[] = []) {
      const analytical = new Set(analyticalIds);
      const physical = new Set(physicalIds);
      const derived = new Set<string>();
      for (const id of physicalIds) for (const other of analyticalByPhysical.get(id) ?? []) analytical.add(other);
      for (const id of analytical) {
        const entity = host.get(id) ?? id;
        if (derivedIds.has(entity)) derived.add(entity);
        for (const other of incident.get(entity) ?? []) derived.add(other);
        for (const component of physicalByEntity.get(entity) ?? []) physical.add(component);
      }
      for (const id of derived) for (const component of physicalByEntity.get(id) ?? []) physical.add(component);
      return { analytical, physical, derived };
    },
  };
}
