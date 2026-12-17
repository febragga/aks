import { add } from "../geometry.ts";
import { zeroVector } from "../loads/coordinates.ts";
import type {
  PlanarStructuralSurface,
  StructuralLoad,
  StructuralModel,
  StructuralProject,
  Vector,
} from "../model.ts";
import { surfaceModelIndex } from "../surfaces/engine.ts";
import { computeModelFingerprint } from "../validation/fingerprint.ts";
import { verifyLoadConservation } from "./conservation.ts";
import type {
  EquivalentMemberLoad,
  FemLoadDescriptor,
  LoadTransferDiagnostic,
  LoadTransferOptions,
  LoadTransferReadinessSummary,
  LoadTransferReport,
  MemberReceivedLoadSummary,
  SurfaceLoadTransferResult,
  Triangle2D,
} from "./contracts.ts";
import { buildFemLoadDescriptor } from "./fem-projection.ts";
import {
  buildLoadDependencyGraph,
  buildProvenanceRecord,
  computeSurfaceLoadDependencyFingerprint,
} from "./provenance.ts";
import { executeLoadTransferStrategy } from "./strategies.ts";
import { resolveSupportingMembers } from "./supports.ts";
import { evaluateSurfaceLoad, surfaceLoadsForModel } from "./surface-loads.ts";
import { resolveLoadTransferTolerances } from "./tolerances.ts";

/**
 * Computes a deterministic structural signature for duplicate-source detection (LTR-14).
 * Distinct independent load sources that intentionally overlap are allowed;
 * duplicate representations of the same sourceActionId or identical imported/duplicate
 * self-weight on the same (surface, case) are explicitly flagged.
 */
function detectDoubleCountingDiagnostics(
  pairs: readonly { readonly load: StructuralLoad; readonly surface: PlanarStructuralSurface }[],
  results: readonly SurfaceLoadTransferResult[],
): LoadTransferDiagnostic[] {
  const diagnostics: LoadTransferDiagnostic[] = [];

  // 1. Duplicate self-weight on the same (surfaceId, caseId)
  const selfWeightSeen = new Map<string, string>();
  for (const { load, surface } of pairs) {
    if (load.active === false) continue;
    if (load.action.type === "self-weight" && (load.action.factor ?? 1) !== 0) {
      const key = `${surface.id}|${load.caseId ?? "__no_case__"}`;
      const prev = selfWeightSeen.get(key);
      if (prev) {
        diagnostics.push({
          code: "ltr-self-weight-duplicate",
          severity: "error",
          surfaceId: surface.id,
          loadId: load.id,
          message: `Duplicate surface self-weight detected on '${surface.label}' in the same load case (conflicts with '${prev}').`,
          metrics: { conflictingLoadId: prev },
        });
      } else {
        selfWeightSeen.set(key, load.id);
      }
    }
  }

  // 2. Duplicate sourceActionId or duplicate imported GlobalId/ExpressId in same (surfaceId, caseId)
  const sourceKeySeen = new Map<string, string>();
  for (const { load, surface } of pairs) {
    if (load.active === false) continue;
    const refs = load.provenance.references ?? [];
    const keys: string[] = [];
    if (load.sourceActionId) keys.push(`srcAction:${surface.id}|${load.caseId ?? ""}|${load.sourceActionId}`);
    for (const ref of refs) {
      keys.push(`ifcRef:${surface.id}|${load.caseId ?? ""}|${ref.sourceId}:${ref.expressId}`);
    }
    for (const key of keys) {
      const prev = sourceKeySeen.get(key);
      if (prev && prev !== load.id) {
        diagnostics.push({
          code: "ltr-duplicate-load-source",
          severity: "error",
          surfaceId: surface.id,
          loadId: load.id,
          message: `Duplicate load referencing the same source identity as '${prev}' on surface '${surface.label}'.`,
          metrics: { conflictingLoadId: prev },
        });
      } else {
        sourceKeySeen.set(key, load.id);
      }
    }
  }

  // 3. Exclusivity invariant check: same source load must NEVER have BOTH equivalentMemberLoads
  //    AND femDescriptor marked activeForSolver === true simultaneously!
  for (const res of results) {
    const anyMemberActive = res.equivalentMemberLoads.some((m) => m.activeForSolver);
    const femActive = Boolean(res.femDescriptor?.activeForSolver);
    if (anyMemberActive && femActive) {
      diagnostics.push({
        code: "ltr-fem-member-exclusivity-conflict",
        severity: "error",
        surfaceId: res.surfaceId,
        loadId: res.loadId,
        message: "Source load is simultaneously active as both equivalent member loads and FEM surface descriptor.",
      });
    }
  }

  return diagnostics;
}

function evaluateReadinessSummary(
  hasSurfaces: boolean,
  results: readonly SurfaceLoadTransferResult[],
  allDiagnostics: readonly LoadTransferDiagnostic[],
): LoadTransferReadinessSummary {
  const activeResults = results.filter((r) => r.active);
  const hasSurfaceLoads = activeResults.length > 0;

  if (!hasSurfaces) {
    return {
      hasSurfaces: false,
      hasSurfaceLoads: false,
      surfaceLoadsValid: "not-applicable",
      loadTransferEvaluated: "not-applicable",
      loadTransferConservationVerified: "not-applicable",
      loadTransferResolved: "not-applicable",
      loadProjectionDescriptorsValid: "not-applicable",
      loadTransferReady: "not-applicable",
      blockingReasons: [],
    };
  }

  if (!hasSurfaceLoads) {
    return {
      hasSurfaces: true,
      hasSurfaceLoads: false,
      surfaceLoadsValid: true,
      loadTransferEvaluated: true,
      loadTransferConservationVerified: true,
      loadTransferResolved: true,
      loadProjectionDescriptorsValid: "not-applicable",
      loadTransferReady: true,
      blockingReasons: [],
    };
  }

  const hasFatalError = allDiagnostics.some((d) => d.severity === "error");
  const surfaceLoadsValid = !hasFatalError;
  const loadTransferEvaluated = activeResults.length > 0;
  const loadTransferConservationVerified = activeResults.every(
    (r) => r.conservation.forcePassed && r.conservation.momentPassed && r.conservation.areaPassed && !r.conservation.overlapDetected,
  );
  const loadTransferResolved = activeResults.every(
    (r) => r.conservation.status === "verified",
  );
  const loadProjectionDescriptorsValid = activeResults.every(
    (r) => Boolean(r.femDescriptor && r.femDescriptor.readiness.descriptorValid),
  );

  const blockingReasons: string[] = [];
  if (!surfaceLoadsValid) blockingReasons.push("surface-loads-invalid");
  if (!loadTransferConservationVerified) blockingReasons.push("load-transfer-conservation-failed");
  if (!loadTransferResolved) blockingReasons.push("load-transfer-unresolved-or-partial");
  if (!loadProjectionDescriptorsValid) blockingReasons.push("load-projection-descriptors-invalid");

  const loadTransferReady = surfaceLoadsValid
    && loadTransferEvaluated
    && loadTransferConservationVerified
    && loadTransferResolved
    && loadProjectionDescriptorsValid;

  return {
    hasSurfaces: true,
    hasSurfaceLoads: true,
    surfaceLoadsValid,
    loadTransferEvaluated,
    loadTransferConservationVerified,
    loadTransferResolved,
    loadProjectionDescriptorsValid,
    loadTransferReady,
    blockingReasons,
  };
}

/**
 * Deterministic, incremental, solver-independent Load Transfer Engine (AKS V0.4.3).
 * Maintains per-(surface, load) dependency-fingerprint caching, cooperative cancellation
 * via AbortSignal, progress reporting, and stale-async protection.
 */
export class LoadTransferEngine {
  private readonly itemCache = new Map<string, SurfaceLoadTransferResult>();
  private readonly maxItemCacheEntries: number;
  private runSequence = 0;

  constructor(maxItemCacheEntries = 4096) {
    this.maxItemCacheEntries = Math.max(64, maxItemCacheEntries);
  }

  clearCache() {
    this.itemCache.clear();
  }

  getLatestRunToken(): number {
    return this.runSequence;
  }

  evaluate(project: StructuralProject, options: LoadTransferOptions = {}): LoadTransferReport {
    const started = performance.now();
    this.runSequence += 1;
    const model: StructuralModel | undefined = options.modelId
      ? project.models.find((m) => m.id === options.modelId)
      : project.models[0];
    if (!model) {
      throw new Error("StructuralProject contains no models for load transfer evaluation.");
    }

    const policy = resolveLoadTransferTolerances(project.toleranceM, options.tolerances);
    const modelFingerprint = computeModelFingerprint(project, model);
    const surfaceIndex = surfaceModelIndex(model);
    const casesById = new Map(model.loadCases.map((c) => [c.id, c]));
    const planarSurfaces = new Map<string, PlanarStructuralSurface>();
    for (const s of model.surfaces) {
      if (s.type === "planar") planarSurfaces.set(s.id, s);
    }

    const pairs = surfaceLoadsForModel(model);
    const surfaceTrianglesCache = new Map<string, readonly Triangle2D[]>();
    const results: SurfaceLoadTransferResult[] = [];
    let cacheHits = 0;
    let cacheMisses = 0;
    let cancelled = false;

    for (let idx = 0; idx < pairs.length; idx++) {
      if (options.signal?.aborted) {
        cancelled = true;
        break;
      }

      const { load, surface } = pairs[idx];
      const section = surface.sectionId ? surfaceIndex.sections.get(surface.sectionId) : undefined;
      const depFp = computeSurfaceLoadDependencyFingerprint({
        surface,
        load,
        section,
        materialsById: surfaceIndex.materials,
        membersById: surfaceIndex.members,
        nodesById: surfaceIndex.nodes,
        policy,
      });

      const cached = this.itemCache.get(depFp);
      if (cached) {
        cacheHits += 1;
        results.push(cached);
        options.onProgress?.({ completed: idx + 1, total: pairs.length, surfaceId: surface.id });
        continue;
      }

      cacheMisses += 1;
      // Use the surface frame origin as the common local reference origin for exact
      // large-coordinate numerical stability (translation-invariant conservation check!).
      const referenceOrigin: Vector = surface.frame.origin;

      const evaluated = evaluateSurfaceLoad(load, surface, model, policy, referenceOrigin, {
        casesById,
        sectionsById: surfaceIndex.sections,
        materialsById: surfaceIndex.materials,
        surfaceTrianglesCache,
      });

      const supports = resolveSupportingMembers(surface, model, policy, {
        allowedMemberIds: load.transfer?.supportMemberIds,
        surfaceIndex,
        nodesById: surfaceIndex.nodes,
        membersById: surfaceIndex.members,
      });

      const allDiagnostics: LoadTransferDiagnostic[] = [...evaluated.diagnostics];
      const charArmM = Math.max(
        1,
        Math.sqrt(Math.max(evaluated.surfaceGrossAreaM2, 1)),
      );

      let result: SurfaceLoadTransferResult;

      if (!evaluated.active || !evaluated.valid) {
        const requested = load.transfer?.strategy ?? "recommended";
        const resolved = requested === "recommended" ? "fem-surface" : requested;
        const activeRep = load.transfer?.activeRepresentation ?? (resolved === "fem-surface" ? "fem-surface" : "member-equivalent");
        const conservation = verifyLoadConservation({
          surfaceId: surface.id,
          loadId: load.id,
          referenceOrigin,
          characteristicArmM: charArmM,
          sourceResultant: evaluated.sourceResultant,
          loadedAreaM2: evaluated.loadedAreaM2,
          isAreaLoad: evaluated.actionType === "surface" || evaluated.actionType === "self-weight",
          resolvedStrategy: resolved,
          unsupported: !evaluated.valid,
          tributaryRegions: [],
          equivalentMemberLoads: [],
          policy,
          diagnostics: [], // do not double-emit conservation failures on already-invalid source loads
        });
        const provenance = buildProvenanceRecord({
          load,
          surface,
          requestedStrategy: requested,
          resolvedStrategy: resolved,
          activeRepresentation: activeRep,
          equivalentMemberLoads: [],
          conservation,
          assumptions: [],
          limitations: evaluated.active ? ["Source surface load failed pre-transfer validation."] : ["Load is inactive."],
          dependencyFingerprint: depFp,
        });
        result = {
          loadId: load.id,
          loadLabel: load.label,
          surfaceId: surface.id,
          surfaceLabel: surface.label,
          caseId: load.caseId,
          actionType: evaluated.actionType,
          active: evaluated.active,
          requestedStrategy: requested,
          resolvedStrategy: resolved,
          activeRepresentation: activeRep,
          areaBasis: evaluated.areaBasis,
          surfaceGrossAreaM2: evaluated.surfaceGrossAreaM2,
          surfaceNetAreaM2: evaluated.surfaceNetAreaM2,
          loadedAreaM2: evaluated.loadedAreaM2,
          loadedTrianglesLocal: evaluated.loadedTrianglesLocal,
          sourceResultant: evaluated.sourceResultant,
          eligibleSupports: supports,
          tributaryRegions: [],
          equivalentMemberLoads: [],
          conservation,
          provenance,
          assumptions: [],
          limitations: provenance.limitations,
          diagnostics: allDiagnostics,
          dependencyFingerprint: depFp,
        };
      } else {
        const strat = executeLoadTransferStrategy({
          evaluated,
          supports,
          membersById: surfaceIndex.members,
          nodesById: surfaceIndex.nodes,
          referenceOrigin,
          policy,
        });
        allDiagnostics.push(...strat.diagnostics);

        const femActive = strat.activeRepresentation === "fem-surface";
        const femDescriptor = buildFemLoadDescriptor(evaluated, femActive);

        const conservation = verifyLoadConservation({
          surfaceId: surface.id,
          loadId: load.id,
          referenceOrigin,
          characteristicArmM: charArmM,
          sourceResultant: evaluated.sourceResultant,
          loadedAreaM2: evaluated.loadedAreaM2,
          isAreaLoad: evaluated.actionType === "surface" || evaluated.actionType === "self-weight",
          resolvedStrategy: strat.resolvedStrategy,
          unsupported: strat.unsupported,
          tributaryRegions: strat.tributaryRegions,
          equivalentMemberLoads: strat.equivalentMemberLoads,
          femDescriptor,
          explicitUnassignedResultant: strat.explicitUnassignedResultant,
          policy,
          diagnostics: allDiagnostics,
        });

        const provenance = buildProvenanceRecord({
          load,
          surface,
          requestedStrategy: strat.requestedStrategy,
          resolvedStrategy: strat.resolvedStrategy,
          activeRepresentation: strat.activeRepresentation,
          equivalentMemberLoads: strat.equivalentMemberLoads,
          femDescriptor,
          conservation,
          assumptions: strat.assumptions,
          limitations: strat.limitations,
          dependencyFingerprint: depFp,
        });

        result = {
          loadId: load.id,
          loadLabel: load.label,
          surfaceId: surface.id,
          surfaceLabel: surface.label,
          caseId: load.caseId,
          actionType: evaluated.actionType,
          active: true,
          requestedStrategy: strat.requestedStrategy,
          resolvedStrategy: strat.resolvedStrategy,
          activeRepresentation: strat.activeRepresentation,
          areaBasis: evaluated.areaBasis,
          spanDirectionLocal: strat.spanDirectionLocal,
          surfaceGrossAreaM2: evaluated.surfaceGrossAreaM2,
          surfaceNetAreaM2: evaluated.surfaceNetAreaM2,
          loadedAreaM2: evaluated.loadedAreaM2,
          loadedCentroidLocal: evaluated.loadedCentroidLocal,
          loadedCentroidGlobal: evaluated.loadedCentroidGlobal,
          loadedRegionLocal: evaluated.loadedRegionLocal,
          loadedTrianglesLocal: evaluated.loadedTrianglesLocal,
          clippedLineSegmentsLocal: evaluated.clippedLineSegments?.map((s) => [s.startLocal, s.endLocal] as const),
          pointLocal: evaluated.pointLocal,
          intensityDisplayNPerM2: evaluated.constantPressureGlobalNPerM2,
          sourceResultant: evaluated.sourceResultant,
          eligibleSupports: supports,
          tributaryRegions: strat.tributaryRegions,
          equivalentMemberLoads: strat.equivalentMemberLoads,
          femDescriptor,
          conservation,
          provenance,
          assumptions: strat.assumptions,
          limitations: strat.limitations,
          diagnostics: allDiagnostics,
          dependencyFingerprint: depFp,
        };
      }

      if (this.itemCache.size >= this.maxItemCacheEntries) {
        const oldestKey = this.itemCache.keys().next().value;
        if (oldestKey !== undefined) this.itemCache.delete(oldestKey);
      }
      this.itemCache.set(depFp, result);
      results.push(result);
      options.onProgress?.({ completed: idx + 1, total: pairs.length, surfaceId: surface.id });
    }

    const equivalentMemberLoads: EquivalentMemberLoad[] = [];
    const femDescriptors: FemLoadDescriptor[] = [];
    const diagnostics: LoadTransferDiagnostic[] = [];
    let unassignedRegionCount = 0;

    for (const res of results) {
      equivalentMemberLoads.push(...res.equivalentMemberLoads);
      if (res.femDescriptor) femDescriptors.push(res.femDescriptor);
      diagnostics.push(...res.diagnostics);
      unassignedRegionCount += res.tributaryRegions.filter((r) => r.kind === "unassigned").length;
    }

    const doubleCountDiags = detectDoubleCountingDiagnostics(pairs, results);
    diagnostics.push(...doubleCountDiags);

    // Aggregate per-member received load summaries (LTR-15 Member Inspector)
    const memberAgg = new Map<string, {
      derivedLoads: EquivalentMemberLoad[];
      forceByCase: Record<string, Vector>;
      momentByCase: Record<string, Vector>;
      surfaces: Set<string>;
      loads: Set<string>;
    }>();

    for (const eq of equivalentMemberLoads) {
      let agg = memberAgg.get(eq.receiverMemberId);
      if (!agg) {
        agg = { derivedLoads: [], forceByCase: {}, momentByCase: {}, surfaces: new Set(), loads: new Set() };
        memberAgg.set(eq.receiverMemberId, agg);
      }
      agg.derivedLoads.push(eq);
      agg.surfaces.add(eq.sourceSurfaceId);
      agg.loads.add(eq.sourceLoadId);
      const cKey = eq.caseId ?? "__unassigned__";
      agg.forceByCase[cKey] = add(agg.forceByCase[cKey] ?? zeroVector, eq.resultant.forceN);
      agg.momentByCase[cKey] = add(agg.momentByCase[cKey] ?? zeroVector, eq.resultant.momentNm);
    }

    const memberSummaries = new Map<string, MemberReceivedLoadSummary>();
    for (const [memberId, agg] of memberAgg) {
      memberSummaries.set(memberId, {
        memberId,
        derivedLoads: agg.derivedLoads,
        totalForceByCaseN: agg.forceByCase,
        totalMomentByCaseNm: agg.momentByCase,
        sourceSurfaceIds: [...agg.surfaces].sort(),
        sourceLoadIds: [...agg.loads].sort(),
      });
    }

    const dependencyGraph = buildLoadDependencyGraph(results, planarSurfaces, surfaceIndex.sections);
    const readiness = evaluateReadinessSummary(planarSurfaces.size > 0, results, diagnostics);

    return {
      modelId: model.id,
      modelFingerprint,
      tolerances: policy,
      results,
      equivalentMemberLoads,
      femDescriptors,
      memberSummaries,
      dependencyGraph,
      diagnostics,
      readiness,
      stats: {
        surfaceCount: planarSurfaces.size,
        surfaceLoadCount: results.length,
        generatedMemberLoadCount: equivalentMemberLoads.length,
        unassignedRegionCount,
        femDescriptorCount: femDescriptors.length,
        cacheHits,
        cacheMisses,
        elapsedMs: performance.now() - started,
      },
      ...(cancelled ? { cancelled: true } : {}),
    };
  }
}

export const defaultLoadTransferEngine = new LoadTransferEngine();

export function evaluateModelLoadTransfer(
  project: StructuralProject,
  options?: LoadTransferOptions,
): LoadTransferReport {
  return defaultLoadTransferEngine.evaluate(project, options);
}
