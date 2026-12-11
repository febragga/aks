import type { StructuralModel, StructuralProject } from "../model.ts";
import { computeKinematicFingerprint, computeModelFingerprint, computeTopologicalFingerprint } from "../validation/fingerprint.ts";
import { resolveValidationTolerances, type ValidationTolerance } from "../validation/tolerances.ts";
import { computeConnectedComponents } from "./components.ts";
import { evaluateEndOffsets } from "./end-offsets.ts";
import { buildConnectivityGraph, clearConnectivityGraphCache } from "./graph.ts";
import { detectStructuralIntersections } from "./intersections.ts";
import { inspectPotentialLoadPath } from "./load-path.ts";
import { runMechanismScreening } from "./mechanism-screening.ts";
import { detectMergeCandidates } from "./operations.ts";
import { evaluateRigidLinks } from "./rigid-links.ts";
import { analyzeReleaseCompatibility, analyzeSupportConnectivity } from "./support-release.ts";
import type { ConnectivityReport, PotentialLoadPathReport } from "./types.ts";

export interface ConnectivityAnalysisOptions {
  readonly modelId?: string;
  readonly tolerances?: Partial<ValidationTolerance>;
  readonly includeApparentXYCrossings?: boolean;
}

/**
 * Unified Connectivity & Stability Engine orchestrating CON-01 through CON-11.
 * Uses kinematic-fingerprint caching so purely visual edits (color, selection, camera)
 * return the cached ConnectivityReport in sub-millisecond time without rebuilding the graph.
 */
export class ConnectivityEngine {
  private readonly cache = new Map<string, { report: ConnectivityReport; model: StructuralModel }>();
  private readonly maxCacheEntries = 16;

  analyze(project: StructuralProject, options?: ConnectivityAnalysisOptions): ConnectivityReport {
    const startMs = performance.now();
    const model: StructuralModel | undefined = options?.modelId
      ? project.models.find((m) => m.id === options.modelId)
      : project.models[0];
    if (!model) {
      throw new Error(`ConnectivityEngine: model not found (${options?.modelId ?? "default"})`);
    }

    const tolerances = resolveValidationTolerances(project.toleranceM, options?.tolerances);
    const modelFingerprint = computeModelFingerprint(project, model);
    const topologicalFingerprint = computeTopologicalFingerprint(model);
    const kinematicFingerprint = computeKinematicFingerprint(model);
    const cacheKey = `${model.id}|${kinematicFingerprint}|${JSON.stringify(tolerances)}|${Boolean(options?.includeApparentXYCrossings)}`;

    const cached = this.cache.get(cacheKey);
    if (cached && cached.model.loads === model.loads && cached.model.physicalAssociations === model.physicalAssociations) {
      return {
        ...cached.report,
        modelFingerprint,
        durationMs: Number((performance.now() - startMs).toFixed(3)),
        cacheHit: true,
      };
    }

    const graph = buildConnectivityGraph(project, model);
    const components = computeConnectedComponents(model, graph, tolerances.coincidentNodeM);
    const intersections = detectStructuralIntersections(model, tolerances, {
      includeApparentXYCrossings: options?.includeApparentXYCrossings,
    });
    const mergeCandidates = detectMergeCandidates(model, tolerances.coincidentNodeM);
    const supportConnectivity = analyzeSupportConnectivity(model, graph, components);
    const releaseCompatibility = analyzeReleaseCompatibility(model, graph);
    const rigidLinkEvaluations = evaluateRigidLinks(model, graph, tolerances);
    const endOffsetEvaluations = evaluateEndOffsets(model, graph, tolerances);
    const mechanismScreening = runMechanismScreening(
      model,
      graph,
      components,
      releaseCompatibility,
      rigidLinkEvaluations,
    );

    const report: ConnectivityReport = {
      engineVersion: "0.4.2",
      modelId: model.id,
      modelFingerprint,
      topologicalFingerprint,
      kinematicFingerprint,
      graph,
      components,
      intersections,
      mergeCandidates,
      supportConnectivity,
      releaseCompatibility,
      rigidLinkEvaluations,
      endOffsetEvaluations,
      mechanismScreening,
      durationMs: Number((performance.now() - startMs).toFixed(3)),
      cacheHit: false,
    };

    if (this.cache.size >= this.maxCacheEntries) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) this.cache.delete(firstKey);
    }
    this.cache.set(cacheKey, { report, model });
    return report;
  }

  inspectLoadPath(
    project: StructuralProject,
    selection: { readonly kind: PotentialLoadPathReport["sourceKind"]; readonly id: string },
    options?: ConnectivityAnalysisOptions,
  ): PotentialLoadPathReport {
    const model = options?.modelId
      ? project.models.find((m) => m.id === options.modelId)
      : project.models[0];
    if (!model) {
      throw new Error(`ConnectivityEngine: model not found (${options?.modelId ?? "default"})`);
    }
    const report = this.analyze(project, options);
    return inspectPotentialLoadPath(model, report.graph, report.components, report.rigidLinkEvaluations, selection);
  }

  clearCache() {
    this.cache.clear();
    clearConnectivityGraphCache();
  }
}

const sharedConnectivityEngine = new ConnectivityEngine();

export function analyzeStructuralConnectivity(
  project: StructuralProject,
  options?: ConnectivityAnalysisOptions,
): ConnectivityReport {
  return sharedConnectivityEngine.analyze(project, options);
}
