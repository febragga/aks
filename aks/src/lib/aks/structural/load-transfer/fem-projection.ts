import { stableHash } from "../validation/fingerprint.ts";
import type { FemLoadDescriptor, FemLoadDescriptorKind, FemMeshLoadProjectorContract } from "./contracts.ts";
import type { EvaluatedSurfaceLoad } from "./surface-loads.ts";

/**
 * Builds a mesh-independent FEM-oriented load descriptor (LTR-11) prepared for
 * consumption by the future V0.4.4 Discretization & Mesh Engine.
 *
 * Strictly separates:
 * - `descriptorValid`: geometry, intensity, and integration domain are valid in SI
 * - `projectedToMesh: false`: no finite-element mesh is fabricated in V0.4.3
 * - `incorporatedInSolver: false`: solver remains V0.5.0+
 */
export function buildFemLoadDescriptor(
  evaluated: EvaluatedSurfaceLoad,
  activeForSolver: boolean,
): FemLoadDescriptor | undefined {
  if (!evaluated.valid || !evaluated.active) return undefined;

  let kind: FemLoadDescriptorKind;
  if (evaluated.actionType === "self-weight") kind = "self-weight";
  else if (evaluated.actionType === "surface-line") kind = "line";
  else if (evaluated.actionType === "surface-point") kind = "point";
  else if (evaluated.load.action.type === "surface" && (evaluated.load.action.regionLocal || evaluated.load.action.regionM)) {
    kind = "regional-pressure";
  } else {
    kind = "pressure";
  }

  const id = "fem:load:" + stableHash(`${evaluated.surface.id}|${evaluated.load.id}|${kind}`);

  if (kind === "line") {
    const first = evaluated.clippedLineSegments?.[0];
    const last = evaluated.clippedLineSegments?.[evaluated.clippedLineSegments.length - 1];
    return {
      id,
      sourceLoadId: evaluated.load.id,
      sourceSurfaceId: evaluated.surface.id,
      caseId: evaluated.load.caseId,
      kind,
      frame: evaluated.surface.frame,
      areaBasis: evaluated.areaBasis,
      lineStartLocal: first?.startLocal,
      lineEndLocal: last?.endLocal,
      lineStartForceGlobalNPerM: first?.startForceGlobalNPerM,
      lineEndForceGlobalNPerM: last?.endForceGlobalNPerM,
      lineStartMomentGlobalNmPerM: first?.startMomentGlobalNmPerM,
      lineEndMomentGlobalNmPerM: last?.endMomentGlobalNmPerM,
      resultant: evaluated.sourceResultant,
      activeForSolver,
      readiness: {
        descriptorValid: Boolean(evaluated.clippedLineSegments?.length),
        projectedToMesh: false,
        incorporatedInSolver: false,
      },
      formulationNote: "Mesh-independent line load descriptor; future V0.4.4 projection integrates fe = ∫ Nᵀ q ds over constrained element edges.",
    };
  }

  if (kind === "point") {
    return {
      id,
      sourceLoadId: evaluated.load.id,
      sourceSurfaceId: evaluated.surface.id,
      caseId: evaluated.load.caseId,
      kind,
      frame: evaluated.surface.frame,
      areaBasis: evaluated.areaBasis,
      pointLocal: evaluated.pointLocal,
      pointForceGlobalN: evaluated.pointForceGlobalN,
      pointMomentGlobalNm: evaluated.pointMomentGlobalNm,
      resultant: evaluated.sourceResultant,
      activeForSolver,
      readiness: {
        descriptorValid: Boolean(evaluated.pointLocal),
        projectedToMesh: false,
        incorporatedInSolver: false,
      },
      formulationNote: "Mesh-independent concentrated load descriptor; future V0.4.4 projection maps pointLocal to host element shape functions N(ξ,η).",
    };
  }

  return {
    id,
    sourceLoadId: evaluated.load.id,
    sourceSurfaceId: evaluated.surface.id,
    caseId: evaluated.load.caseId,
    kind,
    frame: evaluated.surface.frame,
    areaBasis: evaluated.areaBasis,
    intensityGlobalNPerM2: evaluated.constantPressureGlobalNPerM2,
    gradientXGlobalNPerM3: evaluated.gradientXGlobalNPerM3,
    gradientYGlobalNPerM3: evaluated.gradientYGlobalNPerM3,
    referenceLocal: evaluated.variationReferenceLocal,
    gravityMS2: evaluated.gravityMS2,
    massPerAreaKgM2: evaluated.massPerAreaKgM2,
    integrationRegionLocal: evaluated.loadedPolygonWithHoles,
    integrationTrianglesLocal: evaluated.loadedTrianglesLocal,
    resultant: evaluated.sourceResultant,
    activeForSolver,
    readiness: {
      descriptorValid: evaluated.loadedTrianglesLocal.length > 0 && evaluated.loadedAreaM2 > 0,
      projectedToMesh: false,
      incorporatedInSolver: false,
    },
    formulationNote: "Mesh-independent surface load descriptor; future V0.4.4 projection integrates fe = ∫ Nᵀ p dΩ over discretized plate/shell elements.",
  };
}

/**
 * Default adapter placeholder for V0.4.4 Mesh Engine. Explicitly returns pending status
 * rather than fabricating finite-element nodal loads in V0.4.3.
 */
export const femMeshLoadProjectorContract: FemMeshLoadProjectorContract = {
  version: "v0.4.3-contract",
  formulation: "fe = integral(N^T * p dOmega)",
  projectDescriptor(descriptor) {
    return {
      status: "pending-mesh-engine-v044",
      descriptorId: descriptor.id,
    };
  },
};
