import type { Provenance, StructuralModel, StructuralProject } from "../model.ts";
import type { ValidationOrigin } from "./types.ts";

/**
 * Deterministic 64-bit FNV-1a hash (split into two 32-bit halves) for stable,
 * order-independent fingerprints and diagnostic IDs with zero random or timestamp inputs.
 */
export function stableHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 0xff) << 8);
    h2 = Math.imul(h2, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function canonicalValue(value: unknown): unknown {
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "__NaN__";
    if (value === Infinity) return "__Inf__";
    if (value === -Infinity) return "__-Inf__";
    return Object.is(value, -0) ? 0 : value;
  }
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry !== undefined) sorted[key] = canonicalValue(entry);
    }
    return sorted;
  }
  return value;
}

function sortedById<T extends { readonly id: string }>(items: readonly T[] | undefined): readonly unknown[] {
  if (!items?.length) return [];
  return [...items]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((item) => canonicalValue(item));
}

/**
 * Computes a deterministic, entity-order-invariant fingerprint of a StructuralModel
 * within its StructuralProject. Reordering arrays of nodes, members, sections, etc.
 * produces the exact same fingerprint.
 */
export function computeModelFingerprint(project: StructuralProject, model: StructuralModel): string {
  const canonicalPayload = {
    schemaVersion: project.schemaVersion,
    units: project.units,
    coordinateSystem: project.coordinateSystem,
    toleranceM: canonicalValue(project.toleranceM),
    sources: sortedById(project.sources),
    modelId: model.id,
    nodes: sortedById(model.nodes),
    members: sortedById(model.members),
    surfaces: sortedById(model.surfaces.map((surface) => surface.type !== "planar" ? surface : ({ ...surface,
      openings: sortedById(surface.openings), connections: sortedById(surface.connections), boundaries: sortedById(surface.boundaries),
    }))),
    surfaceSections: sortedById(model.surfaceSections),
    sections: sortedById(model.sections),
    materials: sortedById(model.materials),
    connections: sortedById(model.connections),
    rigidLinks: sortedById(model.rigidLinks),
    supports: sortedById(model.supports),
    releases: sortedById(model.releases),
    loadCases: sortedById(model.loadCases),
    loads: sortedById(model.loads),
    combinations: sortedById(model.combinations),
    groups: sortedById(model.groups),
    physicalAssociations: [...model.physicalAssociations]
      .map((a) => canonicalValue(a))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    retained: sortedById(model.retained),
    importDiagnostics: [...model.importDiagnostics]
      .map((d) => canonicalValue(d))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  };
  return "fp:" + stableHash(JSON.stringify(canonicalPayload));
}

/**
 * Granular domain fingerprints for incremental invalidation (V0.4.1):
 * - Visual changes (material color, group visibility/color, labels) do NOT change topological/kinematic hashes.
 * - Material/section edits change mechanicalFingerprint without rebuilding the connectivity graph.
 */
export function computeTopologicalFingerprint(model: StructuralModel): string {
  const payload = {
    nodes: [...model.nodes]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((n) => [n.id, canonicalValue(n.position)]),
    members: [...model.members]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((m) => [
        m.id,
        m.startNodeId,
        m.endNodeId,
        m.type,
        canonicalValue(m.endOffsetsM ?? null),
        m.endOffsetsFrame ?? "global",
      ]),
    surfaces: sortedById(model.surfaces.map((surface) => surface.type !== "planar" ? { id: surface.id } : ({
      id: surface.id, behavior: surface.behavior, frame: surface.frame, outer: surface.outer, confirmation: surface.confirmation,
      openings: sortedById(surface.openings.map(({ id, loop, kind, confirmation }) => ({ id, loop, kind, confirmation }))),
      connections: sortedById(surface.connections.map(({ id, target, domain, targetDomain, memberInterval, eccentricityM, continuity,
        confirmation, conditions, frame }) => ({ id, target, domain, targetDomain, memberInterval, eccentricityM, continuity, confirmation, conditions, frame }))),
      boundaries: sortedById(surface.boundaries.map(({ id, kind, domain, conditions, frame }) => ({ id, kind, domain, conditions, frame }))),
    }))),
    connections: [...model.connections]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => [c.id, c.nodeId, c.memberId, c.end ?? null, c.status]),
    rigidLinks: [...(model.rigidLinks ?? [])]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((rl) => [rl.id, rl.masterNodeId, rl.slaveNodeId, rl.kind, [...rl.dofs].sort(), canonicalValue(rl.eccentricityM ?? null)]),
  };
  return "topo:" + stableHash(JSON.stringify(payload));
}

export function computeKinematicFingerprint(model: StructuralModel): string {
  const payload = {
    topo: computeTopologicalFingerprint(model),
    supports: [...model.supports]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((s) => [s.id, s.target.kind, s.target.id, canonicalValue(s.conditions), canonicalValue(s.frame ?? null)]),
    releases: [...model.releases]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((r) => [r.id, r.memberId, r.end, canonicalValue(r.conditions)]),
    rigidLinks: [...(model.rigidLinks ?? [])]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((rl) => [rl.id, rl.masterNodeId, rl.slaveNodeId, rl.kind, [...rl.dofs].sort(), canonicalValue(rl.frame), canonicalValue(rl.eccentricityM ?? null)]),
    memberFrames: [...model.members]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((m) => [m.id, canonicalValue(m.referenceZ ?? null), canonicalValue(m.rollRad ?? 0)]),
  };
  return "kin:" + stableHash(JSON.stringify(payload));
}

export function computeMechanicalFingerprint(model: StructuralModel): string {
  const payload = {
    kin: computeKinematicFingerprint(model),
    sections: sortedById(model.sections),
    surfaceSections: sortedById(model.surfaceSections),
    materials: [...model.materials]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((m) => ({
        id: m.id,
        constitutiveModel: m.constitutiveModel ?? null,
        elastic: canonicalValue(m.elastic ?? null),
        densityKgM3: canonicalValue(m.densityKgM3 ?? null),
        thermalExpansionPerK: canonicalValue(m.thermalExpansionPerK ?? null),
      })),
    loads: sortedById(model.loads),
    loadCases: sortedById(model.loadCases),
    combinations: sortedById(model.combinations),
  };
  return "mech:" + stableHash(JSON.stringify(payload));
}

/**
 * Generates a stable, deterministic diagnostic issue ID independent of entity order
 * and execution timestamps.
 */
export function deterministicIssueId(
  ruleId: string,
  entityIds: readonly string[],
  discriminator = "",
): string {
  const sortedIds = [...new Set(entityIds)].sort((a, b) => a.localeCompare(b));
  return `${ruleId}:${stableHash(JSON.stringify([ruleId, sortedIds, discriminator]))}`;
}

export function deterministicFixId(issueId: string, actionKey: string): string {
  return `fix:${stableHash(JSON.stringify([issueId, actionKey]))}`;
}

export function provenanceToOrigin(provenance?: Provenance): ValidationOrigin {
  switch (provenance?.origin) {
    case "ifc-declared":
    case "ifc-derived":
      return "ifc";
    case "user":
      return "user";
    case "parametric":
      return "parametric";
    case "catalog":
      return "catalog";
    case "cad":
      return "cad";
    case "computed":
      return "derived";
    case "assumed":
      return "assumed";
    default:
      return "unknown";
  }
}
