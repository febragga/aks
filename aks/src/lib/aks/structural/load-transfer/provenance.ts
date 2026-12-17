import { magnitude } from "../geometry.ts";
import type {
  PlanarStructuralSurface,
  StructuralLoad,
  StructuralMaterial,
  StructuralMember,
  StructuralNode,
  SurfaceSection,
} from "../model.ts";
import { stableHash } from "../validation/fingerprint.ts";
import type {
  DependencyEdge,
  DependencyNode,
  LoadDependencyGraph,
  LoadProvenanceRecord,
  SurfaceLoadTransferResult,
} from "./contracts.ts";
import type { LoadTransferTolerancePolicy } from "./tolerances.ts";

/**
 * Computes a granular, order-independent dependency fingerprint for a single
 * (surface, load) evaluation so unchanged surfaces hit the incremental cache
 * while any relevant geometric, topological, material, thickness, support,
 * strategy, or load edit deterministically invalidates the cached result.
 */
export function computeSurfaceLoadDependencyFingerprint(input: {
  readonly surface: PlanarStructuralSurface;
  readonly load: StructuralLoad;
  readonly section?: SurfaceSection;
  readonly materialsById: ReadonlyMap<string, StructuralMaterial>;
  readonly membersById: ReadonlyMap<string, StructuralMember>;
  readonly nodesById: ReadonlyMap<string, StructuralNode>;
  readonly policy: LoadTransferTolerancePolicy;
}): string {
  const { surface, load, section, materialsById, membersById, nodesById, policy } = input;
  const matPayload = (matId?: string) => {
    const m = matId ? materialsById.get(matId) : undefined;
    return m ? { id: m.id, density: m.densityKgM3 ?? null, unitWeight: m.unitWeightNPerM3 ?? null, revision: m.revision ?? null } : null;
  };
  const sectionPayload = section
    ? {
        id: section.id,
        family: section.family,
        thicknessM: section.thicknessM,
        material: matPayload(section.materialId),
        layers: section.layers?.map((l) => ({ id: l.id, thicknessM: l.thicknessM, material: matPayload(l.materialId) })) ?? null,
      }
    : null;

  const memberConns = surface.connections
    .filter((c) => c.confirmation === "confirmed" && c.target.kind === "member")
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => {
      const m = membersById.get(c.target.id);
      const sn = m && nodesById.get(m.startNodeId);
      const en = m && nodesById.get(m.endNodeId);
      return {
        id: c.id,
        memberId: c.target.id,
        domain: c.domain,
        memberInterval: c.memberInterval ?? [0, 1],
        eccentricityM: c.eccentricityM ?? [0, 0, 0],
        continuity: c.continuity,
        memberType: m?.type ?? null,
        startPos: sn?.position ?? null,
        endPos: en?.position ?? null,
      };
    });

  const payload = {
    surface: {
      id: surface.id,
      confirmation: surface.confirmation,
      frame: surface.frame,
      outer: surface.outer,
      openings: surface.openings
        .filter((o) => o.kind === "through" && o.confirmation === "confirmed")
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((o) => ({ id: o.id, loop: o.loop })),
    },
    section: sectionPayload,
    memberConns,
    load: {
      id: load.id,
      caseId: load.caseId ?? null,
      target: load.target,
      frame: load.frame,
      action: load.action,
      active: load.active !== false,
      transfer: load.transfer ?? null,
      sourceActionId: load.sourceActionId ?? null,
      declared: load.declared ?? null,
    },
    policy,
  };
  return "ltr-dep:" + stableHash(JSON.stringify(payload));
}

export function buildProvenanceRecord(result: {
  readonly load: StructuralLoad;
  readonly surface: PlanarStructuralSurface;
  readonly requestedStrategy: LoadProvenanceRecord["requestedStrategy"];
  readonly resolvedStrategy: LoadProvenanceRecord["resolvedStrategy"];
  readonly activeRepresentation: LoadProvenanceRecord["activeRepresentation"];
  readonly equivalentMemberLoads: SurfaceLoadTransferResult["equivalentMemberLoads"];
  readonly femDescriptor?: SurfaceLoadTransferResult["femDescriptor"];
  readonly conservation: SurfaceLoadTransferResult["conservation"];
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
  readonly dependencyFingerprint: string;
}): LoadProvenanceRecord {
  const receiverMemberIds = [...new Set(result.equivalentMemberLoads.map((l) => l.receiverMemberId))].sort();
  return {
    sourceLoadId: result.load.id,
    sourceLoadLabel: result.load.label,
    sourceSurfaceId: result.surface.id,
    sourceSurfaceLabel: result.surface.label,
    caseId: result.load.caseId,
    origin: result.load.provenance.origin,
    requestedStrategy: result.requestedStrategy,
    resolvedStrategy: result.resolvedStrategy,
    activeRepresentation: result.activeRepresentation,
    receiverMemberIds,
    derivedMemberLoadIds: result.equivalentMemberLoads.map((l) => l.id),
    femDescriptorId: result.femDescriptor?.id,
    sourceForceNormN: magnitude(result.conservation.sourceForceN),
    transferredForceNormN: magnitude(result.conservation.transferredForceN),
    unassignedForceNormN: magnitude(result.conservation.unassignedForceN),
    conservationStatus: result.conservation.status,
    assumptions: result.assumptions,
    limitations: result.limitations,
    dependencyFingerprint: result.dependencyFingerprint,
  };
}

/**
 * Builds the explicit traceable LoadDependencyGraph (LTR-12) connecting every
 * surface, opening, section, material, source load, load case, strategy, supporting
 * member, derived member load, and FEM descriptor.
 */
export function buildLoadDependencyGraph(
  results: readonly SurfaceLoadTransferResult[],
  surfacesById: ReadonlyMap<string, PlanarStructuralSurface>,
  sectionsById: ReadonlyMap<string, SurfaceSection>,
): LoadDependencyGraph {
  const nodesMap = new Map<string, DependencyNode>();
  const edgeKeys = new Set<string>();
  const edges: DependencyEdge[] = [];
  const dependents = new Map<string, Set<string>>();

  const addNode = (kind: DependencyNode["kind"], entityId: string): string => {
    const id = `${kind}:${entityId}`;
    if (!nodesMap.has(id)) nodesMap.set(id, { id, kind, entityId });
    return id;
  };
  const addEdge = (from: string, to: string, relation: DependencyEdge["relation"], entityIdFrom?: string, derivedTarget?: string) => {
    const key = `${from}|${to}|${relation}`;
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push({ from, to, relation });
    }
    if (entityIdFrom && derivedTarget) {
      let set = dependents.get(entityIdFrom);
      if (!set) {
        set = new Set();
        dependents.set(entityIdFrom, set);
      }
      set.add(derivedTarget);
    }
  };

  for (const res of results) {
    const surfNode = addNode("surface", res.surfaceId);
    const loadNode = addNode("source-load", res.loadId);
    const stratNode = addNode("strategy", `${res.loadId}:${res.resolvedStrategy}`);
    addEdge(surfNode, loadNode, "hosts", res.surfaceId, res.loadId);
    addEdge(stratNode, loadNode, "configures");

    if (res.caseId) {
      const caseNode = addNode("load-case", res.caseId);
      addEdge(caseNode, loadNode, "groups", res.caseId, res.loadId);
    }

    const surface = surfacesById.get(res.surfaceId);
    if (surface) {
      for (const op of surface.openings) {
        if (op.kind === "through" && op.confirmation === "confirmed") {
          const opNode = addNode("opening", op.id);
          addEdge(opNode, loadNode, "clips", op.id, res.loadId);
        }
      }
      if (surface.sectionId) {
        const secNode = addNode("surface-section", surface.sectionId);
        addEdge(secNode, surfNode, "characterizes", surface.sectionId, res.loadId);
        const section = sectionsById.get(surface.sectionId);
        if (section?.materialId) {
          const matNode = addNode("material", section.materialId);
          addEdge(matNode, secNode, "characterizes", section.materialId, res.loadId);
        }
        for (const layer of section?.layers ?? []) {
          if (layer.materialId) {
            const matNode = addNode("material", layer.materialId);
            addEdge(matNode, secNode, "characterizes", layer.materialId, res.loadId);
          }
        }
      }
    }

    for (const sup of res.eligibleSupports) {
      const memNode = addNode("supporting-member", sup.memberId);
      addEdge(memNode, surfNode, "supports", sup.memberId, res.loadId);
    }

    for (const eq of res.equivalentMemberLoads) {
      const eqNode = addNode("derived-member-load", eq.id);
      addEdge(loadNode, eqNode, "derives", res.loadId, eq.id);
      addEdge(surfNode, eqNode, "derives", res.surfaceId, eq.id);
      const recvNode = addNode("supporting-member", eq.receiverMemberId);
      addEdge(eqNode, recvNode, "projects", eq.receiverMemberId, eq.id);
    }

    if (res.femDescriptor) {
      const femNode = addNode("fem-descriptor", res.femDescriptor.id);
      addEdge(loadNode, femNode, "projects", res.loadId, res.femDescriptor.id);
      addEdge(surfNode, femNode, "projects", res.surfaceId, res.femDescriptor.id);
    }
  }

  const dependentsByEntity = new Map<string, readonly string[]>();
  for (const [k, set] of dependents) dependentsByEntity.set(k, [...set].sort());

  return {
    nodes: [...nodesMap.values()].sort((a, b) => a.id.localeCompare(b.id)),
    edges,
    dependentsByEntity,
  };
}
