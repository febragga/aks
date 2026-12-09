import type { StructuralMember } from "../model.ts";
import { rotateSectionInertia, type SectionEvaluation } from "../sections/engine.ts";
import type { MaterialEvaluation } from "./engine.ts";

export function evaluateMemberStiffness(section: SectionEvaluation, material: MaterialEvaluation,
  occurrence: Pick<StructuralMember, "sectionRotationRad" | "sectionReflected" | "type" | "endOffsetsM" | "unresolvedEndOffsets">, lengthM?: number) {
  const sectionValid = section.status === "partial" || section.status === "valid";
  const placement = sectionValid ? section.placementRotationRad : 0;
  const reflected = occurrence.sectionReflected === true;
  const orient = (occurrence.sectionRotationRad ?? 0) + (reflected ? -placement : placement);
  const values = sectionValid ? section.calculated : undefined;
  const usable = Number.isFinite(orient) && !["cable", "rigid-link", "spring"].includes(occurrence.type) && values;
  const area = usable && values ? values.area.value : null;
  const iy = values?.iy.value, iz = values?.iz.value, iyz = values?.iyz.value;
  const inertia = usable && iy != null && iz != null && iyz != null
    ? rotateSectionInertia(iy, iz, reflected ? -iyz : iyz, orient) : null;
  const e = material.analysis.ePa, g = material.analysis.gPa;
  let numericalIssue = false;
  function product(a: number | undefined | null, b: number | undefined | null) {
    if (a == null || b == null) return null;
    const value = a * b;
    if (Number.isFinite(value) && (value !== 0 || a === 0 || b === 0)) return value;
    numericalIssue = true;
    return null;
  }
  const massKgPerM = product(area, material.analysis.densityKgM3);
  const weightNPerM = product(area, material.analysis.unitWeightNPerM3);
  // Two scalar shear areas do not describe a generally rotated shear tensor.
  const quarter = orient / (Math.PI / 2);
  const quarterTurn = Math.round(quarter);
  const aligned = usable && Math.abs(orient - quarterTurn * (Math.PI / 2)) <= 1e-12;
  const swapped = quarterTurn % 2 !== 0;
  const shear = (axis: "shearY" | "shearZ") => {
    const area = section.declared[axis];
    return aligned && area.method === "catalog-declared" && area.value !== null && area.value > 0 ? area.value : null;
  };
  const totalLength = lengthM !== undefined && Number.isFinite(lengthM) && lengthM > 0
    && !occurrence.endOffsetsM && !occurrence.unresolvedEndOffsets ? lengthM : null;
  const result = {
    eaN: product(e, area),
    eiyNm2: product(e, inertia?.iy), eizNm2: product(e, inertia?.iz), eiyzNm2: product(e, inertia?.iyz),
    gjNm2: product(g, usable ? values?.torsion.value : null),
    gayN: product(g, shear(swapped ? "shearZ" : "shearY")),
    gazN: product(g, shear(swapped ? "shearY" : "shearZ")),
    massKgPerM, weightNPerM, massKg: product(massKgPerM, totalLength), weightN: product(weightNPerM, totalLength),
  };
  return { ...result, numericalIssue };
}
