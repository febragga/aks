import type { DegreeOfFreedom, DofConditions, MemberRelease, ReleasePreset, StructuralSupport, SupportPreset } from "../model.ts";
import { validLoadFrame } from "../loads/coordinates.ts";

export const degreesOfFreedom = ["tx", "ty", "tz", "rx", "ry", "rz"] as const;
const translations = degreesOfFreedom.slice(0, 3);
const restraints: Partial<Record<SupportPreset, readonly DegreeOfFreedom[]>> = {
  fixed: degreesOfFreedom, pinned: translations, "roller-x": ["ty", "tz"],
  "roller-y": ["tx", "tz"], "roller-z": ["tx", "ty"], "roller-normal-z": ["tz"],
};
const releases: Partial<Record<ReleasePreset, readonly DegreeOfFreedom[]>> = {
  "pinned-bending": ["ry", "rz"], "pinned-ry": ["ry"], "pinned-rz": ["rz"],
  "axial-slider": ["tx"], "torsion-free": ["rx"],
};
export function supportConditions(preset: SupportPreset): DofConditions {
  return Object.fromEntries(degreesOfFreedom.map((dof) => [dof, { type: restraints[preset]?.includes(dof) ? "fixed" : "free" }]));
}
export function releaseConditions(preset: ReleasePreset): DofConditions {
  return Object.fromEntries(degreesOfFreedom.map((dof) => [dof, { type: releases[preset]?.includes(dof) ? "free" : "fixed" }]));
}
export function validConditions(conditions: DofConditions, allowUnknown = false): boolean {
  return Object.keys(conditions).every((key) => degreesOfFreedom.includes(key as DegreeOfFreedom))
    && degreesOfFreedom.every((key) => {
      const value = conditions[key];
      if (!value || value.type === "unknown") return allowUnknown;
      return value.type === "fixed" || value.type === "free"
        || (value.type === "spring" && Number.isFinite(value.stiffness) && value.stiffness > 0);
    });
}
export function validSupport(support: StructuralSupport): boolean {
  return support.target.kind === "node" && validConditions(support.conditions) && (!support.frame || validLoadFrame(support.frame));
}
export function releaseWarnings(ends: readonly MemberRelease[]): readonly DegreeOfFreedom[] {
  const start = ends.find((end) => end.end === "start");
  const finish = ends.find((end) => end.end === "end");
  return degreesOfFreedom.filter((key) => start?.conditions[key]?.type === "free" && finish?.conditions[key]?.type === "free");
}
