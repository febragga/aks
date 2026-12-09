const mechanicalFactors = {
  force: { N: 1, kN: 1000, kgf: 9.80665, tf: 9806.65 },
  moment: { "N·m": 1, "kN·m": 1000, "kgf·m": 9.80665, "tf·m": 9806.65 },
  lineForce: { "N/m": 1, "kN/m": 1000, "kgf/m": 9.80665, "tf/m": 9806.65 },
  lineMoment: { "N·m/m": 1, "kN·m/m": 1000, "kgf·m/m": 9.80665, "tf·m/m": 9806.65 },
  translationSpring: { "N/m": 1, "kN/m": 1000 },
  rotationSpring: { "N·m/rad": 1, "kN·m/rad": 1000 },
  length: { m: 1, cm: 0.01, mm: 0.001 },
  acceleration: { "m/s²": 1 },
  temperatureChange: { K: 1, "°C": 1 },
  thermalGradient: { "K/m": 1, "°C/m": 1 },
} as const;

export function convertActionUnit(dimension: keyof typeof mechanicalFactors, value: number, unit: string,
  direction: "to-si" | "from-si" = "to-si"): number {
  const table: Readonly<Record<string, number>> = mechanicalFactors[dimension];
  if (!Object.hasOwn(table, unit)) throw new RangeError("load-unit");
  const factor = table[unit];
  const result = direction === "to-si" ? value * factor : value / factor;
  if (!Number.isFinite(result)) throw new RangeError("load-value");
  return result;
}
