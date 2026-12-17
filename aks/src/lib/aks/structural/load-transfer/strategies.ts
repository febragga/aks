import { scale } from "../geometry.ts";
import { zeroVector } from "../loads/coordinates.ts";
import { sumResultants, type Resultant } from "../loads/resultants.ts";
import type {
  LoadActiveRepresentation,
  LoadTransferStrategyId,
  Point2,
  StructuralMember,
  StructuralNode,
  Vector,
} from "../model.ts";
import { onSurfaceSegment, orientSurfaceLoop } from "../surfaces/geometry.ts";
import type {
  EquivalentMemberLoad,
  LoadTransferDiagnostic,
  SupportingMemberRef,
  TributaryRegion,
} from "./contracts.ts";
import { buildEquivalentMemberLoadsFromSlices, buildEquivalentPointMemberLoad } from "./member-projection.ts";
import { dist2, dot2, projectTrianglesOntoMemberAxis, type ProjectedLineSlice } from "./polygon2d.ts";
import type { EvaluatedSurfaceLoad } from "./surface-loads.ts";
import type { LoadTransferTolerancePolicy } from "./tolerances.ts";
import {
  buildOneWayTributaryPartition,
  buildTwoWay45TributaryPartition,
  detectRectangularPanelWithPerimeterSupports,
} from "./tributary.ts";

export interface StrategyExecutionResult {
  readonly requestedStrategy: LoadTransferStrategyId;
  readonly resolvedStrategy: Exclude<LoadTransferStrategyId, "recommended">;
  readonly activeRepresentation: LoadActiveRepresentation;
  readonly spanDirectionLocal?: Point2;
  readonly unsupported: boolean;
  readonly tributaryRegions: readonly TributaryRegion[];
  readonly equivalentMemberLoads: readonly EquivalentMemberLoad[];
  readonly explicitUnassignedResultant?: Resultant;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
  readonly diagnostics: readonly LoadTransferDiagnostic[];
}

function unit2(v: Point2): Point2 | undefined {
  const len = Math.hypot(v[0], v[1]);
  return Number.isFinite(len) && len > 1e-12 ? [v[0] / len, v[1] / len] : undefined;
}

/**
 * Transparently resolves the "recommended" transfer strategy without hiding assumptions.
 * Never overrides an explicit user-chosen strategy.
 */
function resolveRecommendedStrategy(
  evaluated: EvaluatedSurfaceLoad,
  supports: readonly SupportingMemberRef[],
  policy: LoadTransferTolerancePolicy,
  diagnostics: LoadTransferDiagnostic[],
): {
  readonly strategy: Exclude<LoadTransferStrategyId, "recommended">;
  readonly spanDirectionLocal?: Point2;
  readonly assumption: string;
} {
  const { surface, load } = evaluated;

  if (evaluated.actionType === "surface-point") {
    // Only recommend direct if point lies directly on a confirmed supporting member
    const pt = evaluated.pointLocal;
    if (pt && supports.some((s) => onSurfaceSegment(pt, s.startLocal, s.endLocal, policy.geometricAbsoluteM * 10))) {
      diagnostics.push({
        code: "ltr-recommended-strategy-resolved",
        severity: "info",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Recommended strategy selected 'direct' because concentrated load coincides with a confirmed supporting member.",
      });
      return { strategy: "direct", assumption: "Recommended direct transfer: concentrated load lies on a confirmed supporting member." };
    }
    diagnostics.push({
      code: "ltr-recommended-strategy-resolved",
      severity: "info",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Recommended strategy selected 'fem-surface' because concentrated load lies in the surface interior without a direct support.",
    });
    return { strategy: "fem-surface", assumption: "Recommended FEM surface load: interior concentrated load requires plate/shell FEM projection." };
  }

  if (evaluated.actionType === "surface-line") {
    const segs = evaluated.clippedLineSegments ?? [];
    const allCoincident = segs.length > 0 && segs.every((seg) =>
      supports.some((s) =>
        onSurfaceSegment(seg.startLocal, s.startLocal, s.endLocal, policy.geometricAbsoluteM * 10)
        && onSurfaceSegment(seg.endLocal, s.startLocal, s.endLocal, policy.geometricAbsoluteM * 10),
      ),
    );
    if (allCoincident) {
      diagnostics.push({
        code: "ltr-recommended-strategy-resolved",
        severity: "info",
        surfaceId: surface.id,
        loadId: load.id,
        message: "Recommended strategy selected 'direct' because surface line load coincides with confirmed supporting member(s).",
      });
      return { strategy: "direct", assumption: "Recommended direct transfer: surface line load coincides with a confirmed supporting member." };
    }
    diagnostics.push({
      code: "ltr-recommended-strategy-resolved",
      severity: "info",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Recommended strategy selected 'fem-surface' for non-coincident surface line load.",
    });
    return { strategy: "fem-surface", assumption: "Recommended FEM surface load: line load does not coincide directly with a supporting member." };
  }

  // Area load (uniform, regional, or self-weight)
  const outerCCW = orientSurfaceLoop(surface.outer, true);
  const rect = detectRectangularPanelWithPerimeterSupports(outerCCW, supports, policy);
  if (rect) {
    const aspect = Math.max(rect.lu, rect.lv) / Math.min(rect.lu, rect.lv);
    if (aspect <= 2.0 + 1e-6) {
      diagnostics.push({
        code: "ltr-recommended-strategy-resolved",
        severity: "info",
        surfaceId: surface.id,
        loadId: load.id,
        message: `Recommended strategy selected 'two-way-tributary' (rectangular 4-edge supported panel, aspect ratio ${aspect.toFixed(2)} <= 2.0).`,
        metrics: { aspectRatio: Number(aspect.toFixed(4)) },
      });
      return {
        strategy: "two-way-tributary",
        assumption: `Recommended 45-degree two-way tributary approximation (rectangular panel, aspect ratio ${aspect.toFixed(2)} <= 2.0).`,
      };
    }
    // Aspect > 2: recommend one-way along short span
    const shortDir = rect.lu <= rect.lv ? rect.uAxis : rect.vAxis;
    diagnostics.push({
      code: "ltr-recommended-strategy-resolved",
      severity: "info",
      surfaceId: surface.id,
      loadId: load.id,
      message: `Recommended strategy selected 'one-way' along the shorter span (aspect ratio ${aspect.toFixed(2)} > 2.0).`,
      metrics: { aspectRatio: Number(aspect.toFixed(4)) },
    });
    return {
      strategy: "one-way",
      spanDirectionLocal: shortDir,
      assumption: `Recommended one-way transfer along shorter span (aspect ratio ${aspect.toFixed(2)} > 2.0).`,
    };
  }

  // Check if there are >= 2 parallel supporting members -> one-way perpendicular to them
  if (supports.length >= 2) {
    for (let i = 0; i < supports.length; i++) {
      for (let j = i + 1; j < supports.length; j++) {
        const a = supports[i].axisLocal;
        const b = supports[j].axisLocal;
        const crossVal = Math.abs(a[0] * b[1] - a[1] * b[0]);
        if (crossVal <= 1e-2) {
          const spanDir: Point2 = [-a[1], a[0]];
          diagnostics.push({
            code: "ltr-recommended-strategy-resolved",
            severity: "info",
            surfaceId: surface.id,
            loadId: load.id,
            message: "Recommended strategy selected 'one-way' perpendicular to parallel supporting members.",
          });
          return {
            strategy: "one-way",
            spanDirectionLocal: spanDir,
            assumption: "Recommended one-way transfer perpendicular to confirmed parallel supporting members.",
          };
        }
      }
    }
  }

  diagnostics.push({
    code: "ltr-recommended-strategy-resolved",
    severity: "info",
    surfaceId: surface.id,
    loadId: load.id,
    message: "Recommended strategy selected 'fem-surface' because panel geometry/supports do not satisfy simplified tributary assumptions.",
  });
  return {
    strategy: "fem-surface",
    assumption: "Recommended FEM surface load: geometry/support layout requires future mesh-based projection.",
  };
}

/**
 * Executes the selected load transfer strategy (LTR-04, LTR-05, LTR-08, LTR-09, LTR-10).
 */
export function executeLoadTransferStrategy(input: {
  readonly evaluated: EvaluatedSurfaceLoad;
  readonly supports: readonly SupportingMemberRef[];
  readonly membersById: ReadonlyMap<string, StructuralMember>;
  readonly nodesById: ReadonlyMap<string, StructuralNode>;
  readonly referenceOrigin: Vector;
  readonly policy: LoadTransferTolerancePolicy;
}): StrategyExecutionResult {
  const { evaluated, supports, membersById, nodesById, referenceOrigin, policy } = input;
  const { load, surface } = evaluated;
  const diagnostics: LoadTransferDiagnostic[] = [];
  const assumptions: string[] = [];
  const limitations: string[] = [];

  const requestedStrategy: LoadTransferStrategyId = load.transfer?.strategy ?? "recommended";
  let resolvedStrategy: Exclude<LoadTransferStrategyId, "recommended">;
  let spanDirectionLocal: Point2 | undefined = load.transfer?.spanDirectionLocal
    ? unit2(load.transfer.spanDirectionLocal)
    : undefined;

  if (requestedStrategy === "recommended") {
    const rec = resolveRecommendedStrategy(evaluated, supports, policy, diagnostics);
    resolvedStrategy = rec.strategy;
    spanDirectionLocal = spanDirectionLocal ?? rec.spanDirectionLocal;
    assumptions.push(rec.assumption);
  } else {
    resolvedStrategy = requestedStrategy;
  }

  const activeRepresentation: LoadActiveRepresentation = load.transfer?.activeRepresentation
    ?? (resolvedStrategy === "fem-surface" ? "fem-surface" : "member-equivalent");
  const memberLoadsActive = activeRepresentation === "member-equivalent" && resolvedStrategy !== "fem-surface";

  // Check exclusivity conflict: explicit member-equivalent on fem-surface strategy
  if (resolvedStrategy === "fem-surface" && load.transfer?.activeRepresentation === "member-equivalent") {
    diagnostics.push({
      code: "ltr-fem-member-exclusivity-conflict",
      severity: "error",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Strategy 'fem-surface' cannot simultaneously activate 'member-equivalent' solver representation.",
    });
  }

  // ── 1. FEM-Oriented Surface Loading (LTR-11) ──────────────────────────────
  if (resolvedStrategy === "fem-surface") {
    assumptions.push("Load retained as mesh-independent FEM descriptor for V0.4.4 discretization (no member transfer generated).");
    limitations.push("Not yet projected onto a finite-element mesh (V0.4.4 pending).");
    return {
      requestedStrategy,
      resolvedStrategy,
      activeRepresentation: "fem-surface",
      spanDirectionLocal,
      unsupported: false,
      tributaryRegions: [],
      equivalentMemberLoads: [],
      assumptions,
      limitations,
      diagnostics,
    };
  }

  // ── 2. Concentrated Surface Loads (LTR-05) ────────────────────────────────
  if (evaluated.actionType === "surface-point") {
    const pt = evaluated.pointLocal;
    const fGlob = evaluated.pointForceGlobalN ?? zeroVector;
    const mGlob = evaluated.pointMomentGlobalNm ?? zeroVector;
    const directSupport = pt && resolvedStrategy === "direct"
      ? supports.find((s) => onSurfaceSegment(pt, s.startLocal, s.endLocal, policy.geometricAbsoluteM * 10))
      : undefined;

    if (directSupport && pt) {
      const member = membersById.get(directSupport.memberId);
      const startNode = member && nodesById.get(member.startNodeId);
      const endNode = member && nodesById.get(member.endNodeId);
      if (member && startNode && endNode) {
        const uOnSup = (pt[0] - directSupport.startLocal[0]) * directSupport.axisLocal[0]
          + (pt[1] - directSupport.startLocal[1]) * directSupport.axisLocal[1];
        const eq = buildEquivalentPointMemberLoad({
          sourceSurfaceId: surface.id,
          sourceLoadId: load.id,
          caseId: load.caseId,
          support: directSupport,
          startNode,
          endNode,
          uOnSupport: uOnSup,
          forceGlobalN: fGlob,
          momentGlobalNm: mGlob,
          transferMethod: "direct",
          activeForSolver: memberLoadsActive,
          referenceOrigin,
          assumptions: ["Direct concentrated load transfer onto coincident confirmed supporting member."],
          policy,
          diagnostics,
        });
        if (eq) {
          assumptions.push("Direct concentrated load transfer onto coincident confirmed supporting member.");
          return {
            requestedStrategy,
            resolvedStrategy: "direct",
            activeRepresentation,
            unsupported: false,
            tributaryRegions: [],
            equivalentMemberLoads: [eq],
            assumptions,
            limitations,
            diagnostics,
          };
        }
      }
    }

    // Do NOT transfer point load to geometrically nearest beam without a justified method!
    diagnostics.push({
      code: "ltr-point-transfer-unresolved",
      severity: "warning",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Concentrated surface load does not coincide with a confirmed supporting member; retained for FEM projection and marked unresolved for immediate member transfer.",
    });
    limitations.push("Interior concentrated loads require plate/shell FEM projection rather than arbitrary nearest-beam assignment.");
    return {
      requestedStrategy,
      resolvedStrategy,
      activeRepresentation,
      unsupported: false,
      tributaryRegions: [],
      equivalentMemberLoads: [],
      explicitUnassignedResultant: evaluated.sourceResultant,
      assumptions,
      limitations,
      diagnostics,
    };
  }

  // ── 3. Surface Line Loads (LTR-04) ────────────────────────────────────────
  if (evaluated.actionType === "surface-line") {
    const segs = evaluated.clippedLineSegments ?? [];
    const eqLoads: EquivalentMemberLoad[] = [];
    const unassignedTerms: [Resultant, number][] = [];

    if (resolvedStrategy === "direct") {
      assumptions.push("Direct transfer of surface line load onto collinear confirmed supporting members.");
      for (const seg of segs) {
        const sup = supports.find((s) =>
          onSurfaceSegment(seg.startLocal, s.startLocal, s.endLocal, policy.geometricAbsoluteM * 10)
          && onSurfaceSegment(seg.endLocal, s.startLocal, s.endLocal, policy.geometricAbsoluteM * 10),
        );
        if (!sup) {
          unassignedTerms.push([seg.resultant, 1]);
          continue;
        }
        const member = membersById.get(sup.memberId);
        const startNode = member && nodesById.get(member.startNodeId);
        const endNode = member && nodesById.get(member.endNodeId);
        if (!member || !startNode || !endNode) {
          unassignedTerms.push([seg.resultant, 1]);
          continue;
        }
        const u0Raw = (seg.startLocal[0] - sup.startLocal[0]) * sup.axisLocal[0]
          + (seg.startLocal[1] - sup.startLocal[1]) * sup.axisLocal[1];
        const u1Raw = (seg.endLocal[0] - sup.startLocal[0]) * sup.axisLocal[0]
          + (seg.endLocal[1] - sup.startLocal[1]) * sup.axisLocal[1];
        const flipped = u1Raw < u0Raw;
        const slice: ProjectedLineSlice = {
          u0: flipped ? u1Raw : u0Raw,
          u1: flipped ? u0Raw : u1Raw,
          startForceNPerM: flipped ? seg.endForceGlobalNPerM : seg.startForceGlobalNPerM,
          endForceNPerM: flipped ? seg.startForceGlobalNPerM : seg.endForceGlobalNPerM,
          startMomentNmPerM: flipped ? seg.endMomentGlobalNmPerM : seg.startMomentGlobalNmPerM,
          endMomentNmPerM: flipped ? seg.startMomentGlobalNmPerM : seg.endMomentGlobalNmPerM,
        };
        eqLoads.push(...buildEquivalentMemberLoadsFromSlices({
          sourceSurfaceId: surface.id,
          sourceLoadId: load.id,
          caseId: load.caseId,
          support: sup,
          member,
          startNode,
          endNode,
          slices: [slice],
          transferMethod: "direct",
          activeForSolver: memberLoadsActive,
          referenceOrigin,
          assumptions,
          policy,
          diagnostics,
        }));
      }
    } else if (resolvedStrategy === "one-way") {
      const sDir = spanDirectionLocal ?? [1, 0];
      const pDir: Point2 = [-sDir[1], sDir[0]];
      assumptions.push("One-way simply-supported static lever-arm transfer of surface line load between opposing parallel supports.");
      // Find parallel support lines perpendicular to sDir
      const supLines: { s: number; sup: SupportingMemberRef }[] = [];
      for (const sup of supports) {
        if (Math.abs(dot2(sup.axisLocal, sDir)) <= 1e-2) {
          supLines.push({ s: 0.5 * (dot2(sup.startLocal, sDir) + dot2(sup.endLocal, sDir)), sup });
        }
      }
      supLines.sort((a, b) => a.s - b.s);

      for (const seg of segs) {
        // Line parallel to supports (constant s) between two consecutive supports
        const s0 = dot2(seg.startLocal, sDir);
        const s1 = dot2(seg.endLocal, sDir);
        const parallelToSupports = Math.abs(s1 - s0) <= policy.geometricAbsoluteM * 10;
        const sMid = 0.5 * (s0 + s1);
        let handled = false;

        if (parallelToSupports && supLines.length >= 2) {
          for (let i = 0; i + 1 < supLines.length; i++) {
            const left = supLines[i];
            const right = supLines[i + 1];
            const span = right.s - left.s;
            if (span > policy.minSegmentLengthM && sMid >= left.s - policy.geometricAbsoluteM * 10 && sMid <= right.s + policy.geometricAbsoluteM * 10) {
              const rLeft = Math.max(0, Math.min(1, (right.s - sMid) / span));
              const rRight = 1 - rLeft;
              const u0 = dot2(seg.startLocal, pDir);
              const u1 = dot2(seg.endLocal, pDir);
              const projectToSup = (sup: SupportingMemberRef, weight: number) => {
                if (weight <= 1e-9) return;
                const member = membersById.get(sup.memberId);
                const startNode = member && nodesById.get(member.startNodeId);
                const endNode = member && nodesById.get(member.endNodeId);
                if (!member || !startNode || !endNode) return;
                const supStartU = dot2(sup.startLocal, pDir);
                const supSign = dot2(sup.axisLocal, pDir) >= 0 ? 1 : -1;
                const aU = (u0 - supStartU) * supSign;
                const bU = (u1 - supStartU) * supSign;
                const flipped = bU < aU;
                const clampedA = Math.max(0, Math.min(sup.lengthM, flipped ? bU : aU));
                const clampedB = Math.max(0, Math.min(sup.lengthM, flipped ? aU : bU));
                if (clampedB - clampedA <= policy.minSegmentLengthM) return;
                const slice: ProjectedLineSlice = {
                  u0: clampedA,
                  u1: clampedB,
                  startForceNPerM: scale(flipped ? seg.endForceGlobalNPerM : seg.startForceGlobalNPerM, weight),
                  endForceNPerM: scale(flipped ? seg.startForceGlobalNPerM : seg.endForceGlobalNPerM, weight),
                  startMomentNmPerM: scale(flipped ? seg.endMomentGlobalNmPerM : seg.startMomentGlobalNmPerM, weight),
                  endMomentNmPerM: scale(flipped ? seg.startMomentGlobalNmPerM : seg.endMomentGlobalNmPerM, weight),
                };
                eqLoads.push(...buildEquivalentMemberLoadsFromSlices({
                  sourceSurfaceId: surface.id,
                  sourceLoadId: load.id,
                  caseId: load.caseId,
                  support: sup,
                  member,
                  startNode,
                  endNode,
                  slices: [slice],
                  transferMethod: "one-way",
                  activeForSolver: memberLoadsActive,
                  referenceOrigin,
                  assumptions,
                  policy,
                  diagnostics,
                }));
              };
              projectToSup(left.sup, rLeft);
              projectToSup(right.sup, rRight);
              handled = true;
              break;
            }
          }
        }
        if (!handled) unassignedTerms.push([seg.resultant, 1]);
      }
    } else {
      for (const seg of segs) unassignedTerms.push([seg.resultant, 1]);
    }

    if (unassignedTerms.length > 0) {
      diagnostics.push({
        code: "ltr-line-transfer-unresolved",
        severity: "warning",
        surfaceId: surface.id,
        loadId: load.id,
        message: "One or more surface line load segments could not be transferred directly or via supported one-way strip equilibrium; retained for FEM projection.",
      });
    }

    const explicitUnassignedResultant = unassignedTerms.length > 0 ? sumResultants(unassignedTerms) : undefined;
    return {
      requestedStrategy,
      resolvedStrategy,
      activeRepresentation,
      spanDirectionLocal,
      unsupported: false,
      tributaryRegions: [],
      equivalentMemberLoads: eqLoads,
      explicitUnassignedResultant,
      assumptions,
      limitations,
      diagnostics,
    };
  }

  // ── 4. Area Loads: Uniform, Regional, Variable & Surface Self-Weight ──────
  const evalPressure = evaluated.evalPressureGlobal;
  if (!evalPressure || !evaluated.loadedTrianglesLocal.length) {
    return {
      requestedStrategy,
      resolvedStrategy,
      activeRepresentation,
      spanDirectionLocal,
      unsupported: true,
      tributaryRegions: [],
      equivalentMemberLoads: [],
      assumptions,
      limitations: ["No valid loaded area available for transfer."],
      diagnostics,
    };
  }

  if (resolvedStrategy === "direct") {
    diagnostics.push({
      code: "ltr-unsupported-one-way-geometry",
      severity: "error",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Direct transfer is only applicable to coincident line or point loads, not distributed area pressures.",
    });
    return {
      requestedStrategy,
      resolvedStrategy,
      activeRepresentation,
      unsupported: true,
      tributaryRegions: [],
      equivalentMemberLoads: [],
      explicitUnassignedResultant: evaluated.sourceResultant,
      assumptions,
      limitations: ["Area pressures require one-way, two-way tributary, or FEM surface representation."],
      diagnostics,
    };
  }

  // ── 4a. One-Way Load Distribution (LTR-08) ────────────────────────────────
  if (resolvedStrategy === "one-way") {
    const sDir = spanDirectionLocal ?? [1, 0];
    assumptions.push(
      "One-way simply-supported span equilibrium along the declared spanning direction (no bending continuity or stiffness-based redistribution assumed).",
    );
    limitations.push("Does not account for continuous-span negative moment redistribution or plate twisting stiffness.");
    diagnostics.push({
      code: "ltr-one-way-assumptions",
      severity: "info",
      surfaceId: surface.id,
      loadId: load.id,
      message: "One-way distribution applies simply-supported static lever-arm equilibrium between consecutive supports without inferring bending continuity.",
      metrics: { spanDirX: Number(sDir[0].toFixed(4)), spanDirY: Number(sDir[1].toFixed(4)) },
    });

    const partition = buildOneWayTributaryPartition({
      surfaceId: surface.id,
      loadId: load.id,
      frame: surface.frame,
      loadedTriangles: evaluated.loadedTrianglesLocal,
      evalPressureGlobal: evalPressure,
      referenceOrigin,
      supports,
      spanDirectionLocal: sDir,
      policy,
    });
    diagnostics.push(...partition.diagnostics);

    const eqLoads: EquivalentMemberLoad[] = [];
    for (const band of partition.bands) {
      const { leftSupport, rightSupport, sLeft, sRight, spanLengthM, bandTriangles } = band;

      // Exact simply-supported static lever-arm distribution:
      //   r_left(p)  = (sRight - s(p)) / spanLengthM
      //   r_right(p) = (s(p) - sLeft)  / spanLengthM
      // Preserves BOTH total force AND 3D moment about ANY origin for uniform, partial,
      // eccentric regional, linear variable, AND opening-perforated loads!
      const projectSide = (sup: SupportingMemberRef, isLeft: boolean) => {
        const member = membersById.get(sup.memberId);
        const startNode = member && nodesById.get(member.startNodeId);
        const endNode = member && nodesById.get(member.endNodeId);
        if (!member || !startNode || !endNode) return;

        const evalWeighted = (pt: Point2): Vector => {
          const s = dot2(pt, partition.spanDir);
          const weight = isLeft ? (sRight - s) / spanLengthM : (s - sLeft) / spanLengthM;
          return scale(evalPressure(pt), weight);
        };

        const slices = projectTrianglesOntoMemberAxis(
          bandTriangles,
          sup.startLocal,
          sup.axisLocal,
          0,
          sup.lengthM,
          surface.frame,
          evalWeighted,
          policy.geometricAbsoluteM * 10,
        );
        eqLoads.push(...buildEquivalentMemberLoadsFromSlices({
          sourceSurfaceId: surface.id,
          sourceLoadId: load.id,
          caseId: load.caseId,
          support: sup,
          member,
          startNode,
          endNode,
          slices,
          transferMethod: "one-way",
          activeForSolver: memberLoadsActive,
          referenceOrigin,
          assumptions,
          policy,
          diagnostics,
        }));
      };

      projectSide(leftSupport, true);
      projectSide(rightSupport, false);
    }

    const unsupported = partition.bands.length === 0;
    return {
      requestedStrategy,
      resolvedStrategy: "one-way",
      activeRepresentation,
      spanDirectionLocal: partition.spanDir,
      unsupported,
      tributaryRegions: partition.tributaryRegions,
      equivalentMemberLoads: eqLoads,
      assumptions,
      limitations,
      diagnostics,
    };
  }

  // ── 4b. Approximate Two-Way 45-Degree Tributary Distribution (LTR-09) ─────
  const outerCCW = orientSurfaceLoop(surface.outer, true);
  assumptions.push(
    "Approximate 45-degree tributary-area partition for rectangular four-edge-supported planar panels (not an exact elastic plate solution).",
  );
  limitations.push(
    "Excludes stiffness-based redistribution, yield-line analysis, orthotropic plates, and irregular/concave panel extrapolation.",
  );

  const partition = buildTwoWay45TributaryPartition({
    surfaceId: surface.id,
    loadId: load.id,
    frame: surface.frame,
    outerCCW,
    loadedTriangles: evaluated.loadedTrianglesLocal,
    evalPressureGlobal: evalPressure,
    referenceOrigin,
    supports,
    policy,
  });
  diagnostics.push(...partition.diagnostics);

  if (!partition.valid) {
    return {
      requestedStrategy,
      resolvedStrategy: "two-way-tributary",
      activeRepresentation,
      unsupported: true,
      tributaryRegions: partition.tributaryRegions,
      equivalentMemberLoads: [],
      assumptions,
      limitations,
      diagnostics,
    };
  }

  const supportByMember = new Map(supports.map((s) => [s.memberId, s]));
  const eqLoads: EquivalentMemberLoad[] = [];
  for (const reg of partition.tributaryRegions) {
    if (reg.kind !== "tributary" || !reg.receiverMemberId) continue;
    const sup = supportByMember.get(reg.receiverMemberId);
    const member = membersById.get(reg.receiverMemberId);
    const startNode = member && nodesById.get(member.startNodeId);
    const endNode = member && nodesById.get(member.endNodeId);
    if (!sup || !member || !startNode || !endNode) continue;

    const slices = projectTrianglesOntoMemberAxis(
      reg.trianglesLocal,
      sup.startLocal,
      sup.axisLocal,
      0,
      sup.lengthM,
      surface.frame,
      evalPressure,
      policy.geometricAbsoluteM * 10,
    );
    eqLoads.push(...buildEquivalentMemberLoadsFromSlices({
      sourceSurfaceId: surface.id,
      sourceLoadId: load.id,
      caseId: load.caseId,
      support: sup,
      member,
      startNode,
      endNode,
      slices,
      transferMethod: "two-way-tributary",
      activeForSolver: memberLoadsActive,
      referenceOrigin,
      assumptions,
      policy,
      diagnostics,
    }));
  }

  // Flag opening nuance when openings intersect a 2-way panel
  if (surface.openings.some((o) => o.kind === "through" && o.confirmation === "confirmed")) {
    diagnostics.push({
      code: "ltr-opening-partial-transfer",
      severity: "info",
      surfaceId: surface.id,
      loadId: load.id,
      message: "Two-way 45-degree tributary regions were clipped around confirmed openings (no load generated inside openings); local stress concentrations around openings require FEM analysis.",
    });
  }

  // Suppress unused dist2 import if needed
  void dist2;
  return {
    requestedStrategy,
    resolvedStrategy: "two-way-tributary",
    activeRepresentation,
    unsupported: false,
    tributaryRegions: partition.tributaryRegions,
    equivalentMemberLoads: eqLoads,
    assumptions,
    limitations,
    diagnostics,
  };
}
