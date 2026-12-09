import type { Point2, SectionProperties, StructuralSection } from "../model.ts";
import { generateProfile, validateContours, type GeneratedProfile, type SectionContours, type SectionIssue } from "./geometry.ts";

const methods = {
  analytical: "analytical",
  polygon: "polygon",
  chords: "arc-chords",
  series: "saint-venant-series",
  ifc: "ifc-declared",
  catalog: "catalog-declared",
  user: "user-declared",
  unavailable: "unavailable",
} as const;
type Method = typeof methods[keyof typeof methods];

export const sectionPropertyPowers = {
  area: 2, yc: 1, zc: 1, iy: 4, iz: 4, iyz: 4, iyOrigin: 4, izOrigin: 4, iyzOrigin: 4,
  major: 4, minor: 4, principalAngle: 0, wyPlus: 3, wyMinus: 3, wzPlus: 3, wzMinus: 3,
  radiusY: 1, radiusZ: 1, polar: 4, torsion: 4, warping: 6, shearY: 2, shearZ: 2,
  shearCenterY: 1, shearCenterZ: 1, plasticY: 3, plasticZ: 3,
} as const;
export type SectionProperty = keyof typeof sectionPropertyPowers;
type PropertyValue = Readonly<{ value: number | null; method: Method; unit: string }>;
type Values = Readonly<Record<SectionProperty, PropertyValue>>;
const propertyKeys = Object.keys(sectionPropertyPowers) as SectionProperty[];

export type SectionEvaluation =
  | Readonly<{ status: "incomplete" | "invalid" | "unsupported"; issue: SectionIssue; field?: string; declared: Values }>
  | Readonly<{
      status: "partial" | "valid";
      contours: SectionContours;
      centroid: Point2;
      insertion: Point2;
      placementRotationRad: number;
      approximatedContour: boolean;
      principal: { angleRad: number; major: Point2; minor: Point2 } | null;
      calculated: Values;
      declared: Values;
    }>;

function propertyTable(values: Partial<Record<SectionProperty, number>>, method: Method, torsionMethod = method): Values {
  return Object.fromEntries(propertyKeys.map((key) => {
    const value = values[key];
    const power = sectionPropertyPowers[key];
    return [key, {
      value: value ?? null,
      unit: power === 0 ? "rad" : power === 1 ? "m" : `m^${power}`,
      method: value === undefined ? methods.unavailable : key === "torsion" ? torsionMethod : method,
    }];
  })) as Values;
}

function declaredProperties(values: SectionProperties | undefined, method: Method) {
  return propertyTable({
    area: values?.areaM2, yc: values?.centroidM?.[0], zc: values?.centroidM?.[1],
    iy: values?.iyM4, iz: values?.izM4, iyz: values?.iyzM4, principalAngle: values?.principalRotationRad,
    wyPlus: values?.elasticModulusYM3, wzPlus: values?.elasticModulusZM3,
    torsion: values?.torsionM4, warping: values?.warpingM6, shearY: values?.shearAreaYM2, shearZ: values?.shearAreaZM2,
  }, method);
}

function integrate(loops: readonly (readonly Point2[])[], anchor: Point2) {
  // Compensated sums prevent small holes and thin rings from losing area to cancellation.
  const totals = [0, 0, 0, 0, 0, 0];
  const corrections = [0, 0, 0, 0, 0, 0];
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const next = loop[(i + 1) % loop.length];
      const y = loop[i][0] - anchor[0], z = loop[i][1] - anchor[1];
      const u = next[0] - anchor[0], v = next[1] - anchor[1];
      const c = y * v - u * z;
      const terms = [c / 2, c * (y + u) / 6, c * (z + v) / 6, c * (z*z + z*v + v*v) / 12,
        c * (y*y + y*u + u*u) / 12, c * (2*y*z + y*v + u*z + 2*u*v) / 24];
      for (let j = 0; j < terms.length; j++) {
        const adjusted = terms[j] - corrections[j];
        const next = totals[j] + adjusted;
        corrections[j] = (next - totals[j]) - adjusted;
        totals[j] = next;
      }
    }
  }
  return totals;
}

export function rotateSectionInertia(iy: number, iz: number, iyz: number, angle: number) {
  const turns = angle / (Math.PI / 2);
  if (Number.isSafeInteger(turns) && turns * (Math.PI / 2) === angle) {
    return turns % 2 === 0 ? { iy, iz, iyz: iyz || 0 } : { iy: iz, iz: iy, iyz: -iyz || 0 };
  }
  const c = Math.cos(angle), s = Math.sin(angle);
  return { iy: c*c*iy + s*s*iz + 2*c*s*iyz, iz: c*c*iz + s*s*iy - 2*c*s*iyz,
    iyz: c*s*(iz - iy) + (c*c - s*s)*iyz };
}

function principalInertia(iy: number, iz: number, iyz: number) {
  const mean = (iy + iz) / 2;
  const delta = Math.hypot((iy - iz) / 2, iyz);
  const major = mean + delta;
  // A determinant quotient retains more precision when the two eigenvalues are far apart.
  const minor = (iy * iz - iyz * iyz) / major;
  const angle = delta <= mean * 1e-10 ? undefined : .5 * Math.atan2(-2 * iyz, iy - iz);
  return { major, minor, angle };
}

function rectangularTorsion(b: number, h: number) {
  const wide = Math.max(b, h), narrow = Math.min(b, h);
  let sum = 0;
  for (let n = 1; n < 128; n += 2) sum += Math.tanh(n * Math.PI * (wide / narrow) / 2) / n**5;
  return wide * narrow**3 / 3 * (1 - 192 / Math.PI**5 * (narrow / wide) * sum);
}

const evaluations = new WeakMap<StructuralSection, SectionEvaluation>();

/** A new immutable definition creates a new evaluation. Member instances share it. */
export function evaluateSection(section: StructuralSection): SectionEvaluation {
  let evaluation = evaluations.get(section);
  if (!evaluation) {
    evaluation = computeSection(section);
    evaluations.set(section, evaluation);
  }
  return evaluation;
}

function computeSection(section: StructuralSection): SectionEvaluation {
  const ifcSource = section.category === "ifc" || section.provenance.origin === "ifc-declared" || section.provenance.origin === "ifc-derived";
  const declared = declaredProperties(section.properties, ifcSource ? methods.ifc
    : section.category === "catalog" ? methods.catalog : methods.user);
  let profile: GeneratedProfile;
  if (section.definition) {
    const generated = generateProfile(section.definition);
    if (!generated.ok) return {
      status: generated.issue === "unsupported-profile" ? "unsupported" : generated.issue === "missing-dimensions" ? "incomplete" : "invalid",
      issue: generated.issue, field: generated.field, declared,
    };
    profile = generated.value;
  } else if (section.geometry) {
    const checked = validateContours(section.geometry);
    if (!checked.ok) return {
      status: checked.issue === "disconnected-regions" || checked.issue === "unsupported-profile" ? "unsupported" : "invalid",
      issue: checked.issue, declared,
    };
    profile = { contours: checked.value, approximation: Boolean(section.geometry.approximated) };
  } else {
    return { status: section.category === "ifc" ? "unsupported" : "incomplete",
      issue: section.category === "ifc" ? "unsupported-profile" : "missing-dimensions", declared };
  }
  const { contours, ellipse } = profile;
  const { outer, holes } = contours;
  const loops = [outer, ...holes];
  let y = 0, z = 0, area: number, iy: number, iz: number, iyz = 0;
  let torsion: number | undefined;
  let torsionMethod: Method = methods.analytical;
  let scaleCentroid: Point2 = [0, 0];
  let anchor: Point2 = [0, 0];
  let minY = Infinity, minZ = Infinity, maxY = -Infinity, maxZ = -Infinity;
  let method: Method = profile.approximation ? methods.chords : methods.polygon;

  if (ellipse) {
    const { a, b, innerRadius } = ellipse;
    if (innerRadius !== undefined) {
      const t = section.definition!.dimensionsM.t;
      area = Math.PI * t * (a + innerRadius);
      iy = area * (a*a + innerRadius*innerRadius) / 4;
      iz = iy;
      torsion = iy + iz;
    } else {
      area = Math.PI * a * b;
      iy = area * b*b / 4;
      iz = area * a*a / 4;
      torsion = area * a*a * b*b / (a*a + b*b);
    }
    method = methods.analytical;
  } else {
    anchor = outer[0];
    const [a, qy, qz] = integrate(loops, anchor);
    area = a;
    scaleCentroid = [qy / a, qz / a];
    y = anchor[0] + scaleCentroid[0];
    z = anchor[1] + scaleCentroid[1];
    // The moments use a small, translated computational frame even for remote contours.
    const relativeLoops = loops.map((loop) => loop.map(([u, v]): Point2 => [u - anchor[0], v - anchor[1]]));
    [, , , iy, iz, iyz] = integrate(relativeLoops, scaleCentroid);
    const definition = section.definition;
    // Generated I and box profiles have reflection symmetry in both centroidal axes.
    if (definition && ["i", "rhs", "shs"].includes(definition.family)) iyz = 0;
    if (definition?.family === "rectangle" || definition?.family === "square") {
      const { b, h = b } = definition.dimensionsM;
      area = b * h;
      iy = area * h*h / 12;
      iz = area * b*b / 12;
      iyz = y = z = 0;
      method = methods.analytical;
      torsion = rectangularTorsion(b, h);
      torsionMethod = methods.series;
    }
  }
  for (const p of outer) {
    const u = p[0] - anchor[0] - scaleCentroid[0], v = p[1] - anchor[1] - scaleCentroid[1];
    minY = Math.min(minY, u);
    maxY = Math.max(maxY, u);
    minZ = Math.min(minZ, v);
    maxZ = Math.max(maxZ, v);
  }
  const { major, minor, angle } = principalInertia(iy, iz, iyz);
  const ref = section.geometry?.referenceOriginM ?? [0, 0];
  if (ref.length !== 2 || !ref.every(Number.isFinite)) {
    return { status: "invalid", issue: "unstable-geometry", declared };
  }
  const refY = y - ref[0], refZ = z - ref[1];
  const values = { area, yc: refY, zc: refZ, iy, iz, iyz, major, minor, principalAngle: angle,
    iyOrigin: iy + area*refZ*refZ, izOrigin: iz + area*refY*refY, iyzOrigin: iyz + area*refY*refZ,
    wyPlus: iy / maxZ, wyMinus: -iy / minZ, wzPlus: iz / maxY, wzMinus: -iz / minY,
    radiusY: Math.sqrt(iy / area), radiusZ: Math.sqrt(iz / area), polar: iy + iz, torsion };
  if (area <= 0 || minor <= 0 || !(minY < 0 && maxY > 0 && minZ < 0 && maxZ > 0)
    || Object.values(values).some((value) => value !== undefined && !Number.isFinite(value))) {
    return { status: "invalid", issue: "unstable-geometry", declared };
  }
  const centroid: Point2 = [y, z];
  return { status: torsion === undefined ? "partial" : "valid", centroid, contours,
    placementRotationRad: section.placement?.rotationRad ?? 0,
    approximatedContour: Boolean(ellipse) || profile.approximation,
    insertion: section.insertionM ?? (section.category === "ifc" || section.useSourceOrigin ? [0, 0] : centroid),
    principal: angle === undefined ? null : { angleRad: angle, major: [Math.cos(angle), Math.sin(angle)], minor: [-Math.sin(angle), Math.cos(angle)] },
    calculated: propertyTable(values, method, torsionMethod), declared,
  };
}

export function hasSectionGeometry(evaluation: SectionEvaluation) {
  return evaluation.status === "valid" || evaluation.status === "partial";
}
