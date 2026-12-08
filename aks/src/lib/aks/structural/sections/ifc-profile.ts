import type { IfcEntity } from "../../../geogen/importers/ifc/types.ts";
import { ifcClass, stepId, stepIds } from "../ifc-geometry.ts";
import type { Point2, SectionDefinition, SectionFamily, StructuralSection } from "../model.ts";

const inputs: Readonly<Record<string, { family: SectionFamily; fields: Record<string, string>; unsupported?: readonly string[] }>> = {
  IFCRECTANGLEPROFILEDEF: { family: "rectangle", fields: { b: "XDim", h: "YDim" } },
  IFCRECTANGLEHOLLOWPROFILEDEF: { family: "rhs", fields: { b: "XDim", h: "YDim", t: "WallThickness", ro: "OuterFilletRadius", ri: "InnerFilletRadius" } },
  IFCCIRCLEPROFILEDEF: { family: "circle", fields: { d: "Radius" } },
  IFCCIRCLEHOLLOWPROFILEDEF: { family: "chs", fields: { d: "Radius", t: "WallThickness" } },
  IFCELLIPSEPROFILEDEF: { family: "ellipse", fields: { b: "SemiAxis1", h: "SemiAxis2" } },
  IFCISHAPEPROFILEDEF: { family: "i", fields: { b: "OverallWidth", h: "OverallDepth", tw: "WebThickness", tf: "FlangeThickness", r: "FilletRadius" },
    unsupported: ["FlangeEdgeRadius", "FlangeSlope"] },
  IFCUSHAPEPROFILEDEF: { family: "channel", fields: { b: "FlangeWidth", h: "Depth", tw: "WebThickness", tf: "FlangeThickness", r: "FilletRadius" },
    unsupported: ["EdgeRadius", "FlangeSlope"] },
  IFCLSHAPEPROFILEDEF: { family: "angle", fields: { b: "Width", h: "Depth", t: "Thickness", r: "FilletRadius" },
    unsupported: ["EdgeRadius", "LegSlope"] },
  IFCTSHAPEPROFILEDEF: { family: "tee", fields: { b: "FlangeWidth", h: "Depth", tw: "WebThickness", tf: "FlangeThickness" },
    unsupported: ["FilletRadius", "FlangeEdgeRadius", "WebEdgeRadius", "WebSlope", "FlangeSlope"] },
};

export function interpretIfcProfile(
  profile: IfcEntity,
  get: (id: number | undefined) => IfcEntity | undefined,
  lengthFactor: number | undefined,
  legacy: boolean,
): Pick<StructuralSection, "definition" | "geometry" | "placement"> {
  if (lengthFactor === undefined || String(profile.attributes.ProfileType).toUpperCase() === "CURVE") return {};
  const { attributes } = profile;
  const profileKind = ifcClass(profile)!;
  function coordinates(id: number | undefined, expected: string, field: string): Point2 | undefined {
    const entry = get(id);
    const items = entry?.attributes[field];
    if (ifcClass(entry) !== expected || !Array.isArray(items) || items.length !== 2 ||
      !items.every((value) => typeof value === "number" && Number.isFinite(value))) return;
    return [items[0] as number, items[1] as number];
  }
  const positionId = stepId(attributes.Position);
  let placement: StructuralSection["placement"];
  if (positionId !== undefined) {
    const position = get(positionId);
    if (ifcClass(position) !== "IFCAXIS2PLACEMENT2D") return {};
    const point = coordinates(stepId(position!.attributes.Location), "IFCCARTESIANPOINT", "Coordinates");
    const directionId = stepId(position!.attributes.RefDirection);
    const direction = directionId === undefined ? [1, 0] : coordinates(directionId, "IFCDIRECTION", "DirectionRatios");
    if (!point || !direction || Math.hypot(...direction) === 0) return {};
    placement = { originM: [point[0] * lengthFactor, point[1] * lengthFactor], rotationRad: Math.atan2(direction[1], direction[0]) };
  }
  const input = inputs[profileKind];
  if (input) {
    // IFC2x3 can specify a different origin for eccentric profiles.
    if (legacy && ["channel", "angle", "tee"].includes(input.family)) return { placement };
    if (input.unsupported?.some((key) => attributes[key] != null && attributes[key] !== 0)) return { placement };
    const dimensionsM: Record<string, number> = {};
    for (const [dimension, attribute] of Object.entries(input.fields)) {
      const value = attributes[attribute];
      if (typeof value === "number") dimensionsM[dimension] = value * lengthFactor * (/Radius$/.test(attribute) && dimension === "d" || /^SemiAxis/.test(attribute) ? 2 : 1);
    }
    if (input.family === "angle" && dimensionsM.b === undefined && attributes.Width == null) dimensionsM.b = dimensionsM.h;
    const definition: SectionDefinition = { family: input.family, dimensionsM };
    return { placement, definition };
  }
  if (profileKind !== "IFCARBITRARYCLOSEDPROFILEDEF" && profileKind !== "IFCARBITRARYPROFILEDEFWITHVOIDS") return { placement };
  function readLoop(id: number | undefined) {
    const polyline = get(id);
    if (ifcClass(polyline) !== "IFCPOLYLINE") return;
    const points = stepIds(polyline!.attributes.Points);
    if (points.length < 4) return;
    const loop: Point2[] = [];
    for (const pointId of points) {
      const point = coordinates(pointId, "IFCCARTESIANPOINT", "Coordinates");
      if (!point) return;
      loop.push([point[0] * lengthFactor!, point[1] * lengthFactor!]);
    }
    const first = loop[0], last = loop[loop.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) return;
    return loop.slice(0, -1);
  }
  const outer = readLoop(stepId(attributes.OuterCurve));
  const holes = stepIds(attributes.InnerCurves).map(readLoop);
  if (!outer || holes.some((loop) => !loop) || profileKind === "IFCARBITRARYPROFILEDEFWITHVOIDS" && !holes.length) return { placement };
  const span = outer.reduce((max, point) => Math.max(max, Math.hypot(point[0] - outer[0][0], point[1] - outer[0][1])), 0);
  return { placement, geometry: { outer: [outer], holes: holes.filter((loop) => loop !== undefined), toleranceM: Math.max(span * 1e-10, 1e-15) } };
}
