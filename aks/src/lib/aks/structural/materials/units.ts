import { materialPropertyUnits, type MaterialPropertyKey } from "./types.ts";

const conversions = {
  Pa: { Pa: 1, kPa: 1e3, MPa: 1e6, GPa: 1e9, psi: 6894.757293168, ksi: 6894757.293168 },
  "1": { "1": 1 },
  "kg/m³": { "kg/m³": 1, "g/cm³": 1e3, "t/m³": 1e3 },
  "N/m³": { "N/m³": 1, "kN/m³": 1e3 },
  "1/K": { "1/K": 1, "1/°C": 1, "µm/(m·K)": 1e-6 },
} as const;

export function materialUnits(key: MaterialPropertyKey): readonly string[] {
  return Object.keys(conversions[materialPropertyUnits[key]]);
}

export function convertMaterialValue(key: MaterialPropertyKey, value: number, from: string, to: string): number | null {
  const factors: Readonly<Record<string, number>> = conversions[materialPropertyUnits[key]];
  if (!Object.hasOwn(factors, from) || !Object.hasOwn(factors, to)) return null;
  const result = value * (factors[from] / factors[to]);
  return Number.isFinite(result) && (result !== 0 || value === 0) ? result : null;
}
