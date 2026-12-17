import { add, cross, magnitude, normalized, scale, vectorAxes } from "../geometry.ts";
import { evaluateMaterial } from "../materials/engine.ts";
import { evaluateSection } from "../sections/engine.ts";
import { geometryToleranceM, type LoadCombination, type LoadLengthMetric, type MemberSpanBasis, type StructuralLoad, type StructuralMember,
  type StructuralModel, type StructuralProject, type Vector } from "../model.ts";
import { toGlobal, validLoadFrame, zeroVector } from "./coordinates.ts";
import { lineResultant, pointResultant, sumResultants, type Resultant } from "./resultants.ts";
import { actionDistance, resolveActionSpan, type ActionSpan } from "./span.ts";

export type LoadIssue = "load-reference" | "load-frame" | "load-span" | "load-position" | "load-value"
  | "load-projection" | "load-zero-projection" | "load-unsupported" | "load-density" | "load-area"
  | "load-thermal-material" | "load-thermal-section" | "load-overlapping-weight" | "load-factor";

export interface ActionDiagnostic {
  readonly code: LoadIssue;
  readonly loadId: string;
  readonly memberId?: string;
}

export type ActionGraphic =
  | { readonly kind: "point"; readonly point: Vector; readonly force: Vector; readonly moment: Vector }
  | { readonly kind: "line"; readonly start: Vector; readonly end: Vector; readonly forces: readonly [Vector, Vector];
      readonly moments: readonly [Vector, Vector]; readonly selfWeight?: true }
  | { readonly kind: "thermal"; readonly start: Vector; readonly end: Vector; readonly changeK: number;
      readonly gradientYPerM: number; readonly gradientZPerM: number };

export interface DerivedSelfWeight {
  readonly id: string;
  readonly actionId: string;
  readonly caseId?: string;
  readonly memberId: string;
  readonly materialId: string;
  readonly sectionId: string;
  readonly sourceRevisions: readonly string[];
  readonly materialRevision?: number;
  readonly sectionRevision?: number;
  readonly spanBasis: MemberSpanBasis;
  readonly lengthM: number;
  readonly densityKgM3: number;
  readonly areaM2: number;
  readonly massKgPerM: number;
  readonly massKg: number;
  readonly intensityNPerM: Vector;
  readonly forceN: Vector;
}

export interface ThermalKinematics {
  readonly strain: number;
  readonly freeExpansionM: number;
  readonly curvatureYPerM: number;
  readonly curvatureZPerM: number;
}

export interface ActionEvaluation {
  readonly loadId: string;
  readonly memberId?: string;
  readonly diagnostics: readonly ActionDiagnostic[];
  readonly resultant?: Resultant;
  readonly graphic?: ActionGraphic;
  readonly selfWeight?: DerivedSelfWeight;
  readonly thermal?: ThermalKinematics;
}

export function projectionFactor(metric: LoadLengthMetric | undefined, axis: Vector): number | undefined {
  if (!metric || metric.kind === "true") return 1;
  const d = metric.projectionAxis;
  const direction = typeof d === "string" ? vectorAxes[{"global-x": 0, "global-y": 1, "global-z": 2}[d]] : normalized(d);
  return direction && magnitude(cross(axis, direction));
}

const mechanicalMember = (member: StructuralMember) => !["cable", "rigid-link", "spring"].includes(member.type);
export function actionMemberIds(model: StructuralModel, load: StructuralLoad): readonly string[] {
  const action = load.action;
  if (load.target.kind === "member") return [load.target.id];
  if (action.type !== "self-weight" || load.target.kind !== "model" || load.target.id !== model.id) return [];
  if (action.scope?.mode === "all-surfaces" || action.scope?.mode === "surfaces") return [];
  return action.scope?.mode === "members" ? action.scope.memberIds : model.members.map(({ id }) => id);
}

export function createLoadQuery(model: StructuralModel, sources: StructuralProject["sources"] = [], toleranceM = geometryToleranceM) {
  const nodes = new Map(model.nodes.map((node) => [node.id, node]));
  const members = new Map(model.members.map((member) => [member.id, member]));
  const sections = new Map(model.sections.map((section) => [section.id, section]));
  const materials = new Map(model.materials.map((material) => [material.id, material]));
  const cases = new Map(model.loadCases.map((entry) => [entry.id, entry]));
  const revisions = new Map(sources.map(({ id, revisionId }) => [id, revisionId]));
  const spans = new Map<string, Partial<Record<MemberSpanBasis, ActionSpan | null>>>();
  const indexed = new Map<string | undefined, StructuralLoad[]>();
  for (const load of model.loads) {
    const existing = indexed.get(load.caseId);
    if (existing) existing.push(load);
    else indexed.set(load.caseId, [load]);
  }
  const cache = new WeakMap<StructuralLoad, readonly ActionEvaluation[]>();

  function spanFor(member: StructuralMember, basis: MemberSpanBasis) {
    const byBasis = spans.get(member.id) ?? {};
    if (Object.hasOwn(byBasis, basis)) return byBasis[basis] ?? undefined;
    const start = nodes.get(member.startNodeId);
    const end = nodes.get(member.endNodeId);
    const span = start && end && resolveActionSpan(member, start.position, end.position, basis, toleranceM);
    byBasis[basis] = span ?? null;
    spans.set(member.id, byBasis);
    return span;
  }

  function evaluate(load: StructuralLoad, memberId?: string): ActionEvaluation {
    const { action, target } = load;
    const diagnostics: ActionDiagnostic[] = [];
    const base = { loadId: load.id, memberId, diagnostics };
    function block(code: LoadIssue) {
      diagnostics.push({ code, loadId: load.id, memberId });
      return base;
    }
    if (load.caseId && !cases.has(load.caseId)) return block("load-reference");
    if (load.active === false) return base;
    if (action.type === "displacement") return block("load-unsupported");
    if (target.kind === "surface" || action.type === "surface" || action.type === "surface-line" || action.type === "surface-point") {
      const surface = target.kind === "surface" ? model.surfaces.find((s) => s.id === target.id) : undefined;
      if (surface?.type === "planar") return base;
      return block("load-unsupported");
    }
    if (action.type === "self-weight" && target.kind === "model" && (action.scope?.mode === "all-surfaces" || action.scope?.mode === "surfaces")) {
      return base;
    }
    if (load.declared && Object.values(load.declared).some((value) => value.siValue === undefined)) return block("load-value");
    const member = memberId && members.get(memberId);
    const basis = action.spanBasis ?? (action.type === "point" ? "centerline" : "clear-span");
    const span = member ? spanFor(member, basis) : undefined;
    if (memberId && !member) return block("load-reference");
    if (member && !span) return block("load-span");
    const frame = load.frame === "local" ? span?.frame : load.frame === "global" ? undefined : load.frame;
    if (load.frame !== "global" && (!frame || !validLoadFrame(frame))) return block("load-frame");
    const components = (v?: Vector) => v ? frame ? toGlobal(frame, v) : v : zeroVector;

    if (action.type === "point") {
      if (!action.forceN && !action.momentNm) return block("load-value");
      let point: Vector | undefined;
      if (target.kind === "node") point = nodes.get(target.id)?.position;
      if (span) {
        const p = actionDistance(action.position ?? action.positionM ?? NaN, action.positionBasis ?? "absolute-m", span.lengthM);
        if (p === undefined) return block("load-position");
        point = add(span.start, scale(span.axis, p));
      }
      if (!point) return block("load-reference");
      const force = components(action.forceN);
      const moment = components(action.momentNm);
      const resultant = pointResultant(point, force, moment);
      return resultant ? { ...base, resultant, graphic: { kind: "point", point, force, moment } } : block("load-value");
    }
    if (!span || !member) return block("load-reference");
    if (action.type === "line") {
      const positionBasis = action.positionBasis ?? "relative";
      const a = actionDistance(action.startPosition ?? 0, positionBasis, span.lengthM);
      const b = actionDistance(action.endPosition ?? (positionBasis === "relative" ? 1 : span.lengthM), positionBasis, span.lengthM);
      if (a === undefined || b === undefined || b <= a) return block("load-position");
      if ((!action.forceNPerM && !action.momentNmPerM) || (action.endForceNPerM && !action.forceNPerM)
        || (action.endMomentNmPerM && !action.momentNmPerM)) return block("load-value");
      const rawProjection = projectionFactor(action.lengthMetric, span.axis);
      if (rawProjection === undefined || !Number.isFinite(rawProjection) || (action.lengthMetric?.kind === "projected" && action.momentNmPerM))
        return block("load-projection");
      const projection = rawProjection <= 1e-8 ? 0 : rawProjection;
      if (projection === 0) diagnostics.push({ code: "load-zero-projection", loadId: load.id, memberId });
      const start = add(span.start, scale(span.axis, a));
      const end = add(span.start, scale(span.axis, b));
      const forces = [scale(components(action.forceNPerM), projection), scale(components(action.endForceNPerM ?? action.forceNPerM), projection)] as const;
      const moments = [components(action.momentNmPerM), components(action.endMomentNmPerM ?? action.momentNmPerM)] as const;
      const resultant = lineResultant(start, span.axis, b - a, ...forces, ...moments);
      return resultant ? { ...base, resultant, graphic: { kind: "line", start, end, forces, moments } } : block("load-value");
    }
    if (!mechanicalMember(member)) return block("load-unsupported");
    const material = member.materialId ? materials.get(member.materialId) : undefined;
    const values = material && evaluateMaterial(material).analysis;
    const section = member.sectionId ? sections.get(member.sectionId) : undefined;
    if (action.type === "self-weight") {
      if (load.frame !== "global") return block("load-frame");
      if (magnitude(action.accelerationMS2) === 0) return block("load-value");
      const densityKgM3 = values && values.densityKgM3;
      if (!material || densityKgM3 === undefined) return block("load-density");
      const profile = section && evaluateSection(section);
      const areaM2 = profile && (profile.status === "partial" || profile.status === "valid") ? profile.calculated.area.value : null;
      if (!section || areaM2 == null || areaM2 <= 0) return block("load-area");
      const massKgPerM = densityKgM3 * areaM2;
      const massKg = massKgPerM * span.lengthM;
      const intensityNPerM = scale(action.accelerationMS2, (action.factor ?? 1) * massKgPerM);
      const resultant = lineResultant(span.start, span.axis, span.lengthM, intensityNPerM, intensityNPerM, zeroVector, zeroVector);
      if (!resultant || !Number.isFinite(massKg) || massKg < 0) return block("load-value");
      const sourceRevisions = Array.from(new Set([load, member, material, section].flatMap(({ provenance }) =>
        (provenance.references ?? []).flatMap(({ sourceId }) => revisions.get(sourceId) ?? []))));
      return { ...base, resultant, graphic: { kind: "line", start: span.start, end: span.end,
        forces: [intensityNPerM, intensityNPerM], moments: [zeroVector, zeroVector], selfWeight: true },
        selfWeight: { id: "derived:sw:" + encodeURIComponent(load.id) + ":" + encodeURIComponent(member.id),
          actionId: load.id, caseId: load.caseId, memberId: member.id, materialId: material.id, sectionId: section.id,
          sourceRevisions, materialRevision: material.revision, sectionRevision: section.revision,
          spanBasis: basis, lengthM: span.lengthM, densityKgM3, areaM2, massKgPerM, massKg, intensityNPerM, forceN: resultant.forceN } };
    }
    const anisotropic = Boolean(material && (
      ["linear-orthotropic", "anisotropic", "composite"].includes(material.constitutiveModel ?? "")
      || ["timber", "masonry", "composite"].includes(material.category ?? "")
    ));
    const alpha = anisotropic ? undefined : values && values.thermalExpansionPerK;
    if (alpha === undefined) return block("load-thermal-material");
    let gy = action.deltaY ?? 0;
    let gz = action.deltaZ ?? 0;
    if (gy || gz) {
      if (!span.frame || load.frame !== "local") return block("load-frame");
      if (action.gradientBasis !== "gradient-k-per-m") {
        const profile = section && evaluateSection(section);
        if (!profile || (profile.status !== "partial" && profile.status !== "valid")) return block("load-thermal-section");
        const reflected = member.sectionReflected ? -1 : 1;
        const angle = (member.sectionRotationRad ?? 0) + reflected * profile.placementRotationRad;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        let minY = Infinity, minZ = Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (const [y, z] of profile.contours.outer) {
          const u = cos * reflected * y - sin * z;
          const v = sin * reflected * y + cos * z;
          minY = Math.min(minY, u); maxY = Math.max(maxY, u);
          minZ = Math.min(minZ, v); maxZ = Math.max(maxZ, v);
        }
        if (gy) gy /= maxY - minY;
        if (gz) gz /= maxZ - minZ;
      }
    }
    const strain = alpha * action.changeK;
    const thermal = { strain, freeExpansionM: strain * span.lengthM, curvatureYPerM: alpha * gz, curvatureZPerM: -alpha * gy };
    if (![gy, gz, ...Object.values(thermal)].every(Number.isFinite)) return block("load-value");
    return { ...base, thermal, graphic: { kind: "thermal", start: span.start, end: span.end, changeK: action.changeK,
      gradientYPerM: gy, gradientZPerM: gz } };
  }

  function forLoad(load: StructuralLoad): readonly ActionEvaluation[] {
    const cached = cache.get(load);
    if (cached) return cached;
    const memberIds = actionMemberIds(model, load);
    const evaluated = memberIds.length ? Array.from(new Set(memberIds), (memberId) => evaluate(load, memberId)) : [evaluate(load)];
    cache.set(load, evaluated);
    return evaluated;
  }

  function summarize(entries: readonly { readonly load: StructuralLoad; readonly factor: number }[], extra: readonly ActionDiagnostic[] = [],
    memberId?: string) {
    const weighted: { evaluation: ActionEvaluation; factor: number }[] = [];
    const diagnostics = [...extra];
    const weights = new Set<string>();
    const terms: [Resultant, number][] = [];
    for (const { load, factor } of entries) {
      if (factor === 0) continue;
      for (const evaluation of forLoad(load)) {
        if (memberId && evaluation.memberId !== memberId) continue;
        weighted.push({ evaluation, factor });
        diagnostics.push(...evaluation.diagnostics);
        if (evaluation.resultant) terms.push([evaluation.resultant, factor]);
        if (evaluation.selfWeight && (load.action.type !== "self-weight" || load.action.factor !== 0)) {
          const { memberId } = evaluation.selfWeight;
          if (weights.has(memberId)) diagnostics.push({ code: "load-overlapping-weight", loadId: load.id, memberId });
          weights.add(memberId);
        }
      }
    }
    const resultant = sumResultants(terms);
    if (!resultant) diagnostics.push({ code: "load-value", loadId: "", memberId });
    return { resultant, diagnostics, entries: weighted,
      complete: Boolean(resultant && diagnostics.every(({ code }) => code === "load-zero-projection" || code === "load-overlapping-weight")) };
  }
  const caseCache = new Map<string | undefined, ReturnType<typeof summarize>>();
  const combinationCache = new WeakMap<LoadCombination, ReturnType<typeof summarize>>();
  function missingActions(caseId: string | undefined): ActionDiagnostic[] {
    if (!caseId) return [];
    const entry = cases.get(caseId);
    if (!entry) return [{ code: "load-reference", loadId: caseId }];
    return (entry.unavailableActions ?? []).map((ref) => ({ code: "load-unsupported",
      loadId: ref.sourceId + "/#" + ref.expressId }));
  }
  function forCase(caseId: string | undefined) {
    let summary = caseCache.get(caseId);
    if (!summary) {
      summary = summarize((indexed.get(caseId) ?? []).map((load) => ({ load, factor: 1 })),
        missingActions(caseId));
      caseCache.set(caseId, summary);
    }
    return summary;
  }
  function forCombination(combination: LoadCombination) {
    const cached = combinationCache.get(combination);
    if (cached) return cached;
    const seen = new Set<string>();
    const entries = [];
    const diagnostics: ActionDiagnostic[] = [];
    if (!combination.factors.length) diagnostics.push({ code: "load-factor", loadId: combination.id });
    for (const { caseId, factor } of combination.factors) {
      if (!cases.has(caseId) || !Number.isFinite(factor) || seen.has(caseId)) {
        diagnostics.push({ code: "load-factor", loadId: combination.id });
        continue;
      }
      seen.add(caseId);
      if (factor !== 0) diagnostics.push(...missingActions(caseId));
      for (const load of indexed.get(caseId) ?? []) entries.push({ load, factor });
    }
    const result = summarize(entries, diagnostics);
    combinationCache.set(combination, result);
    return result;
  }
  return { forLoad, forCase, forCombination, spanFor,
    forMember: (memberId: string, caseId?: string) =>
      summarize((caseId ? indexed.get(caseId) ?? [] : model.loads).map((load) => ({ load, factor: 1 })),
        missingActions(caseId), memberId) };
}

const projectQueries = new WeakMap<StructuralProject, Map<string, ReturnType<typeof createLoadQuery>>>();
export function queryProjectLoads(project: StructuralProject, model: StructuralModel) {
  let queries = projectQueries.get(project);
  if (!queries) {
    queries = new Map();
    projectQueries.set(project, queries);
  }
  let query = queries.get(model.id);
  if (!query) {
    query = createLoadQuery(model, project.sources, project.toleranceM);
    queries.set(model.id, query);
  }
  return query;
}
