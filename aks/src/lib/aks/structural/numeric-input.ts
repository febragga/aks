import { add, cleanZero, scale } from "./geometry.ts";
import { toSI } from "./geometry.ts";
import { cplaneLocalToGlobal, type ConstructionPlane } from "./cplane.ts";
import type { StructuralProject, Vector } from "./model.ts";

export type LengthUnit = StructuralProject["displayLength"];
export type CoordinateSpace = "global" | "cplane";

export type NumericParseResult =
  | {
      readonly ok: true;
      readonly kind: "point";
      readonly relative: boolean;
      readonly space: CoordinateSpace;
      readonly valuesM: Vector;
      readonly dimensions: 2 | 3;
    }
  | {
      readonly ok: true;
      readonly kind: "distance";
      readonly valueM: number;
      readonly unit: LengthUnit;
    }
  | {
      readonly ok: true;
      readonly kind: "angle";
      readonly radians: number;
      readonly degrees: number;
    }
  | {
      readonly ok: false;
      readonly error:
        | "empty-input"
        | "invalid-syntax"
        | "invalid-number"
        | "unsupported-unit"
        | "ambiguous-separator";
    };

const NUMBER_TOKEN = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?)\s*(mm|cm|m|deg|rad|°)?$/i;

function parseScalarToken(raw: string, defaultUnit: LengthUnit): {
  ok: true;
  value: number;
  unit?: "mm" | "cm" | "m" | "deg" | "rad";
} | { ok: false; error: "invalid-number" | "unsupported-unit" | "ambiguous-separator" } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "invalid-number" };
  // Reject mixed commas & dots like "1,234.5" or "1.234,5" or multiple decimals
  const commas = (trimmed.match(/,/g) ?? []).length;
  const dots = (trimmed.match(/\./g) ?? []).length;
  if ((commas > 0 && dots > 0) || commas > 1 || dots > 1) {
    return { ok: false, error: "ambiguous-separator" };
  }
  const match = NUMBER_TOKEN.exec(trimmed);
  if (!match) return { ok: false, error: "invalid-number" };
  const normalizedNum = match[1].replace(",", ".");
  const value = Number(normalizedNum);
  if (!Number.isFinite(value)) return { ok: false, error: "invalid-number" };

  const rawUnit = match[2]?.toLowerCase();
  if (!rawUnit) return { ok: true, value, unit: defaultUnit };
  if (rawUnit === "°" || rawUnit === "deg") return { ok: true, value, unit: "deg" };
  if (rawUnit === "rad") return { ok: true, value, unit: "rad" };
  if (rawUnit === "mm" || rawUnit === "cm" || rawUnit === "m") return { ok: true, value, unit: rawUnit };
  return { ok: false, error: "unsupported-unit" };
}

/**
 * Unambiguous numeric parser (zero eval()):
 * - Coordinate tuples use `;` as separator so decimal commas (`4,5`) never collide:
 *   `4; 0; 3`, `4,5; 0; 3,25`, `4000mm; 0; 300cm`
 * - Relative prefix `@`: `@4; 0; 0`, `@4; 2`
 * - CPlane local prefix `c:` / `l:`: `c:4; 2; 0` (or `defaultSpace = "cplane"`)
 * - Global prefix `w:` / `g:`: `w:4; 0; 3`
 * - Scalar distance: `4`, `4,5`, `4000 mm`, `250 cm`, `3.2 m`
 * - Angles: `45 deg`, `45°`, `0.5 rad`
 */
export function parseNumericInput(
  raw: string,
  defaultUnit: LengthUnit = "m",
  defaultSpace: CoordinateSpace = "global"
): NumericParseResult {
  const input = raw.trim();
  if (!input) return { ok: false, error: "empty-input" };

  let rest = input;
  let relative = false;
  let space: CoordinateSpace = defaultSpace;

  if (rest.startsWith("@")) {
    relative = true;
    rest = rest.slice(1).trim();
  }
  const prefixMatch = /^([clwg])\s*:\s*(.*)$/i.exec(rest);
  if (prefixMatch) {
    const code = prefixMatch[1].toLowerCase();
    space = code === "c" || code === "l" ? "cplane" : "global";
    rest = prefixMatch[2].trim();
    if (rest.startsWith("@")) {
      relative = true;
      rest = rest.slice(1).trim();
    }
  }

  if (!rest) return { ok: false, error: "invalid-syntax" };

  if (rest.includes(";")) {
    const parts = rest.split(";").map((part) => part.trim());
    if (parts.length !== 2 && parts.length !== 3) {
      return { ok: false, error: "invalid-syntax" };
    }
    const coords: number[] = [];
    for (const part of parts) {
      const parsed = parseScalarToken(part, defaultUnit);
      if (!parsed.ok) return parsed;
      if (parsed.unit === "deg" || parsed.unit === "rad") {
        return { ok: false, error: "unsupported-unit" };
      }
      coords.push(toSI("length", parsed.value, parsed.unit ?? defaultUnit));
    }
    const valuesM: Vector = parts.length === 2 ? [coords[0], coords[1], 0] : [coords[0], coords[1], coords[2]];
    return {
      ok: true,
      kind: "point",
      relative,
      space: parts.length === 2 && !prefixMatch ? "cplane" : space,
      valuesM: cleanZero(valuesM),
      dimensions: parts.length === 2 ? 2 : 3,
    };
  }

  if (relative) {
    return { ok: false, error: "invalid-syntax" };
  }

  const parsed = parseScalarToken(rest, defaultUnit);
  if (!parsed.ok) return parsed;

  if (parsed.unit === "deg") {
    return { ok: true, kind: "angle", degrees: parsed.value, radians: (parsed.value * Math.PI) / 180 };
  }
  if (parsed.unit === "rad") {
    return { ok: true, kind: "angle", radians: parsed.value, degrees: (parsed.value * 180) / Math.PI };
  }
  const unit = parsed.unit ?? defaultUnit;
  return {
    ok: true,
    kind: "distance",
    valueM: toSI("length", parsed.value, unit),
    unit,
  };
}

export function resolveParsedPoint(
  parsed: Extract<NumericParseResult, { ok: true; kind: "point" }>,
  cplane: ConstructionPlane,
  anchor?: Vector
): Vector {
  const { relative, space, valuesM } = parsed;
  if (relative) {
    const base = anchor ?? cplane.origin;
    if (space === "cplane") {
      const delta = add(
        add(scale(cplane.u, valuesM[0]), scale(cplane.v, valuesM[1])),
        scale(cplane.normal, valuesM[2])
      );
      return cleanZero(add(base, delta));
    }
    return cleanZero(add(base, valuesM));
  }
  if (space === "cplane") {
    return cplaneLocalToGlobal(cplane, valuesM);
  }
  return cleanZero(valuesM);
}
