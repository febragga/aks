import { add, dot, magnitude, memberGeometry, scale, subtract } from "../geometry.ts";
import { geometryToleranceM, type Frame, type MemberPositionBasis, type MemberSpanBasis,
  type StructuralMember, type Vector } from "../model.ts";
import { finiteVector, validLoadFrame, zeroVector } from "./coordinates.ts";

export interface ActionSpan {
  readonly start: Vector;
  readonly end: Vector;
  readonly axis: Vector;
  readonly lengthM: number;
  readonly centerlineLengthM: number;
  readonly clearSpanLengthM?: number;
  readonly basis: MemberSpanBasis;
  readonly frame?: Frame;
  readonly provenance: StructuralMember["provenance"];
  readonly offsets?: StructuralMember["endOffsetsM"];
}

export function resolveActionSpan(member: StructuralMember, start: Vector, end: Vector,
  basis: MemberSpanBasis, toleranceM = geometryToleranceM): ActionSpan | undefined {
  if (![start, end].every(finiteVector)) return;
  const g = memberGeometry(start, end, member.referenceZ, member.rollRad, toleranceM);
  if (!g.frame || !Number.isFinite(g.lengthM) || !validLoadFrame(g.frame)) return;
  const axis = g.frame.x;
  const offsets = member.endOffsetsM;
  const a = offsets?.start ?? zeroVector;
  const b = offsets?.end ?? zeroVector;
  const d0 = dot(a, axis);
  const d1 = dot(b, axis);
  const clear = g.lengthM + Math.min(0, d1) - Math.max(0, d0);
  const collinear = !member.unresolvedEndOffsets && finiteVector(a) && finiteVector(b) && Number.isFinite(clear)
    && d0 >= -toleranceM && d1 <= toleranceM && clear > toleranceM
    && magnitude(subtract(a, scale(axis, d0))) <= toleranceM
    && magnitude(subtract(b, scale(axis, d1))) <= toleranceM;
  if (basis === "clear-span" && !collinear) return;
  const spanStart = basis === "clear-span" ? add(start, scale(axis, Math.max(0, d0))) : start;
  const spanEnd = basis === "clear-span" ? add(end, scale(axis, Math.min(0, d1))) : end;
  const lengthM = magnitude(subtract(spanEnd, spanStart));
  if (!Number.isFinite(lengthM) || lengthM <= toleranceM) return;
  return { start: spanStart, end: spanEnd, axis, lengthM, centerlineLengthM: g.lengthM,
    clearSpanLengthM: collinear ? clear : undefined, basis, offsets,
    frame: g.rejectedReference ? undefined : g.frame, provenance: member.provenance };
}

export function actionDistance(value: number, basis: MemberPositionBasis, lengthM: number): number | undefined {
  const maximum = basis === "relative" ? 1 : lengthM;
  if (!Number.isFinite(value) || value < 0 || value > maximum) return;
  return basis === "relative" ? value * lengthM : value;
}
