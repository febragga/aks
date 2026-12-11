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
    surfaces: sortedById(model.surfaces),
    sections: sortedById(model.sections),
    materials: sortedById(model.materials),
    connections: sortedById(model.connections),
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
