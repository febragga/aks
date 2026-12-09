import type { StructuralMaterial } from "../model.ts";
import type { MaterialDiagnosticCode, MaterialPropertyKey } from "./types.ts";

export const standardGravityMS2 = 9.80665;
const elasticKeys = ["ePa", "poisson", "gPa", "bulkPa"] as const;
const strengthKeys = ["compressionPa", "tensionPa", "yieldPa", "ultimatePa"] as const;
const densityKeys = ["densityKgM3", "unitWeightNPerM3"] as const;
type ElasticKey = typeof elasticKeys[number];
type Values = Readonly<Partial<Record<MaterialPropertyKey, number>>>;
export interface MaterialIssue {
  readonly code: MaterialDiagnosticCode;
  readonly severity: "info" | "warning" | "error";
  readonly property?: MaterialPropertyKey;
  readonly relativeDifference?: number;
}

export function declaredMaterialValues(material: StructuralMaterial): Values {
  return { ...material.elastic, ...material.strength, densityKgM3: material.densityKgM3,
    unitWeightNPerM3: material.unitWeightNPerM3, thermalExpansionPerK: material.thermalExpansionPerK };
}

function fromYoungPoisson(ePa: number, poisson: number): Record<ElasticKey, number> {
  return { ePa, poisson, gPa: ePa / (2 * (1 + poisson)), bulkPa: ePa / (3 * (1 - 2 * poisson)) };
}

function isotropic(values: Values) {
  const { ePa: e, poisson: v, gPa: g, bulkPa: k } = values;
  if (e !== undefined && v !== undefined) return fromYoungPoisson(e, v);
  if (e !== undefined && g !== undefined) return fromYoungPoisson(e, (e / g) / 2 - 1);
  if (g !== undefined && v !== undefined) return fromYoungPoisson(g * (2 * (1 + v)), v);
  if (k !== undefined && g !== undefined) {
    // Scale first to avoid overflow in 9KG. Preserve the independently declared moduli.
    const scale = Math.max(k, g);
    const a = k / scale, b = g / scale;
    const denominator = 3 * a + b;
    return { gPa: g, bulkPa: k, ePa: Math.min(k, g) * (9 * Math.max(a, b) / denominator),
      poisson: (1.5 * a - b) / denominator };
  }
  return null;
}

function validScalar(key: MaterialPropertyKey, value: number) {
  if (!Number.isFinite(value)) return false;
  if (key === "poisson") return value > -1 && value < 0.5;
  if (key === "thermalExpansionPerK") return true;
  return key === "densityKgM3" || key === "unitWeightNPerM3" ? value >= 0 : value > 0;
}

export interface MaterialEvaluation {
  readonly status: "valid" | "incomplete" | "unsupported" | "invalid";
  readonly declared: Values;
  /** Coherent values allowed for calculations. The declared input remains separately inspectable. */
  readonly analysis: Values;
  readonly lambdaPa: number | null;
  readonly issues: readonly MaterialIssue[];
  readonly readiness: Readonly<{ linearIsotropicElastic: boolean; selfWeight: boolean; thermal: boolean;
    strengthDeclared: boolean; solverSupportedModel: boolean }>;
}

const evaluations = new WeakMap<StructuralMaterial, MaterialEvaluation>();

export function evaluateMaterial(material: StructuralMaterial, gravityMS2 = standardGravityMS2): MaterialEvaluation {
  if (gravityMS2 !== standardGravityMS2) return calculateMaterial(material, gravityMS2);
  const cached = evaluations.get(material);
  if (cached) return cached;
  const result = calculateMaterial(material, gravityMS2);
  evaluations.set(material, result);
  return result;
}

function calculateMaterial(material: StructuralMaterial, gravity: number): MaterialEvaluation {
  const declared = declaredMaterialValues(material);
  const analysis: Partial<Record<MaterialPropertyKey, number>> = {};
  const issues: MaterialIssue[] = [];
  const invalid = new Set(material.importConflicts ?? []);
  for (const property of invalid) issues.push({ code: "inconsistent-material-constants", severity: "error", property });
  for (const [key, value] of Object.entries(declared)) {
    const property = key as MaterialPropertyKey;
    if (value !== undefined && !validScalar(property, value)) {
      invalid.add(property);
      issues.push({ code: "invalid-material-properties", severity: "error", property });
    }
  }
  const mismatch = (property: MaterialPropertyKey, actual: number | undefined, expected: number, tolerance: number) => {
    if (actual === undefined || actual === expected) return false;
    const relativeDifference = expected === 0 ? Infinity : Math.abs((actual - expected) / expected);
    if (relativeDifference <= 1e-12) return false;
    const severity = relativeDifference <= tolerance ? "info" : relativeDifference <= 0.05 ? "warning" : "error";
    issues.push({ code: "inconsistent-material-constants", severity, property,
      ...(Number.isFinite(relativeDifference) && { relativeDifference }) });
    return severity !== "info";
  };

  const supported = material.constitutiveModel === "linear-isotropic" && !material.composition;
  if (!supported && (material.composition || material.constitutiveModel && material.constitutiveModel !== "unspecified")) {
    issues.push({ code: "unsupported-material-model", severity: "warning" });
  }
  if (supported && ["timber", "masonry", "composite"].includes(material.category ?? "")) {
    issues.push({ code: "material-idealization", severity: "warning" });
  }
  let lambdaPa: number | null = null;
  const elastic = supported && !elasticKeys.some((key) => invalid.has(key)) ? isotropic(declared) : null;
  if (elastic) {
    const { poisson, bulkPa, gPa } = elastic;
    // λ = 3Kν/(1+ν) avoids cancellation near ν=0. Order the factors to avoid 3K overflow.
    const lambda = poisson * (gPa / (0.5 - poisson));
    const lambdaSafe = Number.isFinite(lambda) ? lambda : bulkPa * (3 * poisson / (1 + poisson));
    if (elasticKeys.some((key) => !validScalar(key, elastic[key])) || !Number.isFinite(lambdaSafe)
      || 1 + poisson < 1e-10 || 0.5 - poisson < 1e-10) {
      issues.push({ code: "material-numerical-range", severity: "error" });
    } else {
      if (poisson < 0 || poisson >= 0.49) issues.push({ code: "unusual-material-range", severity: "warning", property: "poisson" });
      const gConflict = mismatch("gPa", declared.gPa, gPa, 0.005);
      const kConflict = mismatch("bulkPa", declared.bulkPa, bulkPa, 0.005);
      if (!gConflict && !kConflict) {
        Object.assign(analysis, elastic);
        lambdaPa = lambdaSafe;
      }
    }
  }
  if (!material.composition && !densityKeys.some((key) => invalid.has(key))) {
    const { densityKgM3: density, unitWeightNPerM3: weight } = declared;
    if (density !== undefined || weight !== undefined) {
      const rho = density ?? weight! / gravity;
      const gamma = rho * gravity;
      if (!(Number.isFinite(gravity) && gravity > 0 && Number.isFinite(rho) && Number.isFinite(gamma))
        || (density ?? weight!) > 0 && (rho === 0 || gamma === 0)) {
        issues.push({ code: "material-numerical-range", severity: "error", property: "unitWeightNPerM3" });
      } else if (!mismatch("unitWeightNPerM3", weight, gamma, 0.025)) {
        analysis.densityKgM3 = rho;
        analysis.unitWeightNPerM3 = gamma;
      }
    }
  }
  if (!invalid.has("thermalExpansionPerK") && !material.composition) analysis.thermalExpansionPerK = declared.thermalExpansionPerK;
  const comparableStrengths = (material.propertySources?.yieldPa?.basis ?? "unspecified")
    === (material.propertySources?.ultimatePa?.basis ?? "unspecified");
  if (comparableStrengths && declared.yieldPa !== undefined && declared.ultimatePa !== undefined && declared.ultimatePa < declared.yieldPa) {
    invalid.add("yieldPa");
    invalid.add("ultimatePa");
    issues.push({ code: "invalid-material-properties", severity: "error", property: "ultimatePa" });
  }
  const linearIsotropicElastic = lambdaPa !== null;
  return {
    declared, analysis, lambdaPa, issues,
    status: issues.some(({ severity }) => severity === "error") ? "invalid" : linearIsotropicElastic ? "valid"
      : material.composition || (material.constitutiveModel && material.constitutiveModel !== "unspecified" && !supported) ? "unsupported" : "incomplete",
    readiness: { linearIsotropicElastic, selfWeight: analysis.densityKgM3 !== undefined,
      thermal: analysis.thermalExpansionPerK !== undefined,
      strengthDeclared: strengthKeys.some((key) => declared[key] !== undefined && !invalid.has(key)),
      solverSupportedModel: supported },
  };
}

export function sampleStressStrainCurve(evaluation: MaterialEvaluation, strain = 0.002) {
  const modulus = evaluation.analysis.ePa;
  if (modulus === undefined || !Number.isFinite(strain) || strain <= 0) return null;
  const stress = modulus * strain;
  if (!Number.isFinite(stress) || stress <= 0) return null;
  return [{ strain: -strain, stressPa: -stress }, { strain: 0, stressPa: 0 }, { strain, stressPa: stress }] as const;
}
