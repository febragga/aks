import { cross, dot, magnitude, scale, subtract, transformDirection } from "../geometry.ts";
import type { Frame, Vector } from "../model.ts";

export const zeroVector: Vector = [0, 0, 0];
export const finiteVector = (vector: Vector): boolean => vector.length === 3 && vector.every(Number.isFinite);
const frameTolerance = 1e-8;

export function validLoadFrame(frame: Frame): boolean {
  const { origin, x, y, z } = frame;
  return [origin, x, y, z].every(finiteVector)
    && [x, y, z].every((axis) => Math.abs(magnitude(axis) - 1) <= frameTolerance)
    && Math.abs(dot(x, y)) <= frameTolerance && Math.abs(dot(y, z)) <= frameTolerance
    && Math.abs(dot(z, x)) <= frameTolerance && magnitude(subtract(cross(x, y), z)) <= frameTolerance;
}

export function toGlobal(frame: Frame, components: Vector): Vector {
  return transformDirection(frame, components);
}

export function fromGlobal(frame: Frame, vector: Vector): Vector {
  return [dot(frame.x, vector), dot(frame.y, vector), dot(frame.z, vector)];
}

export function reflectComponents(vector: Vector, unitNormal: Vector, kind: "polar" | "axial"): Vector {
  const reflected = subtract(vector, scale(unitNormal, 2 * dot(vector, unitNormal)));
  return kind === "polar" ? reflected : scale(reflected, -1);
}
