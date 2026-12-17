import { add, distance, finiteVector, lerp } from "../geometry.ts";
import { evaluateMaterial } from "../materials/engine.ts";
import type { PlanarStructuralSurface, Point2, StructuralModel, SurfaceConnection, SurfaceDomain, SurfaceSection, Vector } from "../model.ts";
import { evaluateSurfaceGeometry, locateSurfacePoint, onSurfaceSegment, surfaceDomainPoints, surfaceLoopSegments,
  surfaceSegmentsIntersect, surfaceToWorld, throughOpenings } from "./geometry.ts";

export function evaluateSurfaceSection(model: StructuralModel, section: SurfaceSection | undefined, netAreaM2?: number,
  materials = new Map(model.materials.map((material) => [material.id, material]))) {
  if (section?.family === "multilayer") {
    const layers = section.layers ?? [];
    const layersValid = layers.length > 0 && layers.every((layer) => Number.isFinite(layer.thicknessM) && layer.thicknessM > 0);
    const totalThickness = layersValid ? layers.reduce((sum, layer) => sum + layer.thicknessM, 0) : section.thicknessM;
    const validThickness = layersValid && Number.isFinite(totalThickness) && totalThickness > 0;
    let massPerArea: number | undefined = validThickness ? 0 : undefined;
    let weightPerArea: number | undefined = validThickness ? 0 : undefined;
    for (const layer of layers) {
      const mat = layer.materialId ? materials.get(layer.materialId) : undefined;
      const evalMat = mat && evaluateMaterial(mat);
      const density = evalMat?.analysis.densityKgM3;
      const unitWeight = evalMat?.analysis.unitWeightNPerM3;
      if (massPerArea !== undefined && density !== undefined && density > 0) massPerArea += layer.thicknessM * density;
      else massPerArea = undefined;
      if (weightPerArea !== undefined && unitWeight !== undefined && unitWeight > 0) weightPerArea += layer.thicknessM * unitWeight;
      else weightPerArea = undefined;
    }
    const volumeM3 = validThickness && netAreaM2 !== undefined ? netAreaM2 * totalThickness : undefined;
    return {
      material: undefined,
      validThickness,
      mechanicallyCharacterized: false,
      volumeM3,
      bendingRigidityNm: undefined,
      massPerAreaKgM2: massPerArea,
      massKg: massPerArea !== undefined && netAreaM2 !== undefined ? massPerArea * netAreaM2 : undefined,
      weightPerAreaNPerM2: weightPerArea,
    };
  }
  const h = section?.thicknessM;
  const material = section?.materialId ? materials.get(section.materialId) : undefined;
  const validThickness = h !== undefined && Number.isFinite(h) && h > 0;
  const evaluation = material && evaluateMaterial(material);
  const e = evaluation?.analysis.ePa;
  const nu = evaluation?.analysis.poisson;
  const isotropic = section?.constitutiveModel === "linear-elastic-isotropic"
    && evaluation?.readiness.linearIsotropicElastic;
  const mechanicallyCharacterized = validThickness && isotropic && e !== undefined && e > 0 && nu !== undefined
    && nu > -1 && nu < 0.5;
  const density = evaluation?.analysis.densityKgM3;
  const volumeM3 = validThickness && netAreaM2 !== undefined ? netAreaM2 * h : undefined;
  return { material, validThickness, mechanicallyCharacterized, volumeM3,
    bendingRigidityNm: mechanicallyCharacterized ? e * h ** 3 / (12 * (1 - nu ** 2)) : undefined,
    massPerAreaKgM2: validThickness && density !== undefined && density > 0 ? h * density : undefined,
    massKg: volumeM3 !== undefined && density !== undefined && density > 0 ? volumeM3 * density : undefined,
    weightPerAreaNPerM2: validThickness && evaluation?.analysis.unitWeightNPerM3 !== undefined
      ? h * evaluation.analysis.unitWeightNPerM3 : undefined,
  };
}

function segmentInLoop(domain: Extract<SurfaceDomain, { kind: "line" }>, loop: readonly Point2[], tolerance: number) {
  const { start, end } = domain;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const length = Math.hypot(dx, dy);
  if (length <= tolerance) return false;
  const ux = dx / length;
  const uy = dy / length;
  const cuts = [0, length];
  for (const [a, b] of surfaceLoopSegments(loop)) {
    if (!surfaceSegmentsIntersect(start, end, a, b, tolerance)) continue;
    const ax = a[0] - start[0], ay = a[1] - start[1];
    const bx = b[0] - start[0], by = b[1] - start[1];
    const da = ux * ay - uy * ax, db = ux * by - uy * bx;
    if (onSurfaceSegment(a, start, end, tolerance)) cuts.push(ux * ax + uy * ay);
    if (onSurfaceSegment(b, start, end, tolerance)) cuts.push(ux * bx + uy * by);
    if (da * db < 0) {
      const t = da / (da - db);
      cuts.push(Math.max(0, Math.min(length, ux * (ax + t * (bx - ax)) + uy * (ay + t * (by - ay)))));
    }
  }
  cuts.sort((a, b) => a - b);
  return cuts.slice(1).every((end, i) => {
    const mid = (end + cuts[i]) / 2;
    return locateSurfacePoint([start[0] + ux * mid, start[1] + uy * mid], loop, tolerance) !== "outside";
  });
}

export function checkSurfaceDomain(surface: PlanarStructuralSurface, domain: SurfaceDomain, tolerance: number) {
  const points = surfaceDomainPoints(domain);
  if (points.some((p) => p.some((value) => !Number.isFinite(value)) ||
    locateSurfacePoint(p, surface.outer, tolerance) === "outside")) return "outside";
  if (domain.kind === "line" && !segmentInLoop(domain, surface.outer, tolerance)) return "outside";
  for (const { loop } of throughOpenings(surface)) {
    if (points.some((p) => locateSurfacePoint(p, loop, tolerance) !== "outside")) return "opening";
    if (domain.kind === "line" && surfaceLoopSegments(loop).some(([a, b]) =>
      surfaceSegmentsIntersect(domain.start, domain.end, a, b, tolerance))) return "opening";
  }
}

export function surfaceModelIndex(model: StructuralModel) {
  return {
    nodes: new Map(model.nodes.map((node) => [node.id, node])),
    members: new Map(model.members.map((member) => [member.id, member])),
    surfaces: new Map(model.surfaces.map((surface) => [surface.id, surface])),
    sections: new Map((model.surfaceSections ?? []).map((section) => [section.id, section])),
    materials: new Map(model.materials.map((material) => [material.id, material])),
  };
}

type SurfaceIndex = ReturnType<typeof surfaceModelIndex>;
export type SurfaceInterfaceIssue = "orphan" | "domain" | "opening" | "mismatch" | "continuity" | "boundary";

export function evaluateSurfaceConnection(surface: PlanarStructuralSurface, connection: SurfaceConnection,
  model: SurfaceIndex, tolerance: number): SurfaceInterfaceIssue | undefined {
  const { target, domain, eccentricityM, targetDomain, memberInterval } = connection;
  const invalid = checkSurfaceDomain(surface, domain, tolerance);
  if (invalid) return invalid === "opening" ? "opening" : "domain";
  if (eccentricityM && !finiteVector(eccentricityM)) return "mismatch";
  const points = surfaceDomainPoints(domain).map((p) => surfaceToWorld(surface.frame, p));
  let targetPoints: readonly Vector[];
  switch (target.kind) {
    case "node": {
      const node = model.nodes.get(target.id);
      if (!node) return "orphan";
      if (domain.kind !== "point" || targetDomain || memberInterval) return "mismatch";
      targetPoints = [node.position];
      break;
    }
    case "member": {
      const member = model.members.get(target.id);
      if (!member) return "orphan";
      const start = model.nodes.get(member.startNodeId);
      const end = model.nodes.get(member.endNodeId);
      if (!start || !end) return "orphan";
      if (domain.kind !== "line" || targetDomain || member.unresolvedEndOffsets) return "mismatch";
      const [a, b] = memberInterval ?? [0, 1];
      if (![a, b].every((t) => Number.isFinite(t) && t >= 0 && t <= 1) || a === b) return "mismatch";
      targetPoints = [lerp(start.position, end.position, a), lerp(start.position, end.position, b)];
      break;
    }
    case "surface": {
      const other = model.surfaces.get(target.id);
      if (!other || other.type !== "planar" || other.id === surface.id) return "orphan";
      if (!targetDomain || targetDomain.kind !== domain.kind || memberInterval) return "mismatch";
      const invalidTarget = checkSurfaceDomain(other, targetDomain, tolerance);
      if (invalidTarget) return invalidTarget === "opening" ? "opening" : "domain";
      targetPoints = surfaceDomainPoints(targetDomain).map((p) => surfaceToWorld(other.frame, p));
      break;
    }
  }
  if (points.some((p, i) => !(distance(eccentricityM ? add(p, eccentricityM) : p, targetPoints[i]) <= tolerance)))
    return "mismatch";
  if (connection.continuity === "undefined" || connection.continuity === "contact") return "continuity";
  if (connection.continuity !== "rigid" && !Object.keys(connection.conditions ?? {}).length) return "continuity";
  if (Object.values(connection.conditions ?? {}).some((condition) => condition?.type === "unknown"
    || (condition?.type === "spring" && (!Number.isFinite(condition.stiffness) || condition.stiffness <= 0)))) return "continuity";
}

export function evaluateSurfaceBoundary(surface: PlanarStructuralSurface, boundary: PlanarStructuralSurface["boundaries"][number],
  tolerance: number): SurfaceInterfaceIssue | undefined {
  const { kind, domain, conditions } = boundary;
  const invalid = checkSurfaceDomain(surface, domain, tolerance);
  if (invalid) return invalid === "opening" ? "opening" : "domain";
  if ((kind === "point-support") !== (domain.kind === "point")) return "boundary";
  if (kind === "edge-restraint" || kind === "free-edge") {
    const points = surfaceDomainPoints(domain);
    if (!surfaceLoopSegments(surface.outer).some(([a, b]) => points.every((p) => onSurfaceSegment(p, a, b, tolerance))))
      return "boundary";
  }
  const constrained = Object.entries(conditions).filter(([, value]) => value?.type !== "free");
  if ((kind === "free-edge") !== (constrained.length === 0)) return "boundary";
  if (constrained.some(([dof, condition]) => condition?.type !== "fixed" || (boundary.frame === "surface-local"
    && ((surface.behavior === "membrane" && dof !== "tx" && dof !== "ty")
      || (surface.behavior === "plate" && !["tz", "rx", "ry"].includes(dof)))))) return "boundary";
}

export function evaluateSurfaceCapabilities(surface: PlanarStructuralSurface, model: StructuralModel, tolerance: number,
  index = surfaceModelIndex(model)) {
  const geometry = evaluateSurfaceGeometry(surface, tolerance);
  const section = evaluateSurfaceSection(model, surface.sectionId ? index.sections.get(surface.sectionId) : undefined,
    geometry.properties?.netAreaM2, index.materials);
  const referenceValid = surface.reference.kind !== "custom" || Number.isFinite(surface.reference.offsetM);
  const connectionsValid = surface.connections.every((item) => item.confirmation === "confirmed"
    && !evaluateSurfaceConnection(surface, item, index, tolerance));
  const boundariesValid = surface.boundaries.every((item) => !evaluateSurfaceBoundary(surface, item, tolerance));
  const confirmed = surface.confirmation === "confirmed" && surface.openings.every(
    (item) => item.kind === "through" && item.confirmation === "confirmed");
  return { representable: true, editable: true, geometry, section, referenceValid, connectionsValid, boundariesValid,
    ready: !!geometry.properties && section.mechanicallyCharacterized && referenceValid && connectionsValid
      && boundariesValid && confirmed && surface.behavior !== "unspecified",
    formulationSupported: false, discretizable: false, calculable: false,
  } as const;
}
