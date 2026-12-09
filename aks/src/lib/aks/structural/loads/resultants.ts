import { add, cross, scale, subtract } from "../geometry.ts";
import type { Vector } from "../model.ts";
import { finiteVector, zeroVector } from "./coordinates.ts";

export interface Resultant {
  readonly forceN: Vector;
  readonly momentNm: Vector;
}

export function pointResultant(point: Vector, force: Vector, moment: Vector, origin = zeroVector): Resultant | undefined {
  const momentNm = add(cross(subtract(point, origin), force), moment);
  if (finiteVector(force) && finiteVector(momentNm)) return { forceN: force, momentNm };
}

export function lineResultant(start: Vector, axis: Vector, length: number, q0: Vector, q1: Vector,
  m0: Vector, m1: Vector, origin = zeroVector): Resultant | undefined {
  const forceN = scale(add(scale(q0, 0.5), scale(q1, 0.5)), length);
  const firstMoment = scale(scale(add(scale(q0, 1 / 6), scale(q1, 1 / 3)), length), length);
  const couple = scale(add(scale(m0, 0.5), scale(m1, 0.5)), length);
  const momentNm = add(add(cross(subtract(start, origin), forceN), cross(axis, firstMoment)), couple);
  if (finiteVector(forceN) && finiteVector(momentNm)) return { forceN, momentNm };
}

export function sumResultants(items: Iterable<readonly [Resultant, number]>): Resultant | undefined {
  const sums = [0, 0, 0, 0, 0, 0];
  const corrections = [0, 0, 0, 0, 0, 0];
  for (const [item, factor] of items) {
    const components = [...item.forceN, ...item.momentNm];
    for (let i = 0; i < sums.length; i++) {
      const value = components[i] * factor;
      const sum = sums[i] + value;
      corrections[i] += Math.abs(sums[i]) >= Math.abs(value) ? (sums[i] - sum) + value : (value - sum) + sums[i];
      sums[i] = sum;
    }
  }
  const [fx, fy, fz, mx, my, mz] = sums.map((sum, i) => sum + corrections[i]);
  const forceN: Vector = [fx, fy, fz];
  const momentNm: Vector = [mx, my, mz];
  if (finiteVector(forceN) && finiteVector(momentNm)) return { forceN, momentNm };
}
