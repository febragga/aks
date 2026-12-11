import type { IfcEntity } from "../../geogen/importers/ifc/types.ts";
import { cross, distance, magnitude, normalized, scale, subtract, transformDirection, transformPoint, vectorAxes, zero } from "./geometry.ts";
import type { Frame, Vector } from "./model.ts";

export const stepId = (value: unknown): number | undefined =>
  typeof value === "string" && /^#[1-9]\d*$/.test(value) ? Number(value.slice(1)) : undefined;
export function stepIds(value: unknown): number[] {
  return (Array.isArray(value) ? value : [value]).flatMap((entry) => stepId(entry) ?? []);
}
export const ifcClass = (record: IfcEntity | undefined) => record?.className.toUpperCase();

function tuple(values: unknown): Vector | undefined {
  if (!Array.isArray(values) || (values.length !== 2 && values.length !== 3) ||
      !values.every((value) => typeof value === "number" && Number.isFinite(value))) return;
  return [values[0], values[1], values[2] ?? 0];
}

const identity: Frame = { origin: zero, x: vectorAxes[0], y: vectorAxes[1], z: vectorAxes[2], basis: "declared" };
const compose = (parent: Frame, local: Frame): Frame => ({
  origin: transformPoint(parent, local.origin),
  x: transformDirection(parent, local.x), y: transformDirection(parent, local.y), z: transformDirection(parent, local.z),
  basis: "declared",
});

export function ifcGeometry(records: ReadonlyMap<number, IfcEntity>, lengthFactor: number | undefined, toleranceM: number) {
  const get = (id: number | undefined) => id === undefined ? undefined : records.get(id);
  const attribute = (id: number, field: string) => get(id)?.attributes[field];
  const sourcePoint = (id: number | undefined) => {
    const entity = get(id);
    return ifcClass(entity) === "IFCCARTESIANPOINT" ? tuple(entity?.attributes.Coordinates) : undefined;
  };
  function direction(id: number | undefined) {
    const entity = get(id);
    const v = ifcClass(entity) === "IFCDIRECTION" ? tuple(entity?.attributes.DirectionRatios) : undefined;
    return v && normalized(v);
  }
  function axisPlacement(id: number | undefined): Frame | undefined {
    const item = get(id);
    const type = ifcClass(item);
    if (!item || (type !== "IFCAXIS2PLACEMENT3D" && type !== "IFCAXIS2PLACEMENT2D")) return;
    const origin = sourcePoint(stepId(item.attributes.Location));
    const axis = stepId(item.attributes.Axis), ref = stepId(item.attributes.RefDirection);
    const z = axis === undefined ? vectorAxes[2] : direction(axis);
    const refDirection = ref === undefined ? vectorAxes[0] : direction(ref);
    if (!origin || !z || !refDirection) return;
    const defaultRef = ref === undefined && magnitude(cross(z, refDirection)) < 1e-8 ? vectorAxes[1] : refDirection;
    const transverse = cross(z, defaultRef);
    const y = magnitude(transverse) > 1e-8 ? normalized(transverse) : undefined;
    if (y) return { origin, x: cross(y, z), y, z, basis: "declared" };
  }
  const placements = new Map<number, Frame | undefined>();
  function placement(id: number | undefined, depth = 0): Frame | undefined {
    if (id === undefined) return identity;
    if (depth >= 64) return;
    if (placements.has(id)) return placements.get(id);
    const item = get(id);
    if (!item || ifcClass(item) !== "IFCLOCALPLACEMENT") return;
    const local = axisPlacement(stepId(item.attributes.RelativePlacement));
    const parent = placement(stepId(item.attributes.PlacementRelTo), depth + 1);
    const result = local && parent ? compose(parent, local) : undefined;
    placements.set(id, result);
    return result;
  }
  function context(id: number | null | undefined): Frame | undefined {
    for (let depth = 0; depth < 16 && id != null; depth++) {
      const item = get(id);
      if (!item) return;
      if (ifcClass(item) === "IFCGEOMETRICREPRESENTATIONCONTEXT") return axisPlacement(stepId(item.attributes.WorldCoordinateSystem));
      if (ifcClass(item) !== "IFCGEOMETRICREPRESENTATIONSUBCONTEXT") return;
      id = stepId(item.attributes.ParentContext);
      if (id === undefined) return;
    }
    return id == null ? identity : undefined;
  }
  function reference(entity: IfcEntity, sharedPlacement: number | undefined) {
    const declared = (entity.representations ?? []).filter(({ identifier }) => /^reference$/i.test(identifier));
    const candidates = declared.length ? declared : (entity.representations ?? []).filter(({ identifier }) => /^axis$/i.test(identifier));
    if (candidates.length !== 1) return;
    const rep = candidates[0];
    const placementId = entity.placement ?? sharedPlacement;
    const local = placement(placementId);
    const world = context(rep.contextId);
    if (!local || !world) return;
    return { ids: rep.itemIds, frame: compose(world, local), scope: JSON.stringify(compose(world, local)) };
  }
  function toMeters(point: Vector, frame: Frame) {
    if (lengthFactor === undefined) return;
    const result = scale(transformPoint(frame, point), lengthFactor);
    return result.every(Number.isFinite) ? result : undefined;
  }
  function vertex(id: number | undefined, frame: Frame) {
    const item = get(id);
    const isVertex = ifcClass(item) === "IFCVERTEXPOINT";
    const point = sourcePoint(isVertex ? stepId(item?.attributes.VertexGeometry) : id);
    const position = point && toMeters(point, frame);
    return position ? { position, vertexId: isVertex ? id : undefined } : undefined;
  }
  function edge(id: number, depth = 0): { start?: number; end?: number; curve?: number } | undefined {
    if (depth >= 16) return;
    const item = get(id);
    switch (ifcClass(item)) {
      case "IFCEDGE":
      case "IFCEDGECURVE":
        return { start: stepId(item?.attributes.EdgeStart), end: stepId(item?.attributes.EdgeEnd), curve: stepId(item?.attributes.EdgeGeometry) };
      case "IFCORIENTEDEDGE": {
        const baseId = stepId(item?.attributes.EdgeElement);
        const orientation = item?.attributes.Orientation;
        const base = baseId === undefined ? undefined : edge(baseId, depth + 1);
        if (!base) return;
        if (orientation === true || orientation === "T") return base;
        if (orientation === false || orientation === "F") return { start: base.end, end: base.start, curve: base.curve };
      }
    }
  }
  function curvePoints(id: number, frame: Frame) {
    if (ifcClass(get(id)) !== "IFCPOLYLINE") return;
    const ids = stepIds(attribute(id, "Points"));
    if (ids.length !== 2) return;
    const a = vertex(ids[0], frame), b = vertex(ids[1], frame);
    return a && b ? { start: a, end: b } : undefined;
  }
  function straight(id: number, frame: Frame, start: Vector, end: Vector) {
    const polyline = curvePoints(id, frame);
    if (polyline) {
      const a = polyline.start.position, b = polyline.end.position;
      return (distance(a, start) <= toleranceM && distance(b, end) <= toleranceM) ||
        (distance(b, start) <= toleranceM && distance(a, end) <= toleranceM);
    }
    if (ifcClass(get(id)) !== "IFCLINE" || lengthFactor === undefined) return false;
    const point = sourcePoint(stepId(attribute(id, "Pnt")));
    const vectorId = stepId(attribute(id, "Dir"));
    const vector = get(vectorId);
    const orientation = direction(stepId(vector?.attributes.Orientation));
    const origin = point && toMeters(point, frame);
    if (!origin || !orientation || ifcClass(vector) !== "IFCVECTOR" || typeof vector?.attributes.Magnitude !== "number" || vector.attributes.Magnitude <= 0) return false;
    const axis = transformDirection(frame, orientation);
    return [start, end].every((p) => magnitude(cross(subtract(p, origin), axis)) <= toleranceM);
  }
  function member(id: number, frame: Frame) {
    const topology = edge(id);
    if (!topology) return curvePoints(id, frame);
    const start = vertex(topology.start, frame), end = vertex(topology.end, frame);
    if (!start || !end || (ifcClass(get(id)) === "IFCEDGECURVE" && topology.curve === undefined)) return;
    if (topology.curve !== undefined && !straight(topology.curve, frame, start.position, end.position)) return;
    return { start, end };
  }
  function face(id: number, frame: Frame): Vector[][] | undefined {
    if (!["IFCFACE", "IFCFACESURFACE"].includes(ifcClass(get(id)) ?? "")) return;
    if (ifcClass(get(id)) === "IFCFACESURFACE" && ifcClass(get(stepId(attribute(id, "FaceSurface")))) !== "IFCPLANE") return;
    const ids = stepIds(attribute(id, "Bounds"));
    const outer = ids.filter((bound) => ifcClass(get(bound)) === "IFCFACEOUTERBOUND");
    if (outer.length !== 1 && ids.length !== 1) return;
    const bounds = outer.length ? [...outer, ...ids.filter((bound) => bound !== outer[0])] : ids;
    const contours: Vector[][] = [];
    for (const bound of bounds) {
      const loop = stepId(attribute(bound, "Bound"));
      if (loop === undefined || ifcClass(get(loop)) !== "IFCPOLYLOOP") return;
      const points = stepIds(attribute(loop, "Polygon")).map((point) => vertex(point, frame)?.position);
      if (points.length < 3 || !points.every((point): point is Vector => point !== undefined)) return;
      contours.push(attribute(bound, "Orientation") === false ? points.reverse() : points);
    }
    return contours;
  }
  function prism(entity: IfcEntity) {
    if (lengthFactor === undefined) return;
    const bodies = (entity.representations ?? []).filter(({ identifier }) => /^body$/i.test(identifier));
    if (bodies.length !== 1 || bodies[0].itemIds.length !== 1) return;
    const solid = get(bodies[0].itemIds[0]);
    if (!solid || ifcClass(solid) !== "IFCEXTRUDEDAREASOLID") return;
    const depth = solid.attributes.Depth;
    const extrusion = direction(stepId(solid.attributes.ExtrudedDirection));
    if (typeof depth !== "number" || !Number.isFinite(depth) || depth * lengthFactor <= toleranceM || !extrusion
      || Math.hypot(extrusion[0], extrusion[1]) > 1e-8) return;
    const local = placement(entity.placement ?? undefined);
    const world = context(bodies[0].contextId);
    const position = stepId(solid.attributes.Position);
    const sectionFrame = position ? axisPlacement(position) : identity;
    if (!local || !world || !sectionFrame) return;
    const frame = compose(compose(world, local), sectionFrame);
    const profile = get(stepId(solid.attributes.SweptArea));
    if (!profile) return;
    const profilePosition = stepId(profile.attributes.Position);
    const profileFrame = profilePosition ? axisPlacement(profilePosition) : identity;
    if (!profileFrame) return;
    const contours: Vector[][] = [];
    if (ifcClass(profile) === "IFCRECTANGLEPROFILEDEF") {
      const x = profile.attributes.XDim, y = profile.attributes.YDim;
      if (typeof x !== "number" || typeof y !== "number" || !(x > 0 && y > 0)) return;
      contours.push([[-x / 2, -y / 2, 0], [x / 2, -y / 2, 0], [x / 2, y / 2, 0], [-x / 2, y / 2, 0]]);
    } else if (/^IFCARBITRARYCLOSEDPROFILEDEF$|^IFCARBITRARYPROFILEDEFWITHVOIDS$/.test(ifcClass(profile) ?? "")) {
      for (const id of [...stepIds(profile.attributes.OuterCurve), ...stepIds(profile.attributes.InnerCurves)]) {
        const curve = get(id);
        if (!curve || ifcClass(curve) !== "IFCPOLYLINE") return;
        const points = stepIds(curve.attributes.Points).map(sourcePoint);
        if (points.length < 4 || !points.every((point): point is Vector => !!point && point[2] === 0)
          || distance(points[0], points[points.length - 1]) * lengthFactor > toleranceM) return;
        contours.push(points.slice(0, -1));
      }
    }
    if (!contours.length) return;
    const mapAt = (loop: Vector[], height: number) => loop.map((point) => {
      const [x, y] = transformPoint(profileFrame, point);
      return scale(transformPoint(frame, [x, y, height]), lengthFactor);
    });
    const height = depth * extrusion[2];
    const [outer, ...holes] = contours.map((loop) => mapAt(loop, height / 2));
    return { outer, holes, start: mapAt(contours[0], 0), end: mapAt(contours[0], height),
      frame: { ...frame, origin: outer[0] }, thicknessM: depth * lengthFactor, solid, profile };
  }
  function conditionFrame(id: number, parent: Frame): Frame | undefined {
    const local = axisPlacement(id);
    if (!local || lengthFactor === undefined) return;
    const world = compose(parent, local);
    return { ...world, origin: scale(world.origin, lengthFactor) };
  }
  const projectFrame = (frame: Frame): Frame | undefined =>
    lengthFactor === undefined ? undefined : { ...frame, origin: scale(frame.origin, lengthFactor) };
  function analysisFrame(entity: IfcEntity, sharedPlacement: number | undefined) {
    const rep = entity.representations?.find(({ identifier }) => /^(reference|axis)$/i.test(identifier));
    const world = context(rep?.contextId);
    const local = placement(sharedPlacement);
    return world && local ? projectFrame(compose(world, local)) : undefined;
  }
  return { reference, vertex, member, face, prism, direction, conditionFrame, projectFrame, analysisFrame };
}
