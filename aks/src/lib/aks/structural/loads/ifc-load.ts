import type { IfcEntity, IfcUnit } from "../../../geogen/importers/ifc/types.ts";
import { scale } from "../geometry.ts";
import { ifcClass, stepIds } from "../ifc-geometry.ts";
import type { DeclaredValue, LoadLengthMetric, SourceReference, StructuralLoad, StructuralLoadAction, Vector } from "../model.ts";

const scalar = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : undefined;
export const ifcEnumeration = (value: unknown) => typeof value === "string" ? value.replaceAll(".", "").toUpperCase() : undefined;
export const isIfcLoadAction = (item: IfcEntity) => /^IFCSTRUCTURAL.*ACTION(?:VARYING)?$/.test(ifcClass(item) ?? "");

export function interpretIfcAction(input: {
  item: IfcEntity; applied: IfcEntity; target: StructuralLoad["target"]; frame: StructuralLoad["frame"];
  get: (id: number) => IfcEntity | undefined; reference: (item: IfcEntity) => SourceReference;
  units: Readonly<Record<string, IfcUnit>>; pointM?: number; legacy: boolean; coefficient?: number;
}): { readonly action: StructuralLoadAction; readonly declared: Readonly<Record<string, DeclaredValue>> }
  | "missing-load-units" | "ambiguous-projected-load" | "partial-conditions" | "unsupported-record" {
  const { item, applied, target, frame, get, reference, units, pointM, legacy } = input;
  const declared: Record<string, DeclaredValue> = {};
  let missingUnits = false;
  let partial = false;
  const coefficient = input.coefficient ?? 1;
  const read = (source: IfcEntity, field: string, unitKey: string, interval = false) => {
    const raw = scalar(source.attributes[field]);
    if (raw === undefined) return;
    const unit = units[unitKey];
    const converted = unit?.siFactor != null && unit.siFactor > 0 && (interval || !unit.siOffset)
      ? scalar(raw * unit.siFactor) : undefined;
    declared[source.expressId + "/" + field] = { value: raw, unit: unit?.label ?? unitKey, siValue: converted,
      reference: reference(source), attachedTo: reference(item), unitSource: "project" };
    if (converted === undefined) missingUnits = true;
    return converted;
  };
  const values = (source: IfcEntity, prefix: string, unit: string): Vector | undefined => {
    const fields = ["X", "Y", "Z"].map((axis) => prefix + axis);
    if (fields.every((field) => source.attributes[field] == null)) return;
    const result = fields.map((field) => read(source, field, unit));
    if (result.every((value) => value !== undefined)) {
      const vector = scale([result[0], result[1], result[2]], coefficient);
      if (vector.every(Number.isFinite)) return vector;
    }
    partial = true;
  };
  const distribution = ifcEnumeration(item.attributes.PredefinedType);
  const metric = ifcEnumeration(item.attributes.ProjectedOrTrue);
  const actionClass = ifcClass(item);
  const appliedClass = ifcClass(applied);
  let action: StructuralLoadAction | undefined;
  if (actionClass === "IFCSTRUCTURALPOINTACTION" && appliedClass === "IFCSTRUCTURALLOADSINGLEFORCE"
    && (target.kind === "node" || (target.kind === "member" && pointM !== undefined))) {
    const forceN = values(applied, "Force", "FORCEUNIT");
    const momentNm = values(applied, "Moment", "TORQUEUNIT");
    if (forceN || momentNm) action = { type: "point", forceN, momentNm, positionM: pointM };
  } else if (target.kind === "member"
    && (actionClass === "IFCSTRUCTURALLINEARACTION" || (!legacy && actionClass === "IFCSTRUCTURALCURVEACTION"))) {
    const uniform = distribution === "CONST" || !distribution;
    let samples = [applied];
    let position: { startPosition: number; endPosition: number; positionBasis: "absolute-m" } | undefined;
    if (!legacy && appliedClass === "IFCSTRUCTURALLOADCONFIGURATION" && ["LINEAR", "POLYGONAL"].includes(distribution ?? "")) {
      samples = stepIds(applied.attributes.Values).flatMap((id) => get(id) ?? []);
      const locations = applied.attributes.Locations;
      if (samples.length !== 2 || !Array.isArray(locations) || locations.length !== 2) return "unsupported-record";
      const length = units.LENGTHUNIT;
      if (length?.siFactor == null || length.siOffset) return "missing-load-units";
      const raw = locations.map((entry) => {
        if (typeof entry !== "string") return;
        try {
          const location = JSON.parse(entry);
          if (Array.isArray(location) && location.length === 1) return scalar(location[0]);
        } catch { return; }
      });
      const [a, b] = raw;
      if (a === undefined || b === undefined || a < 0 || b <= a) return "partial-conditions";
      const startPosition = a * length.siFactor, endPosition = b * length.siFactor;
      if (![startPosition, endPosition].every(Number.isFinite)) return "partial-conditions";
      position = { startPosition, endPosition, positionBasis: "absolute-m" };
      for (const [field, value, siValue] of [["startLocation", a, startPosition], ["endLocation", b, endPosition]] as const)
        declared[field] = { value, siValue, unit: length.label, reference: reference(applied), unitSource: "project" };
    } else if (!uniform) return "unsupported-record";
    if (samples.every((sample) => ifcClass(sample) === "IFCSTRUCTURALLOADLINEARFORCE")) {
      const [a, b] = samples;
      const forceNPerM = values(a, "LinearForce", "LINEARFORCEUNIT");
      const endForceNPerM = b && values(b, "LinearForce", "LINEARFORCEUNIT");
      const momentNmPerM = values(a, "LinearMoment", "LINEARMOMENTUNIT");
      const endMomentNmPerM = b && values(b, "LinearMoment", "LINEARMOMENTUNIT");
      let lengthMetric: LoadLengthMetric = { kind: "true" };
      if (metric === "PROJECTED_LENGTH") {
        const axes = [0, 1, 2].filter((index) => Boolean(forceNPerM?.[index] || endForceNPerM?.[index]));
        if (frame === "local" || axes.length !== 1 || momentNmPerM || endMomentNmPerM) return "ambiguous-projected-load";
        const axis = axes[0];
        lengthMetric = { kind: "projected", projectionAxis: frame === "global" ? (["global-x", "global-y", "global-z"] as const)[axis]
          : [frame.x, frame.y, frame.z][axis] };
      } else if (metric !== "TRUE_LENGTH") return "partial-conditions";
      if (b && (Boolean(forceNPerM) !== Boolean(endForceNPerM) || Boolean(momentNmPerM) !== Boolean(endMomentNmPerM)))
        return missingUnits ? "missing-load-units" : "partial-conditions";
      if (forceNPerM || momentNmPerM) action = { type: "line", forceNPerM, endForceNPerM,
        momentNmPerM, endMomentNmPerM, spanBasis: "centerline", lengthMetric, ...position };
    } else if (appliedClass === "IFCSTRUCTURALLOADTEMPERATURE" && uniform) {
      const change = read(applied, "DeltaTConstant", "THERMODYNAMICTEMPERATUREUNIT", true);
      const y = read(applied, "DeltaTY", "THERMODYNAMICTEMPERATUREUNIT", true);
      const z = read(applied, "DeltaTZ", "THERMODYNAMICTEMPERATUREUNIT", true);
      if (change !== undefined && [change, y ?? 0, z ?? 0].every((value) => Number.isFinite(value * coefficient))
        && (!(y || z) || frame === "local")) action = { type: "temperature", changeK: change * coefficient,
        deltaY: y === undefined ? undefined : y * coefficient, deltaZ: z === undefined ? undefined : z * coefficient,
        gradientBasis: "face-delta-k", spanBasis: "centerline" };
    }
  }
  if (missingUnits) return "missing-load-units";
  if (partial) return "partial-conditions";
  return action ? { action, declared } : "unsupported-record";
}
