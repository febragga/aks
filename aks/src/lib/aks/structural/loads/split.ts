import { add, dot, scale, subtract } from "../geometry.ts";
import type { StructuralLoad, StructuralLoadAction, StructuralMember, StructuralModel, Vector } from "../model.ts";
import { createLoadQuery } from "./query.ts";
import { actionDistance, resolveActionSpan } from "./span.ts";
import { validConditions } from "../supports/conditions.ts";

export function splitMemberActions(
  model: StructuralModel,
  memberId: string,
  children: readonly StructuralMember[],
  cuts: readonly number[],
  length: number,
  positions: readonly Vector[],
  makeId: () => string,
  options?: {
    readonly convertCoincidentPointLoadsToNodal?: boolean;
    readonly interiorNodeIds?: readonly string[];
    readonly toleranceM?: number;
  },
): Pick<StructuralModel, "loads" | "releases"> | undefined {
  const query = createLoadQuery(model);
  const parentMember = model.members.find((m) => m.id === memberId);
  if (!parentMember) return;
  if (model.releases.some((release) => release.memberId === memberId && !validConditions(release.conditions))) return;
  const loads: StructuralLoad[] = [];
  const coincidenceTol = options?.toleranceM ?? 1e-6;
  const rootStart = positions[0];
  const rootEnd = positions[positions.length - 1];

  for (const load of model.loads) {
    const { action, target } = load;
    if (action.type === "self-weight" && action.scope?.mode === "members" && action.scope.memberIds.includes(memberId)) {
      loads.push({
        ...load,
        action: {
          ...action,
          scope: {
            mode: "members",
            memberIds: action.scope.memberIds.flatMap((id) => (id === memberId ? children.map((child) => child.id) : id)),
          },
        },
      });
      continue;
    }
    if (target.kind !== "member" || target.id !== memberId) { loads.push(load); continue; }
    if (!load.caseId || load.provenance.origin.startsWith("ifc") || load.declared) return;
    const evaluated = query.forLoad(load)[0];
    if (!evaluated?.graphic && action.type !== "temperature") return;
    let added = false;
    const append = (index: number, nextAction: StructuralLoadAction) => {
      loads.push({
        ...load,
        id: added ? makeId() : load.id,
        target: { kind: "member", id: children[index].id },
        sourceActionId: load.sourceActionId ?? load.id,
        action: nextAction,
      });
      added = true;
    };
    if (action.type === "point") {
      const spanBasis = action.spanBasis ?? "clear-span";
      const parentSpan = resolveActionSpan(parentMember, rootStart, rootEnd, spanBasis);
      if (!parentSpan) return;
      const basis = action.positionBasis ?? "absolute-m";
      const posOnParent = actionDistance(action.position ?? action.positionM ?? NaN, basis, parentSpan.lengthM);
      if (posOnParent === undefined) return;
      const sParent0 = dot(subtract(parentSpan.start, rootStart), parentSpan.axis);
      const xAbs = sParent0 + posOnParent;

      // Optional conversion to equivalent nodal load when concentrated load coincides with a split node
      if (
        options?.convertCoincidentPointLoadsToNodal &&
        options.interiorNodeIds?.length &&
        load.frame !== "local"
      ) {
        let matchedInterior = -1;
        for (let k = 1; k < cuts.length - 1; k++) {
          if (Math.abs(xAbs - cuts[k] * length) <= coincidenceTol) {
            matchedInterior = k - 1;
            break;
          }
        }
        if (matchedInterior >= 0 && options.interiorNodeIds[matchedInterior]) {
          loads.push({
            ...load,
            id: load.id,
            target: { kind: "node", id: options.interiorNodeIds[matchedInterior] },
            sourceActionId: load.sourceActionId ?? load.id,
            action: {
              type: "point",
              ...(action.forceN ? { forceN: action.forceN } : {}),
              ...(action.momentNm ? { momentNm: action.momentNm } : {}),
            },
          });
          continue;
        }
      }

      let targetIdx = children.length - 1;
      let childStartAbs = 0;
      let childSpanLen = 1;
      for (let i = 0; i < children.length; i++) {
        const cSpan = resolveActionSpan(children[i], positions[i], positions[i + 1], spanBasis);
        if (!cSpan) return;
        const c0 = dot(subtract(cSpan.start, rootStart), parentSpan.axis);
        const c1 = c0 + cSpan.lengthM;
        if (xAbs < c1 - coincidenceTol || i === children.length - 1) {
          targetIdx = i;
          childStartAbs = c0;
          childSpanLen = cSpan.lengthM;
          break;
        }
      }
      const localDist = Math.max(0, Math.min(childSpanLen, xAbs - childStartAbs));
      append(targetIdx, {
        ...action,
        positionM: undefined,
        positionBasis: basis,
        position: basis === "relative" ? localDist / childSpanLen : localDist,
      });
    } else if (action.type === "line") {
      const spanBasis = action.spanBasis ?? "clear-span";
      const parentSpan = resolveActionSpan(parentMember, rootStart, rootEnd, spanBasis);
      if (!parentSpan) return;
      const basis = action.positionBasis ?? "relative";
      const start = actionDistance(action.startPosition ?? 0, basis, parentSpan.lengthM);
      const end = actionDistance(action.endPosition ?? (basis === "relative" ? 1 : parentSpan.lengthM), basis, parentSpan.lengthM);
      if (start === undefined || end === undefined || start >= end) return;
      const sParent0 = dot(subtract(parentSpan.start, rootStart), parentSpan.axis);
      const xFrom = sParent0 + start;
      const xTo = sParent0 + end;
      const sample = (a: Vector | undefined, b: Vector | undefined, fraction: number) =>
        a && b ? add(scale(a, 1 - fraction), scale(b, fraction)) : a;

      for (let i = 0; i < children.length; i++) {
        const cSpan = resolveActionSpan(children[i], positions[i], positions[i + 1], spanBasis);
        if (!cSpan) return;
        const begin = dot(subtract(cSpan.start, rootStart), parentSpan.axis);
        const finish = begin + cSpan.lengthM;
        const from = Math.max(xFrom, begin);
        const to = Math.min(xTo, finish);
        if (to - from <= 1e-12) continue;
        const t0 = (from - xFrom) / (xTo - xFrom);
        const t1 = (to - xFrom) / (xTo - xFrom);
        const positionUnit = basis === "relative" ? 1 : cSpan.lengthM;
        append(i, {
          ...action,
          positionBasis: basis,
          startPosition: ((from - begin) / cSpan.lengthM) * positionUnit,
          endPosition: ((to - begin) / cSpan.lengthM) * positionUnit,
          forceNPerM: sample(action.forceNPerM, action.endForceNPerM, t0),
          endForceNPerM: sample(action.forceNPerM, action.endForceNPerM, t1),
          momentNmPerM: sample(action.momentNmPerM, action.endMomentNmPerM, t0),
          endMomentNmPerM: sample(action.momentNmPerM, action.endMomentNmPerM, t1),
        });
      }
    } else if (action.type === "temperature") {
      for (let i = 0; i < children.length; i++) append(i, action);
    } else return;
  }
  const releases = model.releases.map((release) =>
    release.memberId === memberId
      ? { ...release, memberId: (release.end === "start" ? children[0] : children.at(-1)!).id }
      : release,
  );
  return { loads, releases };
}
