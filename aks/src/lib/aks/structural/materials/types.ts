export const materialCategories = ["steel", "concrete", "reinforcement", "aluminum", "timber", "masonry", "composite", "generic"] as const;
export type MaterialCategory = typeof materialCategories[number];
export const constitutiveModels = ["unspecified", "linear-isotropic", "linear-orthotropic", "linear-anisotropic",
  "elastoplastic", "cracked-concrete", "nonlinear", "composite", "time-dependent", "temperature-dependent"] as const;

export const materialPropertyUnits = {
  ePa: "Pa", gPa: "Pa", bulkPa: "Pa", poisson: "1", densityKgM3: "kg/m³", unitWeightNPerM3: "N/m³",
  thermalExpansionPerK: "1/K", compressionPa: "Pa", tensionPa: "Pa", yieldPa: "Pa", ultimatePa: "Pa",
} as const;

export type MaterialPropertyKey = keyof typeof materialPropertyUnits;
export type MaterialValueBasis = "mean" | "characteristic" | "nominal" | "design" | "unspecified";

export interface MaterialPropertySource {
  readonly method: "entered" | "catalog" | "ifc";
  readonly source?: string;
  readonly standard?: string;
  readonly edition?: string;
  readonly conditions?: string;
  readonly basis?: MaterialValueBasis;
  readonly original?: { readonly value: number; readonly unit: string };
}

export interface MaterialCatalogReference {
  readonly id: string;
  readonly standard: string;
  readonly edition: string;
  readonly source: string;
  readonly license: string;
}

export const materialDiagnosticCodes = ["invalid-material-properties", "inconsistent-material-constants",
  "unusual-material-range", "unsupported-material-model", "material-idealization", "material-numerical-range",
  "unconfirmed-constitutive-model", "physical-material-without-analytical-assignment"] as const;
export type MaterialDiagnosticCode = typeof materialDiagnosticCodes[number];
