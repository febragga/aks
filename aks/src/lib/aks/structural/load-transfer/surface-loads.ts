import { add, magnitude, scale } from "../geometry.ts";
import { toGlobal, validLoadFrame, zeroVector } from "../loads/coordinates.ts";
import { lineResultant, pointResultant, sumResultants, type Resultant } from "../loads/resultants.ts";
import { evaluateMaterial } from "../materials/engine.ts";
import type {
  Frame,
  PlanarStructuralSurface,
  Point2,
  StructuralLoad,
  StructuralMaterial,
  StructuralModel,
  SurfaceAreaBasis,
  SurfaceSection,
  Vector,
} from "../model.ts";
import {
  evaluateSurfaceGeometry,
  locateSurfacePoint,
  orientSurfaceLoop,
  surfaceToLocal,
  surfaceToWorld,
  throughOpenings,
} from "../surfaces/geometry.ts";
import type { LoadTransferDiagnostic, PolygonWithHoles2D, Triangle2D } from "./contracts.ts";
import {
  clipSegmentToSurfaceDomain,
  dist2,
  integratePressureOverTriangles,
  intersectTriangleSets,
  isSimplePolygon,
  triangulatePolygon,
} from "./polygon2d.ts";
import { scaleAwareGeometricTolerance, type LoadTransferTolerancePolicy } from "./tolerances.ts";

export interface EvaluatedSurfaceLoad {
  readonly load: StructuralLoad;
  readonly surface: PlanarStructuralSurface;
  readonly actionType: "surface" | "surface-line" | "surface-point" | "self-weight";
  readonly active: boolean;
  readonly valid: boolean;
  readonly areaBasis: SurfaceAreaBasis;
  readonly surfaceGrossAreaM2: number;
  readonly surfaceNetAreaM2: number;
  readonly surfaceTrianglesLocal: readonly Triangle2D[];
  readonly loadedAreaM2: number;
  readonly loadedCentroidLocal?: Point2;
  readonly loadedCentroidGlobal?: Vector;
  readonly loadedRegionLocal?: readonly Point2[];
  readonly loadedPolygonWithHoles?: PolygonWithHoles2D;
  readonly loadedTrianglesLocal: readonly Triangle2D[];
  readonly evalPressureGlobal?: (local: Point2) => Vector;
  readonly constantPressureGlobalNPerM2?: Vector;
  readonly gradientXGlobalNPerM3?: Vector;
  readonly gradientYGlobalNPerM3?: Vector;
  readonly variationReferenceLocal?: Point2;
  readonly massPerAreaKgM2?: number;
  readonly gravityMS2?: Vector;
  readonly clippedLineSegments?: readonly {
    readonly t0: number;
    readonly t1: number;
    readonly startLocal: Point2;
    readonly endLocal: Point2;
    readonly startGlobal: Vector;
    readonly endGlobal: Vector;
    readonly startForceGlobalNPerM: Vector;
    readonly endForceGlobalNPerM: Vector;
    readonly startMomentGlobalNmPerM: Vector;
    readonly endMomentGlobalNmPerM: Vector;
    readonly resultant: Resultant;
  }[];
  readonly pointLocal?: Point2;
  readonly pointGlobal?: Vector;
  readonly pointForceGlobalN?: Vector;
  readonly pointMomentGlobalNm?: Vector;
  readonly sourceResultant: Resultant;
  readonly diagnostics: readonly LoadTransferDiagnostic[];
}

const zeroResultant: Resultant = { forceN: zeroVector, momentNm: zeroVector };

export function surfaceLoadsForModel(
  model: StructuralModel,
): readonly { readonly load: StructuralLoad; readonly surface: PlanarStructuralSurface }[] {
  const surfacesById = new Map<string, PlanarStructuralSurface>();
  const planarSurfaces: PlanarStructuralSurface[] = [];
  for (const surface of model.surfaces) {
    if (surface.type === "planar") {
      surfacesById.set(surface.id, surface);
      planarSurfaces.push(surface);
    }
  }
  const pairs: { load: StructuralLoad; surface: PlanarStructuralSurface }[] = [];
  for (const load of model.loads) {
    if (load.target.kind === "surface") {
      const surface = surfacesById.get(load.target.id);
      if (surface) pairs.push({ load, surface });
    } else if (load.target.kind === "model" && load.target.id === model.id && load.action.type === "self-weight") {
      const scope = load.action.scope;
      if (!scope) continue;
      if (scope.mode === "all-surfaces" || scope.mode === "all-structural") {
        for (const surface of planarSurfaces) pairs.push({ load, surface });
      } else if (scope.mode === "surfaces") {
        const seen = new Set<string>();
        for (const id of scope.surfaceIds) {
          if (seen.has(id)) continue;
          seen.add(id);
          const surface = surfacesById.get(id);
          if (surface) pairs.push({ load, surface });
        }
      }
    }
  }
  return pairs;
}

function resolveLoadFrame(
  loadFrame: StructuralLoad["frame"],
  surfaceFrame: Frame,
): Frame | "global" | undefined {
  if (loadFrame === "global") return "global";
  if (loadFrame === "local") return validLoadFrame(surfaceFrame) ? surfaceFrame : undefined;
  return validLoadFrame(loadFrame) ? loadFrame : undefined;
}

function vectorToGlobal(vec: Vector | undefined, frame: Frame | "global"): Vector {
  if (!vec) return zeroVector;
  return frame === "global" ? vec : toGlobal(frame, vec);
}

function finiteVec(v: Vector | undefined): boolean {
  return !v || (v.length === 3 && v.every(Number.isFinite));
}

function evaluateSurfaceSelfWeightMassPerArea(
  section: SurfaceSection | undefined,
  materialsById: ReadonlyMap<string, StructuralMaterial>,
  surfaceId: string,
  loadId: string,
  diagnostics: LoadTransferDiagnostic[],
): { readonly massPerAreaKgM2?: number; readonly valid: boolean } {
  if (!section) {
    diagnostics.push({
      code: "ltr-self-weight-missing-section",
      severity: "error",
      surfaceId,
      loadId,
      message: "Surface has no assigned surface section for self-weight calculation.",
    });
    return { valid: false };
  }

  if (section.family === "multilayer") {
    const layers = section.layers ?? [];
    if (!layers.length) {
      diagnostics.push({
        code: "ltr-self-weight-invalid-layer",
        severity: "error",
        surfaceId,
        loadId,
        message: "Multilayer surface section contains no layers.",
      });
      return { valid: false };
    }
    let totalMassPerArea = 0;
    for (const layer of layers) {
      if (!Number.isFinite(layer.thicknessM) || layer.thicknessM <= 0) {
        diagnostics.push({
          code: "ltr-self-weight-invalid-layer",
          severity: "error",
          surfaceId,
          loadId,
          message: `Layer '${layer.label}' has non-positive or non-finite thickness.`,
          metrics: { layerId: layer.id, thicknessM: layer.thicknessM },
        });
        return { valid: false };
      }
      const mat = layer.materialId ? materialsById.get(layer.materialId) : undefined;
      if (!mat) {
        diagnostics.push({
          code: "ltr-self-weight-missing-material",
          severity: "error",
          surfaceId,
          loadId,
          message: `Layer '${layer.label}' has no assigned material.`,
          metrics: { layerId: layer.id },
        });
        return { valid: false };
      }
      const density = evaluateMaterial(mat).analysis.densityKgM3;
      if (density === undefined || !Number.isFinite(density) || density <= 0) {
        diagnostics.push({
          code: "ltr-self-weight-invalid-density",
          severity: "error",
          surfaceId,
          loadId,
          message: `Material '${mat.label}' on layer '${layer.label}' has missing or invalid density.`,
          metrics: { layerId: layer.id, materialId: mat.id },
        });
        return { valid: false };
      }
      totalMassPerArea += density * layer.thicknessM;
    }
    return { massPerAreaKgM2: totalMassPerArea, valid: true };
  }

  if (!Number.isFinite(section.thicknessM) || section.thicknessM <= 0) {
    diagnostics.push({
      code: "ltr-self-weight-invalid-thickness",
      severity: "error",
      surfaceId,
      loadId,
      message: "Surface section thickness must be finite and strictly positive.",
      metrics: { thicknessM: section.thicknessM },
    });
    return { valid: false };
  }

  const mat = section.materialId ? materialsById.get(section.materialId) : undefined;
  if (!mat) {
    diagnostics.push({
      code: "ltr-self-weight-missing-material",
      severity: "error",
      surfaceId,
      loadId,
      message: "Surface section has no assigned material for self-weight calculation.",
    });
    return { valid: false };
  }

  const density = evaluateMaterial(mat).analysis.densityKgM3;
  if (density === undefined || !Number.isFinite(density) || density <= 0) {
    diagnostics.push({
      code: "ltr-self-weight-invalid-density",
      severity: "error",
      surfaceId,
      loadId,
      message: `Material '${mat.label}' has missing or non-positive mass density.`,
      metrics: { materialId: mat.id },
    });
    return { valid: false };
  }

  return { massPerAreaKgM2: density * section.thicknessM, valid: true };
}

export function evaluateSurfaceLoad(
  load: StructuralLoad,
  surface: PlanarStructuralSurface,
  model: StructuralModel,
  policy: LoadTransferTolerancePolicy,
  referenceOrigin: Vector,
  indices: {
    readonly casesById: ReadonlyMap<string, unknown>;
    readonly sectionsById: ReadonlyMap<string, SurfaceSection>;
    readonly materialsById: ReadonlyMap<string, StructuralMaterial>;
    readonly surfaceTrianglesCache?: Map<string, readonly Triangle2D[]>;
  },
): EvaluatedSurfaceLoad {
  const diagnostics: LoadTransferDiagnostic[] = [];
  const active = load.active !== false;
  const actionType = load.action.type === "surface" || load.action.type === "surface-line"
    || load.action.type === "surface-point" || load.action.type === "self-weight"
    ? load.action.type
    : "surface";

  const makeInvalid = (areaBasis: SurfaceAreaBasis = "actual-surface", gross = 0, net = 0, surfTris: readonly Triangle2D[] = []): EvaluatedSurfaceLoad => ({
    load,
    surface,
    actionType,
    active,
    valid: false,
    areaBasis,
    surfaceGrossAreaM2: gross,
    surfaceNetAreaM2: net,
    surfaceTrianglesLocal: surfTris,
    loadedAreaM2: 0,
    loadedTrianglesLocal: [],
    sourceResultant: zeroResultant,
    diagnostics,
  });

  if (!active) {
    diagnostics.push({
      code: "ltr-inactive-load",
      severity: "info",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Surface load is marked inactive and excluded from transfer.",
    });
    return makeInvalid();
  }

  if (load.caseId && !indices.casesById.has(load.caseId)) {
    diagnostics.push({
      code: "ltr-invalid-load-case",
      severity: "error",
      surfaceId: surface.id,
      loadId: load.id,
      message: `Load references unknown load case '${load.caseId}'.`,
    });
    return makeInvalid();
  }

  if (load.declared && Object.values(load.declared).some((v) => v.siValue === undefined)) {
    diagnostics.push({
      code: "ltr-unsupported-ifc-surface-load",
      severity: "error",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Imported surface load has missing SI unit conversion and cannot be evaluated.",
    });
    return makeInvalid();
  }

  const geom = evaluateSurfaceGeometry(surface, policy.geometricAbsoluteM);
  if (!geom.properties || geom.issues.length > 0) {
    diagnostics.push({
      code: "ltr-invalid-surface",
      severity: "error",
      surfaceId: surface.id,
      loadId: load.id,
      message: `Analytical surface '${surface.label}' has geometry issues: ${geom.issues.join(", ")}.`,
    });
    return makeInvalid();
  }

  if (surface.confirmation !== "confirmed") {
    diagnostics.push({
      code: "ltr-unconfirmed-surface",
      severity: "warning",
      surfaceId: surface.id,
      loadId: load.id,
      message: `Analytical surface '${surface.label}' is proposed (unconfirmed). Confirm geometry before relying on transfer.`,
    });
  }

  const charLen = Math.max(geom.properties.dimensionsM[0], geom.properties.dimensionsM[1], 1);
  const tol = scaleAwareGeometricTolerance(policy, charLen);
  const holes = throughOpenings(surface).map((o) => o.loop);

  let surfaceTriangles = indices.surfaceTrianglesCache?.get(surface.id);
  if (!surfaceTriangles) {
    surfaceTriangles = triangulatePolygon(surface.outer, holes, tol);
    indices.surfaceTrianglesCache?.set(surface.id, surfaceTriangles);
  }

  const resolvedFrame = resolveLoadFrame(load.frame, surface.frame);
  if (!resolvedFrame) {
    diagnostics.push({
      code: "ltr-invalid-load-frame",
      severity: "error",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Load coordinate frame is invalid or non-orthonormal.",
    });
    return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
  }

  const action = load.action;

  // ── 1. Surface Self-Weight (LTR-06) ───────────────────────────────────────
  if (action.type === "self-weight") {
    if (load.frame !== "global") {
      diagnostics.push({
        code: "ltr-invalid-load-frame",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Self-weight must be declared in global coordinates along the project gravity vector.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }
    const factor = action.factor ?? 1;
    if (!finiteVec(action.accelerationMS2) || magnitude(action.accelerationMS2) <= 0 || !Number.isFinite(factor)) {
      diagnostics.push({
        code: "ltr-self-weight-invalid-gravity",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Gravity acceleration vector must be finite and non-zero.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const section = surface.sectionId ? indices.sectionsById.get(surface.sectionId) : undefined;
    const sw = evaluateSurfaceSelfWeightMassPerArea(section, indices.materialsById, surface.id, load.id, diagnostics);
    if (!sw.valid || sw.massPerAreaKgM2 === undefined) {
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    // q = factor * ρ * t * g_vec (acts strictly along project gravity vector, not surface normal!)
    const pressureGlobal = scale(action.accelerationMS2, sw.massPerAreaKgM2 * factor);
    const evalPressureGlobal = () => pressureGlobal;
    const integrated = integratePressureOverTriangles(surfaceTriangles, surface.frame, evalPressureGlobal, referenceOrigin);

    return {
      load,
      surface,
      actionType: "self-weight",
      active: true,
      valid: true,
      areaBasis: "actual-surface",
      surfaceGrossAreaM2: geom.properties.grossAreaM2,
      surfaceNetAreaM2: geom.properties.netAreaM2,
      surfaceTrianglesLocal: surfaceTriangles,
      loadedAreaM2: integrated.areaM2,
      loadedCentroidLocal: integrated.centroidLocal,
      loadedCentroidGlobal: integrated.centroidGlobal,
      loadedRegionLocal: surface.outer,
      loadedPolygonWithHoles: { outer: surface.outer, holes },
      loadedTrianglesLocal: surfaceTriangles,
      evalPressureGlobal,
      constantPressureGlobalNPerM2: pressureGlobal,
      massPerAreaKgM2: sw.massPerAreaKgM2,
      gravityMS2: action.accelerationMS2,
      sourceResultant: integrated.resultant,
      diagnostics,
    };
  }

  // ── 2. Uniform, Regional, and Variable Surface Loads (LTR-02, LTR-03) ─────
  if (action.type === "surface") {
    if (!finiteVec(action.pressurePa)) {
      diagnostics.push({
        code: "ltr-invalid-load-magnitude",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Surface pressure vector contains non-finite values.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    if (action.variation?.kind === "unsupported") {
      diagnostics.push({
        code: "ltr-unsupported-variation",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: action.variation.description
          ? `Unsupported surface load variation: ${action.variation.description}.`
          : "Unsupported non-linear surface load variation.",
      });
      return makeInvalid(action.areaBasis ?? "actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    if (action.variation?.kind === "linear") {
      if (
        !action.variation.referenceLocal.every(Number.isFinite)
        || !finiteVec(action.variation.gradientXPaPerM)
        || !finiteVec(action.variation.gradientYPaPerM)
      ) {
        diagnostics.push({
          code: "ltr-invalid-load-magnitude",
          severity: "error",
          surfaceId: surface.id,
          loadId: load.id,
          message: "Linear surface load variation parameters must be finite.",
        });
        return makeInvalid(action.areaBasis ?? "actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
      }
    }

    // Inclined surface area basis check (LTR-02: never silently reinterpret!)
    const cosInclination = Math.abs(surface.frame.z[2]);
    const isInclined = Math.abs(1 - cosInclination) > policy.angleRad;
    const areaBasis: SurfaceAreaBasis = action.areaBasis ?? "actual-surface";
    if (isInclined && !action.areaBasis) {
      diagnostics.push({
        code: "ltr-inclined-area-basis-missing",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Load on inclined surface must explicitly declare areaBasis ('actual-surface' or 'projected-horizontal').",
        metrics: { inclinationDeg: Number((geom.properties.inclinationRad * 180 / Math.PI).toFixed(4)) },
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    let areaScale = 1;
    if (areaBasis === "projected-horizontal") {
      if (cosInclination <= policy.angleRad) {
        diagnostics.push({
          code: "ltr-vertical-projected-area-zero",
          severity: "error",
          surfaceId: surface.id,
          loadId: load.id,
          message: "Horizontally projected area basis yields zero effective area on a vertical surface.",
          metrics: { cosInclination },
        });
        return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
      }
      areaScale = cosInclination;
    }

    // Resolve optional loading region (regionLocal or legacy 3D regionM projected to surface-local)
    let loadedTriangles = surfaceTriangles;
    let loadedRegionLocal: readonly Point2[] = surface.outer;

    let rawRegionLocal: readonly Point2[] | undefined = action.regionLocal;
    if (!rawRegionLocal && action.regionM && action.regionM.length > 0) {
      const projected: Point2[] = [];
      for (const pt3 of action.regionM) {
        if (!finiteVec(pt3)) {
          diagnostics.push({
            code: "ltr-invalid-region",
            severity: "error",
            surfaceId: surface.id,
            loadId: load.id,
            message: "Regional load polygon contains non-finite 3D coordinates.",
          });
          return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
        }
        const loc = surfaceToLocal(surface.frame, pt3);
        if (Math.abs(loc[2]) > tol * 10) {
          diagnostics.push({
            code: "ltr-invalid-region",
            severity: "error",
            surfaceId: surface.id,
            loadId: load.id,
            message: "Regional load 3D polygon is not coplanar with its host surface.",
            metrics: { maxDeviationM: Math.abs(loc[2]) },
          });
          return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
        }
        projected.push([loc[0], loc[1]]);
      }
      rawRegionLocal = projected;
    }

    if (rawRegionLocal) {
      if (!isSimplePolygon(rawRegionLocal, tol)) {
        diagnostics.push({
          code: "ltr-invalid-region",
          severity: "error",
          surfaceId: surface.id,
          loadId: load.id,
          message: "Regional loading polygon is malformed, degenerate, or self-intersecting.",
        });
        return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
      }
      const orientedRegion = orientSurfaceLoop(rawRegionLocal, true);
      const regionTris = triangulatePolygon(orientedRegion, [], tol);
      loadedTriangles = intersectTriangleSets(surfaceTriangles, regionTris, tol);
      loadedRegionLocal = orientedRegion;

      if (!loadedTriangles.length) {
        // Check if region overlapped outer surface but was completely removed by openings
        const outerOnlyTris = triangulatePolygon(surface.outer, [], tol);
        const insideOuter = intersectTriangleSets(outerOnlyTris, regionTris, tol);
        diagnostics.push({
          code: insideOuter.length ? "ltr-region-fully-clipped-by-opening" : "ltr-region-outside-surface",
          severity: "error",
          surfaceId: surface.id,
          loadId: load.id,
          message: insideOuter.length
            ? "Regional loading polygon lies entirely inside confirmed analytical openings."
            : "Regional loading polygon lies completely outside the host analytical surface.",
        });
        return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
      }
    }

    const basePressureGlobal = scale(vectorToGlobal(action.pressurePa, resolvedFrame), areaScale);
    const gradXGlobal = action.variation?.kind === "linear"
      ? scale(vectorToGlobal(action.variation.gradientXPaPerM, resolvedFrame), areaScale)
      : undefined;
    const gradYGlobal = action.variation?.kind === "linear"
      ? scale(vectorToGlobal(action.variation.gradientYPaPerM, resolvedFrame), areaScale)
      : undefined;
    const refLocal = action.variation?.kind === "linear" ? action.variation.referenceLocal : undefined;

    const evalPressureGlobal = (local: Point2): Vector => {
      if (!gradXGlobal || !gradYGlobal || !refLocal) return basePressureGlobal;
      const du = local[0] - refLocal[0];
      const dv = local[1] - refLocal[1];
      return add(add(basePressureGlobal, scale(gradXGlobal, du)), scale(gradYGlobal, dv));
    };

    const integrated = integratePressureOverTriangles(loadedTriangles, surface.frame, evalPressureGlobal, referenceOrigin);
    if (integrated.areaM2 <= policy.areaAbsoluteM2) {
      diagnostics.push({
        code: "ltr-region-outside-surface",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Effective loaded area is zero after clipping to the valid surface domain.",
      });
      return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const hasNonZeroLoad = magnitude(basePressureGlobal) > policy.minForceMagnitudeN
      || (gradXGlobal !== undefined && magnitude(gradXGlobal) > policy.minForceMagnitudeN)
      || (gradYGlobal !== undefined && magnitude(gradYGlobal) > policy.minForceMagnitudeN);
    if (!hasNonZeroLoad) {
      diagnostics.push({
        code: "ltr-invalid-load-magnitude",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Surface pressure intensity is identically zero.",
      });
      return makeInvalid(areaBasis, geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    return {
      load,
      surface,
      actionType: "surface",
      active: true,
      valid: true,
      areaBasis,
      surfaceGrossAreaM2: geom.properties.grossAreaM2,
      surfaceNetAreaM2: geom.properties.netAreaM2,
      surfaceTrianglesLocal: surfaceTriangles,
      loadedAreaM2: integrated.areaM2,
      loadedCentroidLocal: integrated.centroidLocal,
      loadedCentroidGlobal: integrated.centroidGlobal,
      loadedRegionLocal,
      loadedPolygonWithHoles: { outer: loadedRegionLocal, holes },
      loadedTrianglesLocal: loadedTriangles,
      evalPressureGlobal,
      constantPressureGlobalNPerM2: basePressureGlobal,
      gradientXGlobalNPerM3: gradXGlobal,
      gradientYGlobalNPerM3: gradYGlobal,
      variationReferenceLocal: refLocal,
      sourceResultant: integrated.resultant,
      diagnostics,
    };
  }

  // ── 3. Surface Line Loads (LTR-04) ────────────────────────────────────────
  if (action.type === "surface-line") {
    if (
      !action.startLocal.every(Number.isFinite)
      || !action.endLocal.every(Number.isFinite)
      || dist2(action.startLocal, action.endLocal) <= tol
    ) {
      diagnostics.push({
        code: "ltr-invalid-line-path",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Surface line load path is degenerate or contains non-finite coordinates.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }
    if (
      !finiteVec(action.forceNPerM)
      || !finiteVec(action.endForceNPerM)
      || !finiteVec(action.momentNmPerM)
      || !finiteVec(action.endMomentNmPerM)
    ) {
      diagnostics.push({
        code: "ltr-invalid-load-magnitude",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Surface line load vector contains non-finite values.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const q0Global = vectorToGlobal(action.forceNPerM, resolvedFrame);
    const q1Global = vectorToGlobal(action.endForceNPerM ?? action.forceNPerM, resolvedFrame);
    const m0Global = vectorToGlobal(action.momentNmPerM, resolvedFrame);
    const m1Global = vectorToGlobal(action.endMomentNmPerM ?? action.momentNmPerM, resolvedFrame);
    if (
      magnitude(q0Global) <= policy.minForceMagnitudeN
      && magnitude(q1Global) <= policy.minForceMagnitudeN
      && magnitude(m0Global) <= policy.minForceMagnitudeN
      && magnitude(m1Global) <= policy.minForceMagnitudeN
    ) {
      diagnostics.push({
        code: "ltr-invalid-load-magnitude",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Surface line load intensity is identically zero.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const intervals = clipSegmentToSurfaceDomain(action.startLocal, action.endLocal, surface.outer, holes, tol);
    if (!intervals.length) {
      diagnostics.push({
        code: "ltr-line-outside-surface",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Surface line load lies entirely outside the valid net surface domain.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const lerp2 = (a: Point2, b: Point2, t: number): Point2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const lerp3 = (a: Vector, b: Vector, t: number): Vector => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];

    const clippedLineSegments = [];
    const resultantTerms: [Resultant, number][] = [];
    for (const [t0, t1] of intervals) {
      const sLoc = lerp2(action.startLocal, action.endLocal, t0);
      const eLoc = lerp2(action.startLocal, action.endLocal, t1);
      const sGlob = surfaceToWorld(surface.frame, sLoc);
      const eGlob = surfaceToWorld(surface.frame, eLoc);
      const segVec: Vector = [eGlob[0] - sGlob[0], eGlob[1] - sGlob[1], eGlob[2] - sGlob[2]];
      const segLen = magnitude(segVec);
      if (segLen <= tol) continue;
      const segAxis = scale(segVec, 1 / segLen);
      const sf = lerp3(q0Global, q1Global, t0);
      const ef = lerp3(q0Global, q1Global, t1);
      const sm = lerp3(m0Global, m1Global, t0);
      const em = lerp3(m0Global, m1Global, t1);
      const res = lineResultant(sGlob, segAxis, segLen, sf, ef, sm, em, referenceOrigin);
      if (!res) continue;
      resultantTerms.push([res, 1]);
      clippedLineSegments.push({
        t0,
        t1,
        startLocal: sLoc,
        endLocal: eLoc,
        startGlobal: sGlob,
        endGlobal: eGlob,
        startForceGlobalNPerM: sf,
        endForceGlobalNPerM: ef,
        startMomentGlobalNmPerM: sm,
        endMomentGlobalNmPerM: em,
        resultant: res,
      });
    }

    const sourceResultant = sumResultants(resultantTerms) ?? zeroResultant;
    return {
      load,
      surface,
      actionType: "surface-line",
      active: true,
      valid: clippedLineSegments.length > 0,
      areaBasis: "actual-surface",
      surfaceGrossAreaM2: geom.properties.grossAreaM2,
      surfaceNetAreaM2: geom.properties.netAreaM2,
      surfaceTrianglesLocal: surfaceTriangles,
      loadedAreaM2: 0,
      loadedTrianglesLocal: [],
      clippedLineSegments,
      sourceResultant,
      diagnostics,
    };
  }

  // ── 4. Concentrated Surface Loads (LTR-05) ────────────────────────────────
  if (action.type === "surface-point") {
    if (!action.pointLocal.every(Number.isFinite)) {
      diagnostics.push({
        code: "ltr-point-outside-surface",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Concentrated load coordinates are non-finite.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }
    if (!finiteVec(action.forceN) || !finiteVec(action.momentNm)) {
      diagnostics.push({
        code: "ltr-invalid-load-magnitude",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Concentrated surface load force/moment vector contains non-finite values.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const forceGlobal = vectorToGlobal(action.forceN, resolvedFrame);
    const momentGlobal = vectorToGlobal(action.momentNm, resolvedFrame);
    if (magnitude(forceGlobal) <= policy.minForceMagnitudeN && magnitude(momentGlobal) <= policy.minForceMagnitudeN) {
      diagnostics.push({
        code: "ltr-invalid-load-magnitude",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Concentrated surface load has zero force and zero moment.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    if (locateSurfacePoint(action.pointLocal, surface.outer, tol) === "outside") {
      diagnostics.push({
        code: "ltr-point-outside-surface",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Concentrated surface load lies outside the analytical surface boundary.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    if (holes.some((hole) => locateSurfacePoint(action.pointLocal, hole, tol) === "inside")) {
      diagnostics.push({
        code: "ltr-point-inside-opening",
        severity: "error",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Concentrated surface load lies inside a confirmed analytical opening.",
      });
      return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
    }

    const pointGlobal = surfaceToWorld(surface.frame, action.pointLocal);
    const sourceResultant = pointResultant(pointGlobal, forceGlobal, momentGlobal, referenceOrigin) ?? zeroResultant;
    return {
      load,
      surface,
      actionType: "surface-point",
      active: true,
      valid: true,
      areaBasis: "actual-surface",
      surfaceGrossAreaM2: geom.properties.grossAreaM2,
      surfaceNetAreaM2: geom.properties.netAreaM2,
      surfaceTrianglesLocal: surfaceTriangles,
      loadedAreaM2: 0,
      loadedCentroidLocal: action.pointLocal,
      loadedCentroidGlobal: pointGlobal,
      loadedTrianglesLocal: [],
      pointLocal: action.pointLocal,
      pointGlobal,
      pointForceGlobalN: forceGlobal,
      pointMomentGlobalNm: momentGlobal,
      sourceResultant,
      diagnostics,
    };
  }

  diagnostics.push({
    code: "ltr-unsupported-ifc-surface-load",
    severity: "error",
    surfaceId: surface.id,
    loadId: load.id,
    message: `Action type '${action.type}' is not supported on analytical surfaces.`,
  });
  return makeInvalid("actual-surface", geom.properties.grossAreaM2, geom.properties.netAreaM2, surfaceTriangles);
}
