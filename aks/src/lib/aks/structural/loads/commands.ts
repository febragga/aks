import type { CommandError } from "../commands.ts";
import { userProvenance, type Entity, type LoadCase, type LoadCombination, type MemberRelease,
  type StructuralLoad, type StructuralModel, type StructuralSupport } from "../model.ts";
import { validConditions, validSupport } from "../supports/conditions.ts";
import { finiteVector } from "./coordinates.ts";
import { actionMemberIds, createLoadQuery } from "./query.ts";

type Draft<T extends Entity> = Omit<T, "id" | "provenance">;
type Edit<T extends Entity> = { readonly id: string; readonly value: Draft<T> };
export type LoadsCommand =
  | { readonly type: "set-support"; readonly values: readonly Draft<StructuralSupport>[] }
  | { readonly type: "remove-support"; readonly ids: readonly string[] }
  | { readonly type: "set-member-release"; readonly values: readonly Draft<MemberRelease>[] }
  | { readonly type: "remove-member-release"; readonly ids: readonly string[] }
  | { readonly type: "create-load" | "create-self-weight"; readonly value: Draft<StructuralLoad> }
  | ({ readonly type: "edit-load" | "edit-self-weight" } & Edit<StructuralLoad>)
  | { readonly type: "delete-load" | "delete-self-weight"; readonly id: string }
  | { readonly type: "assign-load"; readonly values: readonly Draft<StructuralLoad>[] }
  | { readonly type: "reassign-load-case"; readonly ids: readonly string[]; readonly caseId: string }
  | { readonly type: "create-load-case"; readonly value: Draft<LoadCase> }
  | ({ readonly type: "edit-load-case" } & Edit<LoadCase>)
  | { readonly type: "delete-load-case"; readonly id: string }
  | { readonly type: "duplicate-load-case"; readonly id: string; readonly label: string }
  | { readonly type: "order-load-cases"; readonly ids: readonly string[] }
  | { readonly type: "create-load-combination"; readonly value: Draft<LoadCombination> }
  | ({ readonly type: "edit-load-combination" } & Edit<LoadCombination>)
  | { readonly type: "delete-load-combination"; readonly id: string }
  | { readonly type: "duplicate-load-combination"; readonly id: string; readonly label: string }
  | { readonly type: "order-load-combinations"; readonly ids: readonly string[] };

export function editLoadModel(model: StructuralModel, command: LoadsCommand, makeId: () => string, toleranceM: number):
  { readonly model: StructuralModel; readonly created: readonly string[]; readonly affected: readonly string[] } | CommandError {
  const created: string[] = [];
  const affected: string[] = [];
  const result = (patch: Partial<StructuralModel>) => ({ model: { ...model, ...patch }, created, affected });
  const entity = <T extends Entity>(value: Draft<T>, existing?: T): T => {
    const id = existing?.id ?? makeId();
    if (!existing) created.push(id);
    affected.push(id);
    return { ...value, id, label: value.label.trim(), provenance: existing?.provenance ?? userProvenance } as T;
  };
  const sourceRecord = (item: Entity) => item.provenance.origin === "ifc-declared" || item.provenance.origin === "ifc-derived";
  const removal = <T extends Entity>(items: readonly T[], ids: readonly string[]): readonly T[] | CommandError => {
    const lookup = new Set(ids);
    const selected = items.filter(({ id }) => lookup.has(id));
    if (!lookup.size || selected.length !== lookup.size) return "missing-entity";
    if (selected.some(sourceRecord)) return "read-only";
    if (model.groups?.some(({ entityIds }) => entityIds.some((id) => lookup.has(id)))
      || model.physicalAssociations.some(({ analyticalId }) => lookup.has(analyticalId))
      || model.importDiagnostics.some(({ entityId }) => entityId && lookup.has(entityId))) return "has-dependencies";
    affected.push(...lookup);
    return items.filter(({ id }) => !lookup.has(id));
  };
  const replace = <T extends Entity>(items: readonly T[], replacements: readonly T[]) => {
    const updates = new Map(replacements.map((item) => [item.id, item]));
    const next = items.map((item) => {
      const replacement = updates.get(item.id);
      updates.delete(item.id);
      return replacement ?? item;
    });
    return [...next, ...updates.values()];
  };
  const assign = <T extends Entity>(items: readonly T[], values: readonly Draft<T>[],
    key: (value: Draft<T>) => string, valid: (value: T) => boolean) => {
    const old = new Map(items.map((item) => [key(item), item]));
    const keys = new Set<string>();
    const next = [];
    for (const value of values) {
      const k = key(value);
      const existing = old.get(k);
      if (existing && sourceRecord(existing)) return "read-only";
      if (keys.has(k) || !value.label.trim()) return "invalid-parameters";
      keys.add(k);
      const item = entity(value, existing);
      if (!valid(item)) return "invalid-parameters";
      next.push(item);
    }
    return next.length ? replace(items, next) : "empty-selection";
  };
  const ordered = <T extends Entity>(items: readonly T[], ids: readonly string[]) => {
    const byId = new Map(items.map((item) => [item.id, item]));
    return ids.length === byId.size && new Set(ids).size === ids.length && ids.every((id) => byId.has(id))
      ? ids.map((id) => byId.get(id)!) : undefined;
  };
  switch (command.type) {
    case "set-support": {
      const nodeIds = new Set(model.nodes.map(({ id }) => id));
      const supports = assign(model.supports, command.values, (item) => item.target.kind + ":" + item.target.id,
        (item) => validSupport(item) && nodeIds.has(item.target.id));
      return typeof supports === "string" ? supports : result({ supports });
    }
    case "set-member-release": {
      const query = createLoadQuery(model, [], toleranceM);
      const members = new Map(model.members.map((member) => [member.id, member]));
      const releases = assign(model.releases, command.values, (item) => JSON.stringify([item.memberId, item.end]), (item) => {
        const member = members.get(item.memberId);
        return Boolean(member && query.spanFor(member, "centerline")?.frame && validConditions(item.conditions));
      });
      return typeof releases === "string" ? releases : result({ releases });
    }
    case "remove-support": {
      const supports = removal(model.supports, command.ids);
      return typeof supports === "string" ? supports : result({ supports });
    }
    case "remove-member-release": {
      const releases = removal(model.releases, command.ids);
      return typeof releases === "string" ? releases : result({ releases });
    }
    case "create-load":
    case "create-self-weight":
    case "edit-load":
    case "edit-self-weight":
    case "assign-load": {
      const existing = "id" in command ? model.loads.find(({ id }) => id === command.id) : undefined;
      if ("id" in command && !existing) return "missing-entity";
      if (existing && sourceRecord(existing)) return "read-only";
      const input = command.type === "assign-load" ? command.values : [command.value];
      if (!input.length) return "empty-selection";
      const caseIds = new Set(model.loadCases.map(({ id }) => id));
      const memberIds = new Set(model.members.map(({ id }) => id));
      const planarSurfaceIds = new Set(model.surfaces.filter((s) => s.type === "planar").map(({ id }) => id));
      const query = createLoadQuery(model, [], toleranceM);
      const weightsByCase = new Map<string, Set<string>>();
      const surfaceWeightsByCase = new Map<string, Set<string>>();
      const weightScope = (map: Map<string, Set<string>>, id: string) => {
        let set = map.get(id);
        if (!set) { set = new Set(); map.set(id, set); }
        return set;
      };
      const actionSurfaceIds = (load: StructuralLoad): readonly string[] => {
        if (load.action.type !== "self-weight") return [];
        if (load.target.kind === "surface") return planarSurfaceIds.has(load.target.id) ? [load.target.id] : [];
        if (load.target.kind === "model" && load.target.id === model.id) {
          const scope = load.action.scope;
          if (scope?.mode === "all-surfaces" || scope?.mode === "all-structural") return [...planarSurfaceIds];
          if (scope?.mode === "surfaces") return scope.surfaceIds;
        }
        return [];
      };
      for (const load of model.loads) if (load !== existing && load.caseId && load.action.type === "self-weight" && load.active !== false) {
        for (const id of actionMemberIds(model, load)) weightScope(weightsByCase, load.caseId).add(id);
        for (const id of actionSurfaceIds(load)) weightScope(surfaceWeightsByCase, load.caseId).add(id);
      }
      const next: StructuralLoad[] = [];
      for (const value of input) {
        const { action, target, frame, caseId } = value;
        if (!value.label.trim() || !caseId || !caseIds.has(caseId) || value.declared) return "invalid-parameters";
        if (value.transfer?.supportMemberIds?.some((id) => !memberIds.has(id))) return "invalid-parameters";
        const weightCommand = command.type === "create-self-weight" || command.type === "edit-self-weight";
        if (weightCommand && action.type !== "self-weight") return "invalid-parameters";
        if (action.type === "self-weight") {
          const isSingleSurface = target.kind === "surface" && planarSurfaceIds.has(target.id);
          const isModelScope = target.kind === "model" && target.id === model.id && Boolean(action.scope);
          if ((!isSingleSurface && !isModelScope) || frame !== "global"
            || !finiteVector(action.accelerationMS2) || !Number.isFinite(action.factor ?? 1)) return "invalid-parameters";
          if (isModelScope && action.scope?.mode === "members" && (!action.scope.memberIds.length
            || new Set(action.scope.memberIds).size !== action.scope.memberIds.length
            || action.scope.memberIds.some((id) => !memberIds.has(id)))) return "invalid-parameters";
          if (isModelScope && action.scope?.mode === "surfaces" && (!action.scope.surfaceIds.length
            || new Set(action.scope.surfaceIds).size !== action.scope.surfaceIds.length
            || action.scope.surfaceIds.some((id) => !planarSurfaceIds.has(id)))) return "invalid-parameters";
        } else if (action.type === "surface" || action.type === "surface-line" || action.type === "surface-point") {
          if (target.kind !== "surface" || !planarSurfaceIds.has(target.id)) return "invalid-parameters";
          if (action.type === "surface" && !finiteVector(action.pressurePa)) return "invalid-parameters";
          if (action.type === "surface-line" && (!finiteVector(action.forceNPerM)
            || !action.startLocal.every(Number.isFinite) || !action.endLocal.every(Number.isFinite))) return "invalid-parameters";
          if (action.type === "surface-point" && (!action.pointLocal.every(Number.isFinite)
            || (!action.forceN && !action.momentNm))) return "invalid-parameters";
        } else if (action.type === "temperature") {
          if (![action.changeK, action.deltaY ?? 0, action.deltaZ ?? 0].every(Number.isFinite)
            || ((action.deltaY || action.deltaZ) && (frame !== "local" || !action.gradientBasis))) return "invalid-parameters";
        }
        const load = entity<StructuralLoad>(value, existing);
        if (action.type === "self-weight") {
          if (load.active !== false) {
            const mScope = weightScope(weightsByCase, caseId);
            const mIds = actionMemberIds(model, load);
            if (mIds.some((id) => mScope.has(id))) return "conflicting-boundary-condition";
            for (const id of mIds) mScope.add(id);

            const sScope = weightScope(surfaceWeightsByCase, caseId);
            const sIds = actionSurfaceIds(load);
            if (sIds.some((id) => sScope.has(id))) return "conflicting-boundary-condition";
            for (const id of sIds) sScope.add(id);
          }
        } else if (action.type !== "surface" && action.type !== "surface-line" && action.type !== "surface-point") {
          const diagnostics = query.forLoad(load).flatMap((item) => item.diagnostics);
          if (diagnostics.some(({ code }) => !["load-zero-projection", "load-thermal-material", "load-thermal-section"].includes(code)))
            return "invalid-parameters";
        }
        next.push(load);
      }
      return result({ loads: replace(model.loads, next) });
    }
    case "delete-load":
    case "delete-self-weight": {
      if (command.type === "delete-self-weight" && !model.loads.some(({ id, action }) => id === command.id && action.type === "self-weight"))
        return "missing-entity";
      const loads = removal(model.loads, [command.id]);
      return typeof loads === "string" ? loads : result({ loads });
    }
    case "reassign-load-case": {
      const ids = new Set(command.ids);
      const loads = model.loads.filter(({ id }) => ids.has(id));
      if (!ids.size || loads.length !== ids.size || !model.loadCases.some(({ id }) => id === command.caseId)) return "missing-entity";
      if (loads.some(sourceRecord)) return "read-only";
      const scope = new Set<string>();
      for (const entry of model.loads) {
        if (entry.action.type !== "self-weight" || (!ids.has(entry.id) && entry.caseId !== command.caseId)) continue;
        for (const id of actionMemberIds(model, entry)) {
          if (scope.has(id)) return "conflicting-boundary-condition";
          scope.add(id);
        }
      }
      affected.push(...ids);
      return result({ loads: model.loads.map((load) => ids.has(load.id) && load.caseId !== command.caseId
        ? { ...load, caseId: command.caseId } : load) });
    }
    case "create-load-case":
    case "edit-load-case": {
      const existing = command.type === "edit-load-case" ? model.loadCases.find(({ id }) => id === command.id) : undefined;
      if (command.type === "edit-load-case" && !existing) return "missing-entity";
      if (existing && sourceRecord(existing)) return "read-only";
      if (!command.value.label.trim()) return "invalid-parameters";
      return result({ loadCases: replace(model.loadCases, [entity<LoadCase>(command.value, existing)]) });
    }
    case "delete-load-case": {
      if (model.loads.some(({ caseId }) => caseId === command.id)
        || model.combinations.some(({ factors }) => factors.some(({ caseId }) => caseId === command.id))) return "has-dependencies";
      const loadCases = removal(model.loadCases, [command.id]);
      return typeof loadCases === "string" ? loadCases : result({ loadCases });
    }
    case "duplicate-load-case": {
      const original = model.loadCases.find(({ id }) => id === command.id);
      if (!original) return "missing-entity";
      if (!command.label.trim()) return "invalid-parameters";
      const copy = entity<LoadCase>({ label: command.label, category: original.category, description: original.description,
        unavailableActions: original.unavailableActions });
      const loads = model.loads.filter(({ caseId }) => caseId === original.id)
        .map((load) => ({ ...entity<StructuralLoad>({ ...load, caseId: copy.id, sourceActionId: load.sourceActionId ?? load.id }),
          provenance: { ...userProvenance, method: "duplicate-load-case", references: load.provenance.references } }));
      return result({ loadCases: [...model.loadCases, copy], loads: [...model.loads, ...loads] });
    }
    case "order-load-cases": {
      const loadCases = ordered(model.loadCases, command.ids);
      return loadCases ? result({ loadCases }) : "invalid-parameters";
    }
    case "create-load-combination":
    case "edit-load-combination":
    case "duplicate-load-combination": {
      const existing = "id" in command ? model.combinations.find(({ id }) => id === command.id) : undefined;
      if ("id" in command && !existing) return "missing-entity";
      if (command.type === "edit-load-combination" && existing && sourceRecord(existing)) return "read-only";
      const value = command.type === "duplicate-load-combination" ? { ...existing!, label: command.label } : command.value;
      const allowed = new Set(model.loadCases.map(({ id }) => id));
      const { factors } = value;
      if (!value.label.trim() || !factors.length || new Set(factors.map(({ caseId }) => caseId)).size !== factors.length
        || factors.some(({ caseId, factor }) => !allowed.has(caseId) || !Number.isFinite(factor))) return "invalid-parameters";
      const item = entity<LoadCombination>({ ...value, method: "linear-superposition" },
        command.type === "edit-load-combination" ? existing : undefined);
      return result({ combinations: replace(model.combinations, [item]) });
    }
    case "delete-load-combination": {
      const combinations = removal(model.combinations, [command.id]);
      return typeof combinations === "string" ? combinations : result({ combinations });
    }
    case "order-load-combinations": {
      const combinations = ordered(model.combinations, command.ids);
      return combinations ? result({ combinations }) : "invalid-parameters";
    }
  }
}
