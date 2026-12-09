import { add, distance, scale } from "../geometry.ts";
import type { StructuralLoad, StructuralLoadAction, StructuralMember, StructuralModel, Vector } from "../model.ts";
import { createLoadQuery } from "./query.ts";
import { actionDistance } from "./span.ts";
import { validConditions } from "../supports/conditions.ts";

export function splitMemberActions(model: StructuralModel, memberId: string, children: readonly StructuralMember[],
  cuts: readonly number[], length: number, positions: readonly Vector[], makeId: () => string): Pick<StructuralModel, "loads" | "releases"> | undefined {
  const query = createLoadQuery(model);
  if (model.releases.some((release) => release.memberId === memberId && !validConditions(release.conditions))) return;
  const loads: StructuralLoad[] = [];
  for (const load of model.loads) {
    const { action, target } = load;
    if (action.type === "self-weight" && action.scope?.mode === "members" && action.scope.memberIds.includes(memberId)) {
      loads.push({ ...load, action: { ...action, scope: { mode: "members",
        memberIds: action.scope.memberIds.flatMap((id) => id === memberId ? children.map((child) => child.id) : id) } } });
      continue;
    }
    if (target.kind !== "member" || target.id !== memberId) { loads.push(load); continue; }
    if (!load.caseId || load.provenance.origin.startsWith("ifc") || load.declared) return;
    const evaluated = query.forLoad(load)[0];
    if (!evaluated?.graphic && action.type !== "temperature") return;
    let added = false;
    const append = (index: number, action: StructuralLoadAction) => {
      loads.push({ ...load, id: added ? makeId() : load.id, target: { kind: "member", id: children[index].id },
        sourceActionId: load.sourceActionId ?? load.id, action });
      added = true;
    };
    if (action.type === "point") {
      const basis = action.positionBasis ?? "absolute-m";
      const position = actionDistance(action.position ?? action.positionM ?? NaN, basis, length);
      if (position === undefined) return;
      const fraction = basis === "relative" ? action.position ?? action.positionM ?? 0 : position / length;
      const index = Math.max(0, cuts.findIndex((cut, i) => i > 0 && (fraction < cut || i === cuts.length - 1)) - 1);
      const relative = (fraction - cuts[index]) / (cuts[index + 1] - cuts[index]);
      append(index, { ...action, positionM: undefined, positionBasis: basis,
        position: basis === "relative" ? relative : relative * distance(positions[index], positions[index + 1]) });
    } else if (action.type === "line") {
      const basis = action.positionBasis ?? "relative";
      const start = actionDistance(action.startPosition ?? 0, basis, length);
      const end = actionDistance(action.endPosition ?? (basis === "relative" ? 1 : length), basis, length);
      if (start === undefined || end === undefined || start >= end) return;
      const sample = (a: Vector | undefined, b: Vector | undefined, fraction: number) =>
        a && b ? add(scale(a, 1 - fraction), scale(b, fraction)) : a;
      for (let i = 0; i < children.length; i++) {
        const begin = cuts[i] * length, finish = cuts[i + 1] * length;
        const from = Math.max(start, begin), to = Math.min(end, finish);
        if (from >= to) continue;
        const t0 = (from - start) / (end - start), t1 = (to - start) / (end - start);
        const positionUnit = basis === "relative" ? 1 : distance(positions[i], positions[i + 1]);
        append(i, { ...action, positionBasis: basis, startPosition: (from - begin) / (finish - begin) * positionUnit,
          endPosition: (to - begin) / (finish - begin) * positionUnit,
          forceNPerM: sample(action.forceNPerM, action.endForceNPerM, t0),
          endForceNPerM: sample(action.forceNPerM, action.endForceNPerM, t1),
          momentNmPerM: sample(action.momentNmPerM, action.endMomentNmPerM, t0),
          endMomentNmPerM: sample(action.momentNmPerM, action.endMomentNmPerM, t1) });
      }
    } else if (action.type === "temperature") {
      for (let i = 0; i < children.length; i++) append(i, action);
    } else return;
  }
  const releases = model.releases.map((release) => release.memberId === memberId
    ? { ...release, memberId: (release.end === "start" ? children[0] : children.at(-1)!).id } : release);
  return { loads, releases };
}
