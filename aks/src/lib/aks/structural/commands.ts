import {
  add,
  cleanZero,
  distance,
  dot,
  finiteVector,
  lerp,
  normalized,
  projectPointOnSegment,
  reflectPointAcrossPlane,
  reflectVectorAcrossPlane,
  rotatePointAroundAxis,
  rotateVectorAroundAxis,
  scale,
  subtract,
} from "./geometry.ts";
import { materializeGeneratedStructure, validateGeneratorSpec, type GeneratorSpec } from "./generators.ts";
import {
  userProvenance,
  type DegreeOfFreedom,
  type Entity,
  type EntityModification,
  type Frame,
  type MemberType,
  type Provenance,
  type RigidLinkKind,
  type SectionDefinition,
  type StructuralDiagnostic,
  type StructuralGroup,
  type StructuralMaterial,
  type StructuralMember,
  type StructuralModel,
  type StructuralNode,
  type StructuralProject,
  type StructuralRigidLink,
  type StructuralSection,
  type Vector,
} from "./model.ts";
import { structuralQuery } from "./query.ts";
import { evaluateSection, hasSectionGeometry } from "./sections/engine.ts";
import { copyMaterial, isImportedMaterial, materialCanBeAuthored } from "./materials/library.ts";
import { isMaterialDocument } from "./serialization.ts";
import { editLoadModel, type LoadsCommand } from "./loads/commands.ts";
import { splitMemberActions } from "./loads/split.ts";
import { duplicateActions, poseActions } from "./loads/poses.ts";
import { reflectComponents } from "./loads/coordinates.ts";
import { editSurfaceModel, preservesSurfaceReferences, type SurfaceCommand } from "./surfaces/commands.ts";
import {
  computeModelChangeSet,
  type StructuralChangeSet,
  type TransactionRecord,
} from "./transactions.ts";

export const MAX_ARRAY_ENTITIES = 20_000;

export type ArraySpec =
  | {
      readonly kind: "linear";
      readonly count: number;
      readonly delta: Vector;
      readonly includeOriginal: boolean;
    }
  | {
      readonly kind: "rectangular";
      readonly countX: number;
      readonly countY: number;
      readonly stepX: Vector;
      readonly stepY: Vector;
      readonly includeOriginal: boolean;
    }
  | {
      readonly kind: "spatial";
      readonly countX: number;
      readonly countY: number;
      readonly countZ: number;
      readonly stepX: Vector;
      readonly stepY: Vector;
      readonly stepZ: Vector;
      readonly includeOriginal: boolean;
    }
  | {
      readonly kind: "polar";
      readonly center: Vector;
      readonly axis: Vector;
      readonly count: number;
      readonly angleRad: number;
      readonly includeOriginal: boolean;
    };

export type SplitMode =
  | { readonly kind: "midpoint" }
  | { readonly kind: "parameter"; readonly t: number }
  | { readonly kind: "parameters"; readonly ts: readonly number[] }
  | { readonly kind: "distance"; readonly distanceM: number }
  | { readonly kind: "point"; readonly point: Vector }
  | { readonly kind: "existing-node"; readonly nodeId: string }
  | { readonly kind: "equal-segments"; readonly segments: number };

export type MergeTargetPolicy =
  | { readonly kind: "first" }
  | { readonly kind: "last" }
  | { readonly kind: "target"; readonly nodeId: string }
  | { readonly kind: "centroid" };

export interface PolylinePointInput {
  readonly position: Vector;
  readonly existingNodeId?: string;
  readonly splitMemberId?: string;
}

export type StructuralCommand =
  | SurfaceCommand
  | LoadsCommand
  | { readonly type: "create-material"; readonly material: StructuralMaterial }
  | { readonly type: "update-material" | "replace-material-definition"; readonly id: string; readonly expectedRevision: number; readonly material: StructuralMaterial }
  | { readonly type: "duplicate-material"; readonly id: string; readonly newId: string; readonly label: string }
  | { readonly type: "delete-material"; readonly id: string; readonly replacementId?: string }
  | { readonly type: "assign-material"; readonly memberIds: readonly string[]; readonly materialId?: string }
  | { readonly type: "restore-imported-material"; readonly memberIds: readonly string[] }
  | { readonly type: "create-section"; readonly section: StructuralSection }
  | { readonly type: "update-section"; readonly id: string; readonly label: string; readonly definition?: SectionDefinition;
      readonly customGeometry?: Pick<StructuralSection, "customImport" | "insertionM"> & { readonly geometry: NonNullable<StructuralSection["geometry"]> };
      readonly expectedRevision: number }
  | { readonly type: "duplicate-section"; readonly id: string; readonly newId: string; readonly label: string }
  | { readonly type: "delete-section"; readonly id: string; readonly replacementId?: string }
  | { readonly type: "assign-section"; readonly memberIds: readonly string[]; readonly sectionId?: string }
  | { readonly type: "rotate-section"; readonly memberIds: readonly string[]; readonly radians: number }
  | { readonly type: "create-node"; readonly id: string; readonly position: Vector; readonly label: string }
  | { readonly type: "update-node"; readonly id: string; readonly position: Vector }
  | {
      readonly type: "create-member";
      readonly id: string;
      readonly startNodeId: string;
      readonly endNodeId: string;
      readonly label: string;
      readonly memberType?: MemberType;
      readonly sectionId?: string;
      readonly materialId?: string;
    }
  | {
      readonly type: "create-polyline";
      readonly points: readonly PolylinePointInput[];
      readonly closed?: boolean;
      readonly memberType?: MemberType;
      readonly sectionId?: string;
      readonly materialId?: string;
    }
  | { readonly type: "delete-node" | "delete-member"; readonly id: string }
  | {
      readonly type: "delete-entities";
      readonly entityIds: readonly string[];
      readonly dependencyPolicy?: "abort" | "cascade-members";
    }
  | {
      readonly type: "move-entities";
      readonly entityIds: readonly string[];
      readonly delta: Vector;
    }
  | {
      readonly type: "copy-entities";
      readonly entityIds: readonly string[];
      readonly delta: Vector;
    }
  | {
      readonly type: "rotate-entities";
      readonly entityIds: readonly string[];
      readonly center: Vector;
      readonly axis: Vector;
      readonly angleRad: number;
    }
  | {
      readonly type: "mirror-entities";
      readonly entityIds: readonly string[];
      readonly planeOrigin: Vector;
      readonly planeNormal: Vector;
      readonly keepOriginal: boolean;
    }
  | {
      readonly type: "array-entities";
      readonly entityIds: readonly string[];
      readonly spec: ArraySpec;
    }
  | {
      readonly type: "split-member";
      readonly memberId: string;
      readonly mode: SplitMode;
      readonly convertCoincidentPointLoadsToNodal?: boolean;
    }
  | {
      readonly type: "merge-nodes";
      readonly nodeIds: readonly string[];
      readonly policy: MergeTargetPolicy;
      readonly removeDuplicateMembers?: boolean;
      readonly deduplicateIdenticalSupports?: boolean;
      readonly retargetCompatibleNodalLoads?: boolean;
      readonly aggregateCompatibleNodalLoads?: boolean;
    }
  | {
      readonly type: "create-rigid-link";
      readonly id: string;
      readonly label: string;
      readonly masterNodeId: string;
      readonly slaveNodeId: string;
      readonly kind: RigidLinkKind;
      readonly dofs: readonly DegreeOfFreedom[];
      readonly frame?: "global" | "local" | Frame;
      readonly eccentricityM?: Vector;
      readonly notes?: string;
    }
  | {
      readonly type: "update-rigid-link";
      readonly id: string;
      readonly label?: string;
      readonly masterNodeId?: string;
      readonly slaveNodeId?: string;
      readonly kind?: RigidLinkKind;
      readonly dofs?: readonly DegreeOfFreedom[];
      readonly frame?: "global" | "local" | Frame;
      readonly eccentricityM?: Vector;
      readonly notes?: string;
    }
  | {
      readonly type: "delete-rigid-link";
      readonly id: string;
    }
  | {
      readonly type: "set-member-end-offsets";
      readonly memberId: string;
      readonly endOffsetsM?: Readonly<{ start?: Vector; end?: Vector }>;
      readonly endOffsetsFrame?: "global" | "local";
    }
  | {
      readonly type: "connect-intersection";
      readonly memberIds: readonly string[];
      readonly point: Vector;
      readonly existingNodeId?: string;
    }
  | {
      readonly type: "rename-entity";
      readonly id: string;
      readonly label: string;
    }
  | {
      readonly type: "renumber-entities";
      readonly kind: "nodes" | "members" | "both";
      readonly nodePrefix?: string;
      readonly memberPrefix?: string;
      readonly padWidth?: number;
      readonly entityIds?: readonly string[];
    }
  | {
      readonly type: "create-group";
      readonly id: string;
      readonly label: string;
      readonly entityIds?: readonly string[];
      readonly color?: string;
    }
  | {
      readonly type: "rename-group";
      readonly groupId: string;
      readonly label: string;
    }
  | {
      readonly type: "delete-group";
      readonly groupId: string;
    }
  | {
      readonly type: "assign-group";
      readonly groupId: string;
      readonly entityIds: readonly string[];
    }
  | {
      readonly type: "remove-from-group";
      readonly groupId: string;
      readonly entityIds: readonly string[];
    }
  | {
      readonly type: "set-group-visibility";
      readonly groupId: string;
      readonly visible: boolean;
    }
  | {
      readonly type: "restore-ifc-entity";
      readonly entityId: string;
    }
  | {
      readonly type: "generate-structure";
      readonly spec: GeneratorSpec;
      readonly sectionId?: string;
      readonly materialId?: string;
    };

export type CommandError =
  | "unknown-model"
  | "read-only"
  | "duplicate-id"
  | "missing-entity"
  | "invalid-position"
  | "short-member"
  | "has-dependencies"
  | "empty-selection"
  | "invalid-parameters"
  | "invalid-axis"
  | "invalid-plane"
  | "entity-limit-exceeded"
  | "non-transferable-property"
  | "conflicting-boundary-condition"
  | "merge-creates-degenerate-member"
  | "not-modified"
  | "stale-section" | "stale-material";

export type CommandResult =
  | { readonly project: StructuralProject; readonly error?: never }
  | { readonly project?: never; readonly error: CommandError };

export type CommandExecutionResult =
  | {
      readonly ok: true;
      readonly project: StructuralProject;
      readonly changeSet: StructuralChangeSet;
      readonly record: TransactionRecord;
      readonly createdIds: readonly string[];
      readonly affectedIds: readonly string[];
      readonly diagnostics: readonly StructuralDiagnostic[];
    }
  | {
      readonly ok: false;
      readonly error: CommandError;
      readonly diagnostics: readonly StructuralDiagnostic[];
    };

function makeUniqueId(used: Set<string>): string {
  let id = crypto.randomUUID() as string;
  while (used.has(id)) id = crypto.randomUUID() as string;
  used.add(id);
  return id;
}

function nextSequentialLabel(prefix: string, usedLabels: Set<string>, startIndex = 1, padWidth = 3): string {
  let n = startIndex;
  let candidate = `${prefix}${String(n).padStart(padWidth, "0")}`;
  while (usedLabels.has(candidate)) {
    n++;
    candidate = `${prefix}${String(n).padStart(padWidth, "0")}`;
  }
  usedLabels.add(candidate);
  return candidate;
}

function collectUsedIds(project: StructuralProject): Set<string> {
  const ids = new Set<string>([project.id, project.revisionId, ...project.sources.map((s) => s.id)]);
  for (const m of project.models) {
    ids.add(m.id);
    for (const n of m.nodes) ids.add(n.id);
    for (const mb of m.members) ids.add(mb.id);
    for (const s of m.surfaces) {
      ids.add(s.id);
      if (s.type === "planar") for (const item of [...s.openings, ...s.connections, ...s.boundaries]) ids.add(item.id);
    }
    for (const section of m.surfaceSections ?? []) ids.add(section.id);
    for (const sec of m.sections) ids.add(sec.id);
    for (const mat of m.materials) ids.add(mat.id);
    for (const c of m.connections) ids.add(c.id);
    for (const sup of m.supports) ids.add(sup.id);
    for (const rel of m.releases) ids.add(rel.id);
    for (const lc of m.loadCases) ids.add(lc.id);
    for (const l of m.loads) ids.add(l.id);
    for (const comb of m.combinations) ids.add(comb.id);
    for (const r of m.retained) ids.add(r.id);
    for (const rl of m.rigidLinks ?? []) ids.add(rl.id);
    for (const g of m.groups ?? []) ids.add(g.id);
  }
  return ids;
}

function isIfcProvenance(provenance: Provenance): boolean {
  return provenance.origin === "ifc-declared" || provenance.origin === "ifc-derived";
}

function recordIfcNodeModification(
  modifications: Map<string, EntityModification>,
  originalNode: StructuralNode,
  reason: string
) {
  if (!isIfcProvenance(originalNode.provenance) || modifications.has(originalNode.id)) return;
  modifications.set(originalNode.id, {
    entityId: originalNode.id,
    kind: "node",
    original: { label: originalNode.label, position: [...originalNode.position] },
    modifiedAt: new Date().toISOString(),
    reason,
  });
}

function recordIfcMemberModification(
  modifications: Map<string, EntityModification>,
  originalMember: StructuralMember,
  reason: string
) {
  if (!isIfcProvenance(originalMember.provenance)) return;
  const earlier = modifications.get(originalMember.id);
  const sectionAssignment = {
    ...(originalMember.sectionId !== undefined && { sectionId: originalMember.sectionId }),
    ...(originalMember.sectionRotationRad !== undefined && { rotationRad: originalMember.sectionRotationRad }),
    ...(originalMember.sectionReflected !== undefined && { reflected: originalMember.sectionReflected }),
  };
  const materialAssignment = { ...(originalMember.materialId !== undefined && { materialId: originalMember.materialId }) };
  if (earlier) {
    if (earlier.original.sectionAssignment && earlier.original.materialAssignment) return;
    modifications.set(originalMember.id, { ...earlier, original: { ...earlier.original,
      sectionAssignment: earlier.original.sectionAssignment ?? sectionAssignment,
      materialAssignment: earlier.original.materialAssignment ?? materialAssignment } });
    return;
  }
  modifications.set(originalMember.id, {
    entityId: originalMember.id,
    kind: "member",
    original: {
      label: originalMember.label,
      startNodeId: originalMember.startNodeId,
      endNodeId: originalMember.endNodeId,
      type: originalMember.type,
      referenceZ: originalMember.referenceZ ? [...originalMember.referenceZ] : undefined,
      rollRad: originalMember.rollRad,
      sectionAssignment,
      materialAssignment,
    },
    modifiedAt: new Date().toISOString(),
    reason,
  });
}

function resolveAffectedNodesAndMembers(
  model: StructuralModel,
  entityIds: readonly string[]
): {
  nodeIds: Set<string>;
  selectedMemberIds: Set<string>;
  unselectedAdjacentMemberIds: Set<string>;
} {
  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const memberById = new Map(model.members.map((m) => [m.id, m]));
  const nodeIds = new Set<string>();
  const selectedMemberIds = new Set<string>();

  for (const id of entityIds) {
    if (nodeById.has(id)) {
      nodeIds.add(id);
    } else {
      const m = memberById.get(id);
      if (m) {
        selectedMemberIds.add(m.id);
        nodeIds.add(m.startNodeId);
        nodeIds.add(m.endNodeId);
      }
    }
  }

  const unselectedAdjacentMemberIds = new Set<string>();
  for (const m of model.members) {
    if (selectedMemberIds.has(m.id)) continue;
    if (nodeIds.has(m.startNodeId) || nodeIds.has(m.endNodeId)) {
      unselectedAdjacentMemberIds.add(m.id);
    }
  }

  return { nodeIds, selectedMemberIds, unselectedAdjacentMemberIds };
}

function memberHasNonTransferableData(model: StructuralModel, memberId: string): string[] {
  const reasons: string[] = [];
  if (model.loads.some((l) => l.target.kind === "member" && l.target.id === memberId)) reasons.push("member-loads");
  if (model.releases.some((r) => r.memberId === memberId)) reasons.push("member-releases");
  if (model.connections.some((c) => c.memberId === memberId)) reasons.push("member-connections");
  if (model.supports.some((s) => s.target.kind === "member" && s.target.id === memberId)) reasons.push("member-supports");
  const member = model.members.find((m) => m.id === memberId);
  if (member?.unresolvedEndOffsets || member?.endOffsetsM?.start || member?.endOffsetsM?.end) reasons.push("end-offsets");
  return reasons;
}

function finalizeModel(
  project: StructuralProject,
  beforeModel: StructuralModel,
  afterModel: StructuralModel,
  commandType: string,
  summaryKey: string,
  summaryParams: Record<string, string | number> | undefined,
  createdIds: readonly string[],
  affectedIds: readonly string[],
  diagnostics: readonly StructuralDiagnostic[]
): CommandExecutionResult {
  if (!preservesSurfaceReferences(beforeModel, afterModel, project.toleranceM))
    return { ok: false, error: "has-dependencies", diagnostics };
  const nextProject: StructuralProject = {
    ...project,
    models: project.models.map((m) => (m.id === beforeModel.id ? afterModel : m)),
  };
  const changeSet = computeModelChangeSet(beforeModel, afterModel);
  const record: TransactionRecord = {
    id: crypto.randomUUID() as string,
    commandType,
    summaryKey,
    summaryParams,
    changeSet,
    timestamp: Date.now(),
  };
  return {
    ok: true,
    project: nextProject,
    changeSet,
    record,
    createdIds,
    affectedIds,
    diagnostics,
  };
}

function copyProvenance(original: Provenance): Provenance {
  // Never copy IFC GlobalIds or external SourceReferences into duplicated entities
  return {
    origin: "user",
    method: isIfcProvenance(original) ? "copy-from-ifc-derived" : "copy",
  };
}

function validateModelLengths(
  nodes: readonly StructuralNode[],
  members: readonly StructuralMember[],
  toleranceM: number
): boolean {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const m of members) {
    const a = byId.get(m.startNodeId);
    const b = byId.get(m.endNodeId);
    if (!a || !b) return false;
    const len = distance(a.position, b.position);
    if (!Number.isFinite(len) || len <= toleranceM) return false;
  }
  return true;
}

export function executeStructuralCommand(
  project: StructuralProject,
  modelId: string,
  command: StructuralCommand
): CommandExecutionResult {
  const model = project.models.find(({ id }) => id === modelId);
  if (!model) return { ok: false, error: "unknown-model", diagnostics: [] };

  const tol = project.toleranceM;
  const query = structuralQuery(model, tol);
  const usedIds = collectUsedIds(project);
  const usedNodeLabels = new Set(model.nodes.map((n) => n.label));
  const usedMemberLabels = new Set(model.members.map((m) => m.label));
  const modifications = new Map<string, EntityModification>(
    (model.modifications ?? []).map((mod) => [mod.entityId, mod])
  );
  const diagnostics: StructuralDiagnostic[] = [];
  function membersWithBothNodes(nodeIds: ReadonlySet<string>) {
    return new Set(model!.members.filter(({ startNodeId, endNodeId }) =>
      nodeIds.has(startNodeId) && nodeIds.has(endNodeId)).map(({ id }) => id));
  }
  if ((command.type === "create-member" || command.type === "create-polyline" || command.type === "generate-structure")
    && command.materialId !== undefined && !query.getMaterial(command.materialId)) {
    return { ok: false, error: "missing-entity", diagnostics };
  }
  if ((command.type === "create-member" || command.type === "create-polyline" || command.type === "generate-structure")
    && command.sectionId) {
    const section = query.getSection(command.sectionId);
    if (!section || !hasSectionGeometry(evaluateSection(section))) return { ok: false, error: "invalid-parameters", diagnostics };
  }

  const withModifications = (base: StructuralModel): StructuralModel => {
    const mods = [...modifications.values()];
    if (mods.length === 0) {
      const next = { ...base };
      delete (next as { modifications?: readonly EntityModification[] }).modifications;
      return next;
    }
    return { ...base, modifications: mods };
  };

  switch (command.type) {
    case "create-surface":
    case "update-surface":
    case "delete-surface":
    case "create-surface-section":
    case "update-surface-section":
    case "delete-surface-section":
    case "reframe-surface": {
      const edited = editSurfaceModel(model, command, usedIds, tol);
      if (typeof edited === "string") return { ok: false, error: edited, diagnostics };
      return finalizeModel(project, model, edited.model, command.type, command.type, undefined,
        edited.created ? [edited.id] : [], [edited.id], diagnostics);
    }
    case "set-support":
    case "remove-support":
    case "set-member-release":
    case "remove-member-release":
    case "create-load":
    case "edit-load":
    case "delete-load":
    case "assign-load":
    case "reassign-load-case":
    case "create-self-weight":
    case "edit-self-weight":
    case "delete-self-weight":
    case "create-load-case":
    case "edit-load-case":
    case "delete-load-case":
    case "duplicate-load-case":
    case "order-load-cases":
    case "create-load-combination":
    case "edit-load-combination":
    case "delete-load-combination":
    case "duplicate-load-combination":
    case "order-load-combinations": {
      const edited = editLoadModel(model, command, () => makeUniqueId(usedIds), tol);
      if (typeof edited === "string") return { ok: false, error: edited, diagnostics };
      return finalizeModel(project, model, edited.model, command.type, "cmd.transaction", undefined,
        edited.created, edited.affected, diagnostics);
    }
    case "create-material":
    case "update-material":
    case "replace-material-definition":
    case "duplicate-material": {
      const existing = command.type === "create-material" ? undefined : query.getMaterial(command.id);
      if (command.type !== "create-material" && !existing) return { ok: false, error: "missing-entity", diagnostics };
      const editing = command.type === "update-material" || command.type === "replace-material-definition";
      let material: StructuralMaterial;
      if (command.type === "duplicate-material") {
        material = copyMaterial(existing!, command.newId, command.label.trim());
      } else if (editing) {
        if ((existing!.revision ?? 0) !== command.expectedRevision) return { ok: false, error: "stale-material", diagnostics };
        if (isImportedMaterial(existing!)) return { ok: false, error: "read-only", diagnostics };
        const replacement = command.type === "replace-material-definition" ? copyMaterial(command.material, existing!.id) : command.material;
        material = { ...replacement, id: existing!.id, label: replacement.label.trim(), revision: command.expectedRevision + 1,
          ...(command.type === "update-material" && { provenance: existing!.provenance, declared: existing!.declared,
            composition: existing!.composition, ifcAttributes: existing!.ifcAttributes }) };
      } else {
        material = { ...command.material, label: command.material.label.trim(), revision: 1 };
      }
      if (!editing && usedIds.has(material.id)) return { ok: false, error: "duplicate-id", diagnostics };
      if (!isMaterialDocument(material) || isImportedMaterial(material)
        || (command.type !== "duplicate-material" && !materialCanBeAuthored(material)
          && !(command.type === "create-material" && material.provenance.method === "copy-from-ifc-material"))) {
        return { ok: false, error: "invalid-parameters", diagnostics };
      }
      const safe = structuredClone(material);
      const materials = editing ? model.materials.map((item) => item.id === safe.id ? safe : item) : [...model.materials, safe];
      return finalizeModel(project, model, { ...model, materials }, command.type, command.type,
        { label: safe.label }, editing ? [] : [safe.id], [safe.id, ...query.getMaterialMembers(safe.id).map(({ id }) => id)], diagnostics);
    }
    case "delete-material":
    case "assign-material":
    case "restore-imported-material": {
      const deleting = command.type === "delete-material";
      const restoring = command.type === "restore-imported-material";
      const existing = deleting ? query.getMaterial(command.id) : undefined;
      if (deleting && !existing) return { ok: false, error: "missing-entity", diagnostics };
      if (existing && isImportedMaterial(existing)) return { ok: false, error: "read-only", diagnostics };
      const replacement = deleting ? command.replacementId : command.type === "assign-material" ? command.materialId : undefined;
      if (replacement !== undefined && (!query.getMaterial(replacement) || replacement === existing?.id)) {
        return { ok: false, error: "invalid-parameters", diagnostics };
      }
      const ids = new Set(deleting ? query.getMaterialMembers(command.id).map(({ id }) => id) : command.memberIds);
      const affectedSurfaceSections = deleting ? model.surfaceSections?.filter(({ materialId }) => materialId === command.id) : undefined;
      if (affectedSurfaceSections?.length && !replacement) return { ok: false, error: "has-dependencies", diagnostics };
      if (deleting && ((!replacement && ids.size) || model.modifications?.some((mod) => mod.original.materialAssignment?.materialId === command.id)
        || [...ids].some((id) => isIfcProvenance(query.getMember(id)!.provenance) && !modifications.get(id)?.original.materialAssignment))) {
        return { ok: false, error: "has-dependencies", diagnostics };
      }
      if (!deleting && !ids.size) return { ok: false, error: "empty-selection", diagnostics };
      for (const id of ids) {
        if (!query.getMember(id)) return { ok: false, error: "missing-entity", diagnostics };
        if (restoring && !modifications.get(id)?.original.materialAssignment) return { ok: false, error: "not-modified", diagnostics };
      }
      const members = ids.size ? model.members.map((member) => {
        if (!ids.has(member.id)) return member;
        if (restoring) {
          const modification = modifications.get(member.id)!;
          const { materialAssignment, ...original } = modification.original;
          const section = original.sectionAssignment;
          if (member.label === original.label && member.startNodeId === original.startNodeId && member.endNodeId === original.endNodeId
            && member.type === original.type && member.rollRad === original.rollRad
            && JSON.stringify(member.referenceZ) === JSON.stringify(original.referenceZ)
            && (!section || (member.sectionId === section.sectionId && member.sectionRotationRad === section.rotationRad
              && member.sectionReflected === section.reflected))) modifications.delete(member.id);
          else modifications.set(member.id, { ...modification, original });
          return { ...member, materialId: materialAssignment!.materialId };
        }
        if (member.materialId === replacement) return member;
        recordIfcMemberModification(modifications, member, command.type);
        return { ...member, materialId: replacement };
      }) : model.members;
      const materials = deleting ? model.materials.filter(({ id }) => id !== command.id) : model.materials;
      const surfaceSections = affectedSurfaceSections?.length ? model.surfaceSections?.map((section) =>
        section.materialId === existing?.id ? { ...section, materialId: replacement } : section) : model.surfaceSections;
      return finalizeModel(project, model, withModifications({ ...model, materials, members, ...(surfaceSections && { surfaceSections }) }), command.type, command.type, undefined,
        [], deleting ? [command.id, ...ids] : [...ids], diagnostics);
    }
    case "create-section":
    case "update-section":
    case "duplicate-section": {
      const existing = command.type !== "create-section" ? query.getSection(command.id) : undefined;
      if (command.type !== "create-section" && !existing) return { ok: false, error: "missing-entity", diagnostics };
      let section: StructuralSection;
      if (command.type === "create-section") {
        section = { ...command.section, label: command.section.label.trim(), revision: 1 };
      } else if (command.type === "duplicate-section") {
        section = { ...existing!, id: command.newId, label: command.label.trim(), revision: 1 };
        if (existing!.category === "ifc") {
          section = { ...section, category: "custom", useSourceOrigin: true,
            provenance: { ...section.provenance, method: "copy-from-ifc-profile" } };
        }
      } else {
        if ((existing!.revision ?? 0) !== command.expectedRevision) return { ok: false, error: "stale-section", diagnostics };
        if (!Number.isSafeInteger(command.expectedRevision + 1)) return { ok: false, error: "invalid-parameters", diagnostics };
        if (command.definition && existing!.category !== "parametric") return { ok: false, error: "read-only", diagnostics };
        if (command.customGeometry && existing!.category !== "custom") return { ok: false, error: "read-only", diagnostics };
        section = { ...existing!, label: command.label.trim(), revision: command.expectedRevision + 1,
          ...(command.definition ? { definition: command.definition, profileType: command.definition.family } : {}) };
        if (command.customGeometry) {
          section = { ...section, ...command.customGeometry, definition: undefined, dimensionsM: undefined, attributes: undefined,
            placement: undefined, useSourceOrigin: undefined, properties: undefined, catalog: undefined,
            profileType: command.customGeometry.customImport ? "DXF" : undefined,
            provenance: command.customGeometry.customImport ? { origin: "cad", method: "dxf-ascii-planar" } : userProvenance };
        }
      }
      const adding = command.type !== "update-section";
      if (adding && (!section.id.trim() || usedIds.has(section.id))) return { ok: false, error: "duplicate-id", diagnostics };
      if (!section.label || ((command.type === "create-section" || command.type === "update-section" && (command.definition || command.customGeometry))
        && !hasSectionGeometry(evaluateSection(section)))) return { ok: false, error: "invalid-parameters", diagnostics };
      const sections = adding ? [...model.sections, section] : model.sections.map((entry) => entry.id === section.id ? section : entry);
      return finalizeModel(project, model, { ...model, sections }, command.type, command.type, { label: section.label },
        adding ? [section.id] : [], [section.id, ...query.getSectionMembers(section.id).map(({ id }) => id)], diagnostics);
    }
    case "delete-section":
    case "assign-section":
    case "rotate-section": {
      const deleting = command.type === "delete-section";
      const section = deleting ? query.getSection(command.id) : undefined;
      if (deleting && !section) return { ok: false, error: "missing-entity", diagnostics };
      const replacementId = deleting ? command.replacementId : command.type === "assign-section" ? command.sectionId : undefined;
      if (replacementId !== undefined && (!query.getSection(replacementId) || replacementId === section?.id)) {
        return { ok: false, error: "invalid-parameters", diagnostics };
      }
      const targetIds = new Set(deleting ? query.getSectionMembers(command.id).map(({ id }) => id) : command.memberIds);
      if (deleting && (!replacementId && targetIds.size || model.modifications?.some((mod) => mod.original.sectionAssignment?.sectionId === section?.id)
        || replacementId && [...targetIds].some((id) => isIfcProvenance(query.getMember(id)!.provenance)))) {
        return { ok: false, error: "has-dependencies", diagnostics };
      }
      if (!deleting && !targetIds.size) return { ok: false, error: "empty-selection", diagnostics };
      if ([...targetIds].some((id) => !query.getMember(id))) return { ok: false, error: "missing-entity", diagnostics };
      if (command.type === "rotate-section" && (!Number.isFinite(command.radians)
        || [...targetIds].some((id) => !query.getMemberSection(id)))) return { ok: false, error: "invalid-parameters", diagnostics };
      if (replacementId && !hasSectionGeometry(evaluateSection(query.getSection(replacementId)!))) {
        return { ok: false, error: "invalid-parameters", diagnostics };
      }
      const members = targetIds.size ? model.members.map((member) => {
        if (!targetIds.has(member.id)) return member;
        const rotation = command.type === "rotate-section" ? command.radians % (2 * Math.PI) : undefined;
        if (rotation === undefined ? member.sectionId === replacementId : (member.sectionRotationRad ?? 0) === rotation) return member;
        recordIfcMemberModification(modifications, member, command.type);
        return rotation === undefined
          ? { ...member, sectionId: replacementId }
          : { ...member, sectionRotationRad: rotation };
      }) : model.members;
      const sections = deleting ? model.sections.filter((entry) => entry.id !== command.id) : model.sections;
      return finalizeModel(project, model, withModifications({ ...model, sections, members }), command.type, command.type, undefined,
        [], deleting ? [command.id, ...targetIds] : [...targetIds], diagnostics);
    }
    case "create-node": {
      if (!finiteVector(command.position)) return { ok: false, error: "invalid-position", diagnostics: [] };
      if (!command.id.trim() || !command.label.trim() || usedIds.has(command.id)) {
        return { ok: false, error: "duplicate-id", diagnostics: [] };
      }
      const pos = cleanZero(command.position);
      for (const existing of model.nodes) {
        if (distance(existing.position, pos) <= tol) {
          diagnostics.push({
            code: "coincident-nodes",
            category: "geometry",
            severity: "warning",
            entityId: command.id,
            evidence: [existing.id, tol],
            provenance: userProvenance,
          });
          break;
        }
      }
      const newNode: StructuralNode = {
        id: command.id,
        label: command.label,
        position: pos,
        provenance: userProvenance,
      };
      const after: StructuralModel = { ...model, nodes: [...model.nodes, newNode] };
      return finalizeModel(
        project, model, after, command.type, "cmd.createNode", { label: command.label },
        [command.id], [command.id], diagnostics
      );
    }

    case "update-node": {
      const node = query.getNode(command.id);
      if (!node) return { ok: false, error: "missing-entity", diagnostics: [] };
      if (!finiteVector(command.position)) return { ok: false, error: "invalid-position", diagnostics: [] };
      const pos = cleanZero(command.position);
      for (const member of query.getIncidentMembers(node.id)) {
        const other = query.getNode(member.startNodeId === node.id ? member.endNodeId : member.startNodeId);
        if (!other) return { ok: false, error: "missing-entity", diagnostics: [] };
        const len = distance(pos, other.position);
        if (!Number.isFinite(len) || len <= tol) return { ok: false, error: "short-member", diagnostics: [] };
      }
      recordIfcNodeModification(modifications, node, "update-node");
      if (isIfcProvenance(node.provenance)) {
        diagnostics.push({
          code: "modified-from-ifc",
          category: "authoring",
          severity: "info",
          entityId: node.id,
          provenance: node.provenance,
        });
      }
      const after = withModifications({
        ...model,
        nodes: model.nodes.map((entry) => (entry.id === node.id ? { ...entry, position: pos } : entry)),
      });
      return finalizeModel(
        project, model, after, command.type, "cmd.updateNode", { label: node.label },
        [], [node.id], diagnostics
      );
    }

    case "create-member": {
      const start = query.getNode(command.startNodeId);
      const end = query.getNode(command.endNodeId);
      if (!start || !end) return { ok: false, error: "missing-entity", diagnostics: [] };
      if (!command.id.trim() || !command.label.trim() || usedIds.has(command.id)) {
        return { ok: false, error: "duplicate-id", diagnostics: [] };
      }
      const len = distance(start.position, end.position);
      if (!Number.isFinite(len) || len <= tol) return { ok: false, error: "short-member", diagnostics: [] };

      const duplicate = model.members.find(
        (m) =>
          (m.startNodeId === start.id && m.endNodeId === end.id) ||
          (m.startNodeId === end.id && m.endNodeId === start.id)
      );
      if (duplicate) {
        diagnostics.push({
          code: "duplicate-member",
          category: "geometry",
          severity: "warning",
          entityId: command.id,
          evidence: [duplicate.id],
          provenance: userProvenance,
        });
      }

      const newMember: StructuralMember = {
        id: command.id,
        label: command.label,
        startNodeId: start.id,
        endNodeId: end.id,
        type: command.memberType ?? "generic",
        ...(command.sectionId && { sectionId: command.sectionId }),
        ...(command.materialId && { materialId: command.materialId }),
        provenance: userProvenance,
      };
      const after: StructuralModel = { ...model, members: [...model.members, newMember] };
      return finalizeModel(
        project, model, after, command.type, "cmd.createMember", { label: command.label },
        [command.id], [command.id], diagnostics
      );
    }

    case "create-polyline": {
      if (command.points.length < 2) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const addedNodes: StructuralNode[] = [];
      const addedMembers: StructuralMember[] = [];
      const resolvedNodeIds: string[] = [];
      const nodePositions = new Map<string, Vector>(model.nodes.map((n) => [n.id, n.position]));

      for (const pt of command.points) {
        if (!finiteVector(pt.position)) return { ok: false, error: "invalid-position", diagnostics: [] };
        if (pt.existingNodeId) {
          if (!nodePositions.has(pt.existingNodeId)) {
            return { ok: false, error: "missing-entity", diagnostics: [] };
          }
          resolvedNodeIds.push(pt.existingNodeId);
        } else {
          const id = makeUniqueId(usedIds);
          const label = nextSequentialLabel("N", usedNodeLabels, model.nodes.length + addedNodes.length + 1);
          const pos = cleanZero(pt.position);
          addedNodes.push({ id, label, position: pos, provenance: userProvenance });
          nodePositions.set(id, pos);
          resolvedNodeIds.push(id);
        }
      }

      const pairCount = command.closed && resolvedNodeIds.length >= 3 ? resolvedNodeIds.length : resolvedNodeIds.length - 1;
      for (let i = 0; i < pairCount; i++) {
        const sId = resolvedNodeIds[i];
        const eId = resolvedNodeIds[(i + 1) % resolvedNodeIds.length];
        const pA = nodePositions.get(sId)!;
        const pB = nodePositions.get(eId)!;
        const len = distance(pA, pB);
        if (!Number.isFinite(len) || len <= tol) {
          // Atomic rollback: reject entire polyline without leaving orphan nodes
          return { ok: false, error: "short-member", diagnostics: [] };
        }
        const mId = makeUniqueId(usedIds);
        const mLabel = nextSequentialLabel("M", usedMemberLabels, model.members.length + addedMembers.length + 1);
        addedMembers.push({
          id: mId,
          label: mLabel,
          startNodeId: sId,
          endNodeId: eId,
          type: command.memberType ?? "generic",
          ...(command.sectionId && { sectionId: command.sectionId }),
          ...(command.materialId && { materialId: command.materialId }),
          provenance: userProvenance,
        });
      }

      const after: StructuralModel = {
        ...model,
        nodes: [...model.nodes, ...addedNodes],
        members: [...model.members, ...addedMembers],
      };
      const createdIds = [...addedNodes.map((n) => n.id), ...addedMembers.map((m) => m.id)];
      return finalizeModel(
        project, model, after, command.type, "cmd.createPolyline", { count: addedMembers.length },
        createdIds, createdIds, diagnostics
      );
    }

    case "delete-node":
    case "delete-member": {
      const { id } = command;
      const isNode = command.type === "delete-node";
      if (!(isNode ? query.getNode(id) : query.getMember(id))) {
        return { ok: false, error: "missing-entity", diagnostics: [] };
      }
      if (
        (isNode && query.getIncidentMembers(id).length > 0) ||
        model.supports.some(({ target }) => target.id === id) ||
        model.loads.some(({ target, action }) => target.id === id
          || (action.type === "self-weight" && action.scope?.mode === "members" && action.scope.memberIds.includes(id))) ||
        model.releases.some(({ memberId }) => memberId === id) ||
        model.connections.some(({ nodeId, memberId }) => nodeId === id || memberId === id) ||
        (model.rigidLinks ?? []).some(({ masterNodeId, slaveNodeId }) => masterNodeId === id || slaveNodeId === id) ||
        model.physicalAssociations.some(({ analyticalId }) => analyticalId === id)
      ) {
        return { ok: false, error: "has-dependencies", diagnostics: [] };
      }
      modifications.delete(id);
      const nextGroups = model.groups
        ?.map((g) => ({ ...g, entityIds: g.entityIds.filter((eid) => eid !== id) }))
        .filter((g) => g.entityIds.length > 0 || true);
      const base: StructuralModel = isNode
        ? { ...model, nodes: model.nodes.filter((n) => n.id !== id) }
        : { ...model, members: model.members.filter((m) => m.id !== id) };
      if (nextGroups) (base as { groups?: readonly StructuralGroup[] }).groups = nextGroups;
      const after = withModifications(base);
      return finalizeModel(
        project, model, after, command.type, isNode ? "cmd.deleteNode" : "cmd.deleteMember", { id },
        [], [id], diagnostics
      );
    }

    case "delete-entities": {
      const requested = new Set(command.entityIds);
      if (requested.size === 0) return { ok: false, error: "empty-selection", diagnostics: [] };
      const policy = command.dependencyPolicy ?? "abort";
      const nodesToDelete = new Set<string>();
      const membersToDelete = new Set<string>();
      for (const id of requested) {
        if (query.getNode(id)) nodesToDelete.add(id);
        else if (query.getMember(id)) membersToDelete.add(id);
        else return { ok: false, error: "missing-entity", diagnostics: [] };
      }

      // Check incident members of deleted nodes
      for (const nId of nodesToDelete) {
        for (const inc of query.getIncidentMembers(nId)) {
          if (!membersToDelete.has(inc.id)) {
            if (policy === "cascade-members") membersToDelete.add(inc.id);
            else return { ok: false, error: "has-dependencies", diagnostics: [] };
          }
        }
      }

      // Always protect supports, loads, releases, connections, and IFC physical associations from silent deletion
      const allDeleting = new Set([...nodesToDelete, ...membersToDelete]);
      for (const id of allDeleting) {
        if (
          model.supports.some(({ target }) => target.id === id) ||
          model.loads.some(({ target, action }) => target.id === id
            || (action.type === "self-weight" && action.scope?.mode === "members" && action.scope.memberIds.includes(id))) ||
          model.releases.some(({ memberId }) => memberId === id) ||
          model.connections.some(({ nodeId, memberId }) => nodeId === id || memberId === id) ||
          model.physicalAssociations.some(({ analyticalId }) => analyticalId === id)
        ) {
          return { ok: false, error: "has-dependencies", diagnostics: [] };
        }
      }

      for (const id of allDeleting) modifications.delete(id);
      const base: StructuralModel = {
        ...model,
        nodes: model.nodes.filter((n) => !nodesToDelete.has(n.id)),
        members: model.members.filter((m) => !membersToDelete.has(m.id)),
      };
      if (model.groups) {
        (base as { groups?: readonly StructuralGroup[] }).groups = model.groups.map((g) => ({
          ...g,
          entityIds: g.entityIds.filter((eid) => !allDeleting.has(eid)),
        }));
      }
      const after = withModifications(base);
      return finalizeModel(
        project, model, after, command.type, "cmd.deleteEntities", { count: allDeleting.size },
        [], [...allDeleting], diagnostics
      );
    }

    case "move-entities": {
      if (!finiteVector(command.delta)) return { ok: false, error: "invalid-position", diagnostics: [] };
      const { nodeIds, unselectedAdjacentMemberIds } = resolveAffectedNodesAndMembers(model, command.entityIds);
      if (nodeIds.size === 0) return { ok: false, error: "empty-selection", diagnostics: [] };

      const nextNodes = model.nodes.map((node) => {
        if (!nodeIds.has(node.id)) return node;
        recordIfcNodeModification(modifications, node, "move");
        return { ...node, position: cleanZero(add(node.position, command.delta)) };
      });

      if (!validateModelLengths(nextNodes, model.members, tol)) {
        return { ok: false, error: "short-member", diagnostics: [] };
      }

      if (unselectedAdjacentMemberIds.size > 0) {
        diagnostics.push({
          code: "affected-adjacent-members",
          category: "authoring",
          severity: "info",
          evidence: [...unselectedAdjacentMemberIds],
          provenance: userProvenance,
        });
      }

      const actions = poseActions(model, nodeIds, membersWithBothNodes(nodeIds), { point: (p) => add(p, command.delta) });
      const after = withModifications({ ...model, ...actions, nodes: nextNodes });
      return finalizeModel(
        project, model, after, command.type, "cmd.move", { count: nodeIds.size },
        [], [...nodeIds, ...unselectedAdjacentMemberIds], diagnostics
      );
    }

    case "copy-entities": {
      if (!finiteVector(command.delta)) return { ok: false, error: "invalid-position", diagnostics: [] };
      const { nodeIds, selectedMemberIds } = resolveAffectedNodesAndMembers(model, command.entityIds);
      if (nodeIds.size === 0) return { ok: false, error: "empty-selection", diagnostics: [] };

      const nodeMap = new Map<string, string>();
      const memberMap = new Map<string, string>();
      const addedNodes: StructuralNode[] = [];
      const addedMembers: StructuralMember[] = [];

      for (const node of model.nodes) {
        if (!nodeIds.has(node.id)) continue;
        const newId = makeUniqueId(usedIds);
        nodeMap.set(node.id, newId);
        addedNodes.push({
          id: newId,
          label: nextSequentialLabel("N", usedNodeLabels, model.nodes.length + addedNodes.length + 1),
          position: cleanZero(add(node.position, command.delta)),
          provenance: copyProvenance(node.provenance),
        });
      }

      // Preserve internal topology: copy explicitly selected members AND members whose both ends are in copied set
      for (const member of model.members) {
        const bothCopied = nodeMap.has(member.startNodeId) && nodeMap.has(member.endNodeId);
        if (!selectedMemberIds.has(member.id) && !bothCopied) continue;
        if (!bothCopied) continue;
        const newId = makeUniqueId(usedIds);
        memberMap.set(member.id, newId);
        addedMembers.push({
          ...member,
          id: newId,
          label: nextSequentialLabel("M", usedMemberLabels, model.members.length + addedMembers.length + 1),
          startNodeId: nodeMap.get(member.startNodeId)!,
          endNodeId: nodeMap.get(member.endNodeId)!,
          provenance: copyProvenance(member.provenance),
        });
      }

      const boundary = duplicateActions(model, nodeMap, memberMap, { point: (point) => add(point, command.delta) }, () => makeUniqueId(usedIds));
      const after: StructuralModel = {
        ...model,
        nodes: [...model.nodes, ...addedNodes],
        members: [...model.members, ...addedMembers],
        supports: [...model.supports, ...boundary.supports], releases: [...model.releases, ...boundary.releases],
      };
      const createdIds = [...addedNodes.map((n) => n.id), ...addedMembers.map((m) => m.id)];
      return finalizeModel(
        project, model, after, command.type, "cmd.copy", { count: createdIds.length },
        createdIds, createdIds, diagnostics
      );
    }

    case "rotate-entities": {
      if (!finiteVector(command.center) || !finiteVector(command.axis) || !Number.isFinite(command.angleRad)) {
        return { ok: false, error: "invalid-parameters", diagnostics: [] };
      }
      const axisUnit = normalized(command.axis);
      if (!axisUnit) return { ok: false, error: "invalid-axis", diagnostics: [] };
      const { nodeIds, selectedMemberIds, unselectedAdjacentMemberIds } = resolveAffectedNodesAndMembers(
        model,
        command.entityIds
      );
      if (nodeIds.size === 0) return { ok: false, error: "empty-selection", diagnostics: [] };
      const fullyMoved = membersWithBothNodes(nodeIds);
      const movedLocalLoads = new Set(model.loads.flatMap((load) => load.frame === "local" && load.target.kind === "member" ? [load.target.id] : []));
      const rotatedVector = (v: Vector) => rotateVectorAroundAxis(v, axisUnit, command.angleRad);
      const rotatedPoint = (p: Vector) => rotatePointAroundAxis(p, command.center, axisUnit, command.angleRad);

      const nextNodes = model.nodes.map((node) => {
        if (!nodeIds.has(node.id)) return node;
        recordIfcNodeModification(modifications, node, "rotate");
        return {
          ...node,
          position: rotatePointAroundAxis(node.position, command.center, axisUnit, command.angleRad),
        };
      });

      const nextMembers = model.members.map((member) => {
        const fullyRotated =
          selectedMemberIds.has(member.id) ||
          (nodeIds.has(member.startNodeId) && nodeIds.has(member.endNodeId));
        const reference = member.referenceZ ?? (member.sectionId || movedLocalLoads.has(member.id)
          ? query.getMemberFrame(member.id)?.z : undefined);
        if (!fullyRotated || (!reference && !member.endOffsetsM)) return member;
        recordIfcMemberModification(modifications, member, "rotate");
        return {
          ...member,
          referenceZ: reference && rotatedVector(reference),
          rollRad: member.referenceZ ? member.rollRad : undefined,
          endOffsetsM: member.endOffsetsM && {
            start: member.endOffsetsM.start && rotatedVector(member.endOffsetsM.start),
            end: member.endOffsetsM.end && rotatedVector(member.endOffsetsM.end),
          },
        };
      });

      if (!validateModelLengths(nextNodes, nextMembers, tol)) {
        return { ok: false, error: "short-member", diagnostics: [] };
      }

      if (unselectedAdjacentMemberIds.size > 0) {
        diagnostics.push({
          code: "affected-adjacent-members",
          category: "authoring",
          severity: "info",
          evidence: [...unselectedAdjacentMemberIds],
          provenance: userProvenance,
        });
      }

      const actions = poseActions(model, nodeIds, fullyMoved, { point: rotatedPoint, vector: rotatedVector });
      const after = withModifications({ ...model, ...actions, nodes: nextNodes, members: nextMembers });
      return finalizeModel(
        project, model, after, command.type, "cmd.rotate", { count: nodeIds.size },
        [], [...nodeIds, ...selectedMemberIds], diagnostics
      );
    }

    case "mirror-entities": {
      if (!finiteVector(command.planeOrigin) || !finiteVector(command.planeNormal)) {
        return { ok: false, error: "invalid-plane", diagnostics: [] };
      }
      const normalUnit = normalized(command.planeNormal);
      if (!normalUnit) return { ok: false, error: "invalid-plane", diagnostics: [] };
      const { nodeIds, selectedMemberIds, unselectedAdjacentMemberIds } = resolveAffectedNodesAndMembers(
        model,
        command.entityIds
      );
      if (nodeIds.size === 0) return { ok: false, error: "empty-selection", diagnostics: [] };

      const fullyMoved = membersWithBothNodes(nodeIds);
      const pose = { point: (p: Vector) => reflectPointAcrossPlane(p, command.planeOrigin, normalUnit),
        vector: (v: Vector) => reflectComponents(v, normalUnit, "polar"), reflected: true };
      const actions = poseActions(model, nodeIds, fullyMoved, pose);
      if (!actions || (!command.keepOriginal && [...unselectedAdjacentMemberIds].some((id) =>
        memberHasNonTransferableData(model, id).length > 0))) {
        return { ok: false, error: "non-transferable-property", diagnostics: [{
          code: "non-transferable-property", category: "authoring", severity: "error", provenance: userProvenance,
          evidence: ["unresolved-mirror-dependencies"],
        }] };
      }

      const reflectMemberOrientation = (member: StructuralMember) => {
        // Reflect the already-rolled z axis. Rebuilding a right-handed basis reverses the reflected y axis.
        const originalZ = query.getMemberFrame(member.id)?.z;
        return {
          referenceZ: originalZ && reflectVectorAcrossPlane(originalZ, normalUnit),
          rollRad: undefined,
          sectionRotationRad: member.sectionRotationRad === undefined ? undefined : -member.sectionRotationRad,
          sectionReflected: member.sectionId ? !member.sectionReflected : undefined,
          endOffsetsM: member.endOffsetsM && {
            start: member.endOffsetsM.start && pose.vector(member.endOffsetsM.start),
            end: member.endOffsetsM.end && pose.vector(member.endOffsetsM.end),
          },
        };
      };

      if (command.keepOriginal) {
        const nodeMap = new Map<string, string>();
        const memberMap = new Map<string, string>();
        const posById = new Map<string, Vector>();
        const addedNodes: StructuralNode[] = [];
        const addedMembers: StructuralMember[] = [];

        for (const node of model.nodes) {
          if (!nodeIds.has(node.id)) continue;
          const newId = makeUniqueId(usedIds);
          const pos = reflectPointAcrossPlane(node.position, command.planeOrigin, normalUnit);
          nodeMap.set(node.id, newId);
          posById.set(newId, pos);
          addedNodes.push({
            id: newId,
            label: nextSequentialLabel("N", usedNodeLabels, model.nodes.length + addedNodes.length + 1),
            position: pos,
            provenance: copyProvenance(node.provenance),
          });
        }

        for (const member of model.members) {
          const bothMirrored = nodeMap.has(member.startNodeId) && nodeMap.has(member.endNodeId);
          if (!bothMirrored) continue;
          const sId = nodeMap.get(member.startNodeId)!;
          const eId = nodeMap.get(member.endNodeId)!;
          const sPos = posById.get(sId)!;
          const ePos = posById.get(eId)!;
          const len = distance(sPos, ePos);
          if (!Number.isFinite(len) || len <= tol) return { ok: false, error: "short-member", diagnostics };
          const id = makeUniqueId(usedIds);
          memberMap.set(member.id, id);
          addedMembers.push({
            ...member,
            id,
            label: nextSequentialLabel("M", usedMemberLabels, model.members.length + addedMembers.length + 1),
            startNodeId: sId,
            endNodeId: eId,
            ...reflectMemberOrientation(member),
            provenance: copyProvenance(member.provenance),
          });
        }

        const mirrored = duplicateActions(model, nodeMap, memberMap, pose, () => makeUniqueId(usedIds), true);
        const after: StructuralModel = {
          ...model,
          nodes: [...model.nodes, ...addedNodes],
          members: [...model.members, ...addedMembers],
          loads: [...model.loads, ...mirrored.loads], supports: [...model.supports, ...mirrored.supports],
          releases: [...model.releases, ...mirrored.releases],
        };
        const createdIds = [...addedNodes.map((n) => n.id), ...addedMembers.map((m) => m.id)];
        return finalizeModel(
          project, model, after, command.type, "cmd.mirror", { count: createdIds.length },
          createdIds, createdIds, diagnostics
        );
      } else {
        const nextNodes = model.nodes.map((node) => {
          if (!nodeIds.has(node.id)) return node;
          recordIfcNodeModification(modifications, node, "mirror");
          return { ...node, position: reflectPointAcrossPlane(node.position, command.planeOrigin, normalUnit) };
        });
        const nextMembers = model.members.map((member) => {
          if (!nodeIds.has(member.startNodeId) || !nodeIds.has(member.endNodeId)) return member;
          recordIfcMemberModification(modifications, member, "mirror");
          return { ...member, ...reflectMemberOrientation(member) };
        });

        if (!validateModelLengths(nextNodes, nextMembers, tol)) {
          return { ok: false, error: "short-member", diagnostics };
        }
        if (unselectedAdjacentMemberIds.size > 0) {
          diagnostics.push({
            code: "affected-adjacent-members",
            category: "authoring",
            severity: "info",
            evidence: [...unselectedAdjacentMemberIds],
            provenance: userProvenance,
          });
        }

        const after = withModifications({ ...model, ...actions, nodes: nextNodes, members: nextMembers });
        return finalizeModel(
          project, model, after, command.type, "cmd.mirror", { count: nodeIds.size },
          [], [...nodeIds, ...selectedMemberIds], diagnostics
        );
      }
    }

    case "array-entities": {
      const { nodeIds } = resolveAffectedNodesAndMembers(model, command.entityIds);
      if (nodeIds.size === 0) return { ok: false, error: "empty-selection", diagnostics: [] };

      const sourceNodes = model.nodes.filter((n) => nodeIds.has(n.id));
      const sourceMembers = model.members.filter(
        (m) => nodeIds.has(m.startNodeId) && nodeIds.has(m.endNodeId)
      );

      type InstanceTransform = {
        readonly mapPoint: (p: Vector) => Vector;
        readonly mapVec?: (v: Vector) => Vector;
      };
      const transforms: InstanceTransform[] = [];
      const spec = command.spec;

      if (spec.kind === "linear") {
        if (!Number.isInteger(spec.count) || spec.count < 1 || !finiteVector(spec.delta)) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        const startIdx = spec.includeOriginal ? 1 : 1;
        const totalNewCopies = spec.includeOriginal ? spec.count - 1 : spec.count;
        if (totalNewCopies <= 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };
        for (let i = startIdx; i <= totalNewCopies; i++) {
          const offset = scale(spec.delta, i);
          transforms.push({ mapPoint: (p) => cleanZero(add(p, offset)) });
        }
      } else if (spec.kind === "rectangular") {
        if (
          !Number.isInteger(spec.countX) || spec.countX < 1 ||
          !Number.isInteger(spec.countY) || spec.countY < 1 ||
          !finiteVector(spec.stepX) || !finiteVector(spec.stepY)
        ) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        for (let ix = 0; ix < spec.countX; ix++) {
          for (let iy = 0; iy < spec.countY; iy++) {
            if (ix === 0 && iy === 0 && spec.includeOriginal) continue;
            if (!spec.includeOriginal && ix === 0 && iy === 0) {
              const offset = add(spec.stepX, spec.stepY);
              transforms.push({ mapPoint: (p) => cleanZero(add(p, offset)) });
              continue;
            }
            const offset = add(scale(spec.stepX, ix), scale(spec.stepY, iy));
            transforms.push({ mapPoint: (p) => cleanZero(add(p, offset)) });
          }
        }
      } else if (spec.kind === "spatial") {
        if (
          !Number.isInteger(spec.countX) || spec.countX < 1 ||
          !Number.isInteger(spec.countY) || spec.countY < 1 ||
          !Number.isInteger(spec.countZ) || spec.countZ < 1 ||
          !finiteVector(spec.stepX) || !finiteVector(spec.stepY) || !finiteVector(spec.stepZ)
        ) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        for (let ix = 0; ix < spec.countX; ix++) {
          for (let iy = 0; iy < spec.countY; iy++) {
            for (let iz = 0; iz < spec.countZ; iz++) {
              if (ix === 0 && iy === 0 && iz === 0 && spec.includeOriginal) continue;
              const offset = add(add(scale(spec.stepX, ix), scale(spec.stepY, iy)), scale(spec.stepZ, iz));
              transforms.push({ mapPoint: (p) => cleanZero(add(p, offset)) });
            }
          }
        }
      } else if (spec.kind === "polar") {
        if (
          !Number.isInteger(spec.count) || spec.count < 1 ||
          !finiteVector(spec.center) || !finiteVector(spec.axis) || !Number.isFinite(spec.angleRad)
        ) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        const axisUnit = normalized(spec.axis);
        if (!axisUnit) return { ok: false, error: "invalid-axis", diagnostics: [] };
        const totalNewCopies = spec.includeOriginal ? spec.count - 1 : spec.count;
        if (totalNewCopies <= 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };
        for (let i = 1; i <= totalNewCopies; i++) {
          const theta = spec.angleRad * i;
          transforms.push({
            mapPoint: (p) => rotatePointAroundAxis(p, spec.center, axisUnit, theta),
            mapVec: (v) => rotateVectorAroundAxis(v, axisUnit, theta),
          });
        }
      }

      if (transforms.length === 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const estimatedNew = transforms.length * (sourceNodes.length + sourceMembers.length);
      if (estimatedNew > MAX_ARRAY_ENTITIES) {
        return { ok: false, error: "entity-limit-exceeded", diagnostics: [] };
      }

      const addedNodes: StructuralNode[] = [];
      const addedMembers: StructuralMember[] = [];
      const addedSupports: StructuralModel["supports"][number][] = [];
      const addedReleases: StructuralModel["releases"][number][] = [];

      for (const tf of transforms) {
        const nodeMap = new Map<string, string>();
        const memberMap = new Map<string, string>();
        for (const node of sourceNodes) {
          const newId = makeUniqueId(usedIds);
          nodeMap.set(node.id, newId);
          addedNodes.push({
            id: newId,
            label: nextSequentialLabel("N", usedNodeLabels, model.nodes.length + addedNodes.length + 1),
            position: tf.mapPoint(node.position),
            provenance: copyProvenance(node.provenance),
          });
        }
        for (const member of sourceMembers) {
          const newId = makeUniqueId(usedIds);
          memberMap.set(member.id, newId);
          const reference = member.referenceZ ?? (member.sectionId && tf.mapVec ? query.getMemberFrame(member.id)?.z : undefined);
          addedMembers.push({
            ...member,
            id: newId,
            label: nextSequentialLabel("M", usedMemberLabels, model.members.length + addedMembers.length + 1),
            startNodeId: nodeMap.get(member.startNodeId)!,
            endNodeId: nodeMap.get(member.endNodeId)!,
            referenceZ: reference && tf.mapVec ? tf.mapVec(reference) : reference,
            rollRad: reference && !member.referenceZ ? undefined : member.rollRad,
            endOffsetsM: member.endOffsetsM && tf.mapVec ? {
              start: member.endOffsetsM.start && tf.mapVec(member.endOffsetsM.start),
              end: member.endOffsetsM.end && tf.mapVec(member.endOffsetsM.end),
            } : member.endOffsetsM,
            provenance: copyProvenance(member.provenance),
          });
        }
        const boundary = duplicateActions(model, nodeMap, memberMap, { point: tf.mapPoint, vector: tf.mapVec }, () => makeUniqueId(usedIds));
        addedSupports.push(...boundary.supports);
        addedReleases.push(...boundary.releases);
      }

      const after: StructuralModel = {
        ...model,
        nodes: [...model.nodes, ...addedNodes],
        members: [...model.members, ...addedMembers],
        supports: [...model.supports, ...addedSupports], releases: [...model.releases, ...addedReleases],
      };
      const createdIds = [...addedNodes.map((n) => n.id), ...addedMembers.map((m) => m.id)];
      return finalizeModel(
        project, model, after, command.type, "cmd.array", { count: transforms.length },
        createdIds, createdIds, diagnostics
      );
    }

    case "split-member": {
      const member = query.getMember(command.memberId);
      if (!member) return { ok: false, error: "missing-entity", diagnostics: [] };
      const start = query.getNode(member.startNodeId);
      const end = query.getNode(member.endNodeId);
      if (!start || !end) return { ok: false, error: "missing-entity", diagnostics: [] };
      const totalLen = distance(start.position, end.position);
      if (!Number.isFinite(totalLen) || totalLen <= tol) {
        return { ok: false, error: "short-member", diagnostics: [] };
      }

      const nonTransferable = memberHasNonTransferableData(model, member.id)
        .filter((reason) => reason !== "member-loads" && reason !== "member-releases" && reason !== "end-offsets");
      if (member.unresolvedEndOffsets) nonTransferable.push("unresolved-end-offsets");
      if (model.importDiagnostics.some(({ entityId }) => entityId === member.id)) nonTransferable.push("ifc-evidence");
      if (nonTransferable.length > 0) {
        return {
          ok: false,
          error: "non-transferable-property",
          diagnostics: [
            {
              code: "non-transferable-property",
              category: "authoring",
              severity: "error",
              entityId: member.id,
              evidence: nonTransferable,
              provenance: member.provenance,
            },
          ],
        };
      }

      const paramsT: number[] = [];
      let reusedInteriorNode: StructuralNode | undefined;
      const mode = command.mode;
      if (mode.kind === "midpoint") {
        paramsT.push(0.5);
      } else if (mode.kind === "parameter") {
        if (!Number.isFinite(mode.t) || mode.t <= 0 || mode.t >= 1) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        paramsT.push(mode.t);
      } else if (mode.kind === "parameters") {
        if (!mode.ts.length || mode.ts.some((t) => !Number.isFinite(t) || t <= 0 || t >= 1)) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        const sorted = [...mode.ts].sort((a, b) => a - b);
        for (const t of sorted) {
          if (paramsT.length === 0 || (t - paramsT[paramsT.length - 1]) * totalLen > tol) {
            paramsT.push(t);
          }
        }
      } else if (mode.kind === "distance") {
        if (!Number.isFinite(mode.distanceM) || mode.distanceM <= tol || mode.distanceM >= totalLen - tol) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        paramsT.push(mode.distanceM / totalLen);
      } else if (mode.kind === "point") {
        if (!finiteVector(mode.point)) return { ok: false, error: "invalid-position", diagnostics: [] };
        const proj = projectPointOnSegment(mode.point, start.position, end.position);
        if (proj.t <= 0 || proj.t >= 1) return { ok: false, error: "invalid-parameters", diagnostics: [] };
        paramsT.push(proj.t);
      } else if (mode.kind === "existing-node") {
        const existing = query.getNode(mode.nodeId);
        if (!existing || existing.id === start.id || existing.id === end.id) {
          return { ok: false, error: existing ? "invalid-parameters" : "missing-entity", diagnostics: [] };
        }
        const proj = projectPointOnSegment(existing.position, start.position, end.position);
        if (proj.t <= 0 || proj.t >= 1) return { ok: false, error: "invalid-parameters", diagnostics: [] };
        paramsT.push(proj.t);
        reusedInteriorNode = existing;
      } else if (mode.kind === "equal-segments") {
        if (!Number.isInteger(mode.segments) || mode.segments < 2 || mode.segments > 200) {
          return { ok: false, error: "invalid-parameters", diagnostics: [] };
        }
        for (let i = 1; i < mode.segments; i++) paramsT.push(i / mode.segments);
      }

      // Verify every resulting sub-segment exceeds toleranceM
      const checkpoints = [0, ...paramsT, 1];
      for (let i = 0; i < checkpoints.length - 1; i++) {
        if ((checkpoints[i + 1] - checkpoints[i]) * totalLen <= tol) {
          return { ok: false, error: "short-member", diagnostics: [] };
        }
      }

      const addedNodes: StructuralNode[] = reusedInteriorNode
        ? []
        : paramsT.map((t, idx) => ({
            id: makeUniqueId(usedIds),
            label: nextSequentialLabel("N", usedNodeLabels, model.nodes.length + idx + 1),
            position: cleanZero(lerp(start.position, end.position, t)),
            provenance: userProvenance,
          }));
      const interiorNodes: readonly StructuralNode[] = reusedInteriorNode ? [reusedInteriorNode] : addedNodes;

      const chainNodeIds = [start.id, ...interiorNodes.map((n) => n.id), end.id];
      const addedMembers: StructuralMember[] = [];
      for (let i = 0; i < chainNodeIds.length - 1; i++) {
        const isFirst = i === 0;
        const isLast = i === chainNodeIds.length - 2;
        const childStartOffset = isFirst ? member.endOffsetsM?.start : undefined;
        const childEndOffset = isLast ? member.endOffsetsM?.end : undefined;
        const childOffsets = childStartOffset || childEndOffset
          ? { ...(childStartOffset ? { start: childStartOffset } : {}), ...(childEndOffset ? { end: childEndOffset } : {}) }
          : undefined;
        addedMembers.push({
          id: makeUniqueId(usedIds),
          label: `${member.label}.${i + 1}`,
          startNodeId: chainNodeIds[i],
          endNodeId: chainNodeIds[i + 1],
          type: member.type,
          declaredType: member.declaredType,
          referenceZ: member.referenceZ,
          rollRad: member.rollRad,
          sectionId: member.sectionId,
          sectionRotationRad: member.sectionRotationRad,
          sectionReflected: member.sectionReflected,
          materialId: member.materialId,
          ...(childOffsets ? { endOffsetsM: childOffsets, ...(member.endOffsetsFrame ? { endOffsetsFrame: member.endOffsetsFrame } : {}) } : {}),
          parentMemberId: member.parentMemberId ?? member.id,
          provenance: isIfcProvenance(member.provenance)
            ? { origin: "user", method: "split-from-ifc-derived", references: member.provenance.references }
            : userProvenance,
        });
      }

      // Evolve physical–analytical associations 1:1 -> 1:N without destroying physical link
      const nextPhysicalAssociations = model.physicalAssociations.flatMap((assoc) =>
        assoc.analyticalId === member.id
          ? addedMembers.map((child) => ({ ...assoc, analyticalId: child.id }))
          : [assoc],
      );

      // Update groups: replace split member with new sub-members
      const nextGroups = model.groups?.map((g) => {
        if (!g.entityIds.includes(member.id)) return g;
        return {
          ...g,
          entityIds: [...g.entityIds.filter((eid) => eid !== member.id), ...addedMembers.map((m) => m.id)],
        };
      });

      const base: StructuralModel = {
        ...model,
        nodes: [...model.nodes, ...addedNodes],
        members: [...model.members.filter((m) => m.id !== member.id), ...addedMembers],
        physicalAssociations: nextPhysicalAssociations,
      };
      const actions = splitMemberActions(
        model,
        member.id,
        addedMembers,
        checkpoints,
        totalLen,
        [start.position, ...interiorNodes.map(({ position }) => position), end.position],
        () => makeUniqueId(usedIds),
        {
          convertCoincidentPointLoadsToNodal: command.convertCoincidentPointLoadsToNodal,
          interiorNodeIds: interiorNodes.map((n) => n.id),
          toleranceM: Math.max(tol, 1e-6),
        },
      );
      if (!actions) {
        diagnostics.push({ code: "non-transferable-property", category: "authoring", severity: "error",
          entityId: member.id, evidence: ["member-loads"], provenance: member.provenance });
        return { ok: false, error: "non-transferable-property", diagnostics };
      }
      if (nextGroups) (base as { groups?: readonly StructuralGroup[] }).groups = nextGroups;

      const createdIds = [...addedNodes.map((n) => n.id), ...addedMembers.map((m) => m.id)];
      return finalizeModel(
        project, model, { ...base, ...actions }, command.type, "cmd.splitMember", { label: member.label, count: addedMembers.length },
        createdIds, [member.id, ...createdIds], diagnostics
      );
    }

    case "merge-nodes": {
      const uniqueIds = [...new Set(command.nodeIds)];
      if (uniqueIds.length < 2) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const nodesToMerge: StructuralNode[] = [];
      for (const id of uniqueIds) {
        const node = query.getNode(id);
        if (!node) return { ok: false, error: "missing-entity", diagnostics: [] };
        nodesToMerge.push(node);
      }

      // Check conflicting supports / loads / rigid links across nodes being merged
      const supportsOnMerged = model.supports.filter((s) => s.target.kind === "node" && uniqueIds.includes(s.target.id));
      const distinctSupportNodes = new Set(supportsOnMerged.map((s) => s.target.id));
      let identicalSupportsToDedupe = false;
      if (distinctSupportNodes.size > 1) {
        const firstSig = JSON.stringify({ c: supportsOnMerged[0].conditions, f: supportsOnMerged[0].frame ?? null });
        const allIdentical = supportsOnMerged.every(
          (s) => JSON.stringify({ c: s.conditions, f: s.frame ?? null }) === firstSig,
        );
        if (command.deduplicateIdenticalSupports && allIdentical) {
          identicalSupportsToDedupe = true;
        } else {
          return {
            ok: false,
            error: "conflicting-boundary-condition",
            diagnostics: [
              {
                code: "conflicting-boundary-condition",
                category: "authoring",
                severity: "error",
                evidence: [...distinctSupportNodes],
                provenance: userProvenance,
              },
            ],
          };
        }
      }
      const loadsOnMerged = model.loads.filter((l) => l.target.kind === "node" && uniqueIds.includes(l.target.id));
      const distinctLoadNodes = new Set(loadsOnMerged.map((l) => l.target.id));
      if (distinctLoadNodes.size > 1 && !command.retargetCompatibleNodalLoads && !command.aggregateCompatibleNodalLoads) {
        return {
          ok: false,
          error: "conflicting-boundary-condition",
          diagnostics: [
            {
              code: "conflicting-boundary-condition",
              category: "authoring",
              severity: "error",
              evidence: [...distinctLoadNodes],
              provenance: userProvenance,
            },
          ],
        };
      }
      // Check if any rigid link collapses into a self-loop
      const collapsedLinks = (model.rigidLinks ?? []).filter(
        (rl) => uniqueIds.includes(rl.masterNodeId) && uniqueIds.includes(rl.slaveNodeId),
      );
      if (collapsedLinks.length > 0) {
        return {
          ok: false,
          error: "conflicting-boundary-condition",
          diagnostics: collapsedLinks.map((rl) => ({
            code: "conflicting-boundary-condition",
            category: "authoring",
            severity: "error",
            entityId: rl.id,
            evidence: [rl.masterNodeId, rl.slaveNodeId],
            provenance: rl.provenance,
          })),
        };
      }

      let survivor: StructuralNode;
      let targetPos: Vector;
      if (command.policy.kind === "first") {
        survivor = nodesToMerge[0];
        targetPos = survivor.position;
      } else if (command.policy.kind === "last") {
        survivor = nodesToMerge[nodesToMerge.length - 1];
        targetPos = survivor.position;
      } else if (command.policy.kind === "target") {
        const targetId = command.policy.nodeId;
        const found = nodesToMerge.find((n) => n.id === targetId);
        if (!found) return { ok: false, error: "missing-entity", diagnostics: [] };
        survivor = found;
        targetPos = survivor.position;
      } else {
        survivor = nodesToMerge[0];
        const sum = nodesToMerge.reduce<Vector>((acc, n) => add(acc, n.position), [0, 0, 0]);
        targetPos = cleanZero(scale(sum, 1 / nodesToMerge.length));
      }

      const removedNodeIds = new Set(uniqueIds.filter((id) => id !== survivor.id));
      if (model.importDiagnostics.some(({ entityId }) => entityId && removedNodeIds.has(entityId))) {
        return { ok: false, error: "has-dependencies", diagnostics };
      }

      // Check if any member collapses to zero-length (both endpoints in merge set)
      const collapsedMembers = model.members.filter(
        (m) => uniqueIds.includes(m.startNodeId) && uniqueIds.includes(m.endNodeId)
      );
      if (collapsedMembers.length > 0) {
        return {
          ok: false,
          error: "merge-creates-degenerate-member",
          diagnostics: collapsedMembers.map((m) => ({
            code: "short-member",
            category: "geometry",
            severity: "error",
            entityId: m.id,
            provenance: m.provenance,
          })),
        };
      }

      recordIfcNodeModification(modifications, survivor, "merge-nodes");
      for (const rId of removedNodeIds) modifications.delete(rId);

      const nextNodes = model.nodes
        .filter((n) => !removedNodeIds.has(n.id))
        .map((n) => (n.id === survivor.id ? { ...n, position: targetPos } : n));

      const remappedMembers: StructuralMember[] = [];
      const seenPairs = new Map<string, string>();
      for (const m of model.members) {
        const startNodeId = removedNodeIds.has(m.startNodeId) ? survivor.id : m.startNodeId;
        const endNodeId = removedNodeIds.has(m.endNodeId) ? survivor.id : m.endNodeId;
        const pairKey = [startNodeId, endNodeId].sort().join("|");
        const existingDup = seenPairs.get(pairKey);
        if (existingDup) {
          if (command.removeDuplicateMembers) {
            if (memberHasNonTransferableData(model, m.id).length || model.physicalAssociations.some(({ analyticalId }) => analyticalId === m.id)
              || model.importDiagnostics.some(({ entityId }) => entityId === m.id)
              || model.loads.some(({ action }) => action.type === "self-weight" && action.scope?.mode === "members" && action.scope.memberIds.includes(m.id))) {
              return { ok: false, error: "has-dependencies", diagnostics };
            }
            continue;
          }
          diagnostics.push({
            code: "duplicate-member",
            category: "geometry",
            severity: "warning",
            entityId: m.id,
            evidence: [existingDup],
            provenance: m.provenance,
          });
        } else {
          seenPairs.set(pairKey, m.id);
        }
        if (startNodeId !== m.startNodeId || endNodeId !== m.endNodeId) {
          recordIfcMemberModification(modifications, m, "merge-nodes");
          remappedMembers.push({ ...m, startNodeId, endNodeId });
        } else {
          remappedMembers.push(m);
        }
      }

      if (!validateModelLengths(nextNodes, remappedMembers, tol)) {
        return { ok: false, error: "short-member", diagnostics };
      }

      // Re-target supports, loads, connections, rigid links, physical associations from removed nodes to survivor
      let keptMergedSupport = false;
      const nextSupports = model.supports.flatMap((s) => {
        if (s.target.kind === "node" && uniqueIds.includes(s.target.id)) {
          if (identicalSupportsToDedupe) {
            if (keptMergedSupport) return [];
            keptMergedSupport = true;
          }
          return removedNodeIds.has(s.target.id) ? [{ ...s, target: { ...s.target, id: survivor.id } }] : [s];
        }
        return [s];
      });
      const retargetedLoads = model.loads.map((l) =>
        l.target.kind === "node" && removedNodeIds.has(l.target.id)
          ? { ...l, target: { ...l.target, id: survivor.id } }
          : l
      );
      let nextLoads = retargetedLoads;
      if (command.aggregateCompatibleNodalLoads) {
        const mergedLoads: typeof retargetedLoads[number][] = [];
        const bucketIdx = new Map<string, number>();
        for (const l of retargetedLoads) {
          if (
            l.target.kind === "node" &&
            l.target.id === survivor.id &&
            l.action.type === "point" &&
            !l.provenance.origin.startsWith("ifc")
          ) {
            const key = `${l.caseId ?? ""}|${typeof l.frame === "string" ? l.frame : JSON.stringify(l.frame)}`;
            const existingIndex = bucketIdx.get(key);
            if (existingIndex !== undefined) {
              const prev = mergedLoads[existingIndex];
              if (prev.action.type === "point") {
                const f1 = prev.action.forceN ?? [0, 0, 0];
                const f2 = l.action.forceN ?? [0, 0, 0];
                const m1 = prev.action.momentNm ?? [0, 0, 0];
                const m2 = l.action.momentNm ?? [0, 0, 0];
                const sumF = cleanZero(add(f1, f2));
                const sumM = cleanZero(add(m1, m2));
                mergedLoads[existingIndex] = {
                  ...prev,
                  action: {
                    type: "point",
                    ...(prev.action.forceN || l.action.forceN ? { forceN: sumF } : {}),
                    ...(prev.action.momentNm || l.action.momentNm ? { momentNm: sumM } : {}),
                  },
                };
                continue;
              }
            }
            bucketIdx.set(key, mergedLoads.length);
          }
          mergedLoads.push(l);
        }
        nextLoads = mergedLoads;
      }
      const nextRigidLinks = model.rigidLinks?.map((rl) => ({
        ...rl,
        masterNodeId: removedNodeIds.has(rl.masterNodeId) ? survivor.id : rl.masterNodeId,
        slaveNodeId: removedNodeIds.has(rl.slaveNodeId) ? survivor.id : rl.slaveNodeId,
      }));
      const nextConnections = model.connections.map((c) =>
        removedNodeIds.has(c.nodeId) ? { ...c, nodeId: survivor.id } : c
      );
      const nextPhysical = model.physicalAssociations.map((a) =>
        removedNodeIds.has(a.analyticalId) ? { ...a, analyticalId: survivor.id } : a
      );
      const nextGroups = model.groups?.map((g) => ({
        ...g,
        entityIds: [...new Set(g.entityIds.map((eid) => (removedNodeIds.has(eid) ? survivor.id : eid)))],
      }));

      const base: StructuralModel = {
        ...model,
        nodes: nextNodes,
        members: remappedMembers,
        supports: nextSupports,
        loads: nextLoads,
        connections: nextConnections,
        physicalAssociations: nextPhysical,
        ...(nextRigidLinks ? { rigidLinks: nextRigidLinks } : {}),
      };
      if (nextGroups) (base as { groups?: readonly StructuralGroup[] }).groups = nextGroups;
      const after = withModifications(base);
      return finalizeModel(
        project, model, after, command.type, "cmd.mergeNodes", { count: uniqueIds.length, label: survivor.label },
        [], [survivor.id, ...removedNodeIds], diagnostics
      );
    }

    case "rename-entity": {
      const label = command.label.trim();
      if (!label) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const node = query.getNode(command.id);
      const member = query.getMember(command.id);
      if (!node && !member) return { ok: false, error: "missing-entity", diagnostics: [] };
      if (node) {
        recordIfcNodeModification(modifications, node, "rename");
        const after = withModifications({
          ...model,
          nodes: model.nodes.map((n) => (n.id === node.id ? { ...n, label } : n)),
        });
        return finalizeModel(
          project, model, after, command.type, "cmd.rename", { label },
          [], [node.id], diagnostics
        );
      }
      recordIfcMemberModification(modifications, member!, "rename");
      const after = withModifications({
        ...model,
        members: model.members.map((m) => (m.id === member!.id ? { ...m, label } : m)),
      });
      return finalizeModel(
        project, model, after, command.type, "cmd.rename", { label },
        [], [member!.id], diagnostics
      );
    }

    case "renumber-entities": {
      const nodePrefix = command.nodePrefix ?? "N";
      const memberPrefix = command.memberPrefix ?? "M";
      const pad = Math.max(1, Math.min(6, command.padWidth ?? 3));
      const scope = command.entityIds?.length ? new Set(command.entityIds) : null;
      const affected: string[] = [];

      let nCounter = 1;
      const nextNodes =
        command.kind === "nodes" || command.kind === "both"
          ? model.nodes.map((n) => {
              if (scope && !scope.has(n.id)) return n;
              const nextLabel = `${nodePrefix}${String(nCounter++).padStart(pad, "0")}`;
              if (nextLabel === n.label) return n;
              recordIfcNodeModification(modifications, n, "renumber");
              affected.push(n.id);
              return { ...n, label: nextLabel };
            })
          : model.nodes;

      let mCounter = 1;
      const nextMembers =
        command.kind === "members" || command.kind === "both"
          ? model.members.map((m) => {
              if (scope && !scope.has(m.id)) return m;
              const nextLabel = `${memberPrefix}${String(mCounter++).padStart(pad, "0")}`;
              if (nextLabel === m.label) return m;
              recordIfcMemberModification(modifications, m, "renumber");
              affected.push(m.id);
              return { ...m, label: nextLabel };
            })
          : model.members;

      const after = withModifications({ ...model, nodes: nextNodes, members: nextMembers });
      return finalizeModel(
        project, model, after, command.type, "cmd.renumber", { count: affected.length },
        [], affected, diagnostics
      );
    }

    case "create-group": {
      const label = command.label.trim();
      if (!command.id.trim() || !label || usedIds.has(command.id)) {
        return { ok: false, error: "duplicate-id", diagnostics: [] };
      }
      const validIds = [...new Set((command.entityIds ?? []).filter((eid) => Boolean(query.getEntity(eid))))];
      const group: StructuralGroup = {
        id: command.id,
        label,
        entityIds: validIds,
        visible: true,
        ...(command.color !== undefined ? { color: command.color } : {}),
        provenance: userProvenance,
      };
      const after: StructuralModel = { ...model, groups: [...(model.groups ?? []), group] };
      return finalizeModel(
        project, model, after, command.type, "cmd.createGroup", { label },
        [group.id], [group.id], diagnostics
      );
    }

    case "rename-group": {
      const label = command.label.trim();
      if (!label) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const existing = (model.groups ?? []).find((g) => g.id === command.groupId);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const after: StructuralModel = {
        ...model,
        groups: (model.groups ?? []).map((g) => (g.id === command.groupId ? { ...g, label } : g)),
      };
      return finalizeModel(
        project, model, after, command.type, "cmd.renameGroup", { label },
        [], [command.groupId], diagnostics
      );
    }

    case "delete-group": {
      const existing = (model.groups ?? []).find((g) => g.id === command.groupId);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const remaining = (model.groups ?? []).filter((g) => g.id !== command.groupId);
      const after: StructuralModel = { ...model };
      if (remaining.length > 0) (after as { groups?: readonly StructuralGroup[] }).groups = remaining;
      else delete (after as { groups?: readonly StructuralGroup[] }).groups;
      return finalizeModel(
        project, model, after, command.type, "cmd.deleteGroup", { label: existing.label },
        [], [command.groupId], diagnostics
      );
    }

    case "assign-group": {
      const existing = (model.groups ?? []).find((g) => g.id === command.groupId);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const valid = command.entityIds.filter((eid) => Boolean(query.getEntity(eid)));
      const merged = [...new Set([...existing.entityIds, ...valid])];
      const after: StructuralModel = {
        ...model,
        groups: (model.groups ?? []).map((g) => (g.id === command.groupId ? { ...g, entityIds: merged } : g)),
      };
      return finalizeModel(
        project, model, after, command.type, "cmd.assignGroup", { label: existing.label, count: valid.length },
        [], [command.groupId, ...valid], diagnostics
      );
    }

    case "remove-from-group": {
      const existing = (model.groups ?? []).find((g) => g.id === command.groupId);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const removeSet = new Set(command.entityIds);
      const after: StructuralModel = {
        ...model,
        groups: (model.groups ?? []).map((g) =>
          g.id === command.groupId ? { ...g, entityIds: g.entityIds.filter((eid) => !removeSet.has(eid)) } : g
        ),
      };
      return finalizeModel(
        project, model, after, command.type, "cmd.removeFromGroup", { label: existing.label },
        [], [command.groupId], diagnostics
      );
    }

    case "set-group-visibility": {
      const existing = (model.groups ?? []).find((g) => g.id === command.groupId);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const after: StructuralModel = {
        ...model,
        groups: (model.groups ?? []).map((g) =>
          g.id === command.groupId ? { ...g, visible: command.visible } : g
        ),
      };
      return finalizeModel(
        project, model, after, command.type, "cmd.setGroupVisibility", { label: existing.label },
        [], [command.groupId], diagnostics
      );
    }

    case "restore-ifc-entity": {
      const mod = modifications.get(command.entityId);
      if (!mod) return { ok: false, error: "not-modified", diagnostics: [] };
      if (mod.kind === "node") {
        const node = query.getNode(command.entityId);
        if (!node || !mod.original.position) return { ok: false, error: "missing-entity", diagnostics: [] };
        if (distance(node.position, mod.original.position) > tol && (
          model.supports.some(({ target, frame }) => target.kind === "node" && target.id === node.id && frame)
          || model.loads.some(({ target, frame }) => target.kind === "node" && target.id === node.id && typeof frame === "object")
        )) return { ok: false, error: "has-dependencies", diagnostics };
        const nextNodes = model.nodes.map((n) =>
          n.id === node.id ? { ...n, label: mod.original.label, position: [...mod.original.position!] as Vector } : n
        );
        if (!validateModelLengths(nextNodes, model.members, tol)) {
          return { ok: false, error: "short-member", diagnostics: [] };
        }
        modifications.delete(command.entityId);
        const after = withModifications({ ...model, nodes: nextNodes });
        return finalizeModel(
          project, model, after, command.type, "cmd.restoreIfc", { label: mod.original.label },
          [], [node.id], diagnostics
        );
      } else {
        const member = query.getMember(command.entityId);
        if (!member || !mod.original.startNodeId || !mod.original.endNodeId) {
          return { ok: false, error: "missing-entity", diagnostics: [] };
        }
        if (mod.reason === "rotate" && (member.endOffsetsM || model.loads.some(({ target, frame }) =>
          target.kind === "member" && target.id === member.id && typeof frame === "object"))) {
          return { ok: false, error: "has-dependencies", diagnostics };
        }
        if (!query.getNode(mod.original.startNodeId) || !query.getNode(mod.original.endNodeId)) {
          return { ok: false, error: "missing-entity", diagnostics: [] };
        }
        const nextMembers = model.members.map((m) =>
          m.id === member.id
            ? {
                ...m,
                label: mod.original.label,
                startNodeId: mod.original.startNodeId!,
                endNodeId: mod.original.endNodeId!,
                type: mod.original.type ?? m.type,
                referenceZ: mod.original.referenceZ,
                rollRad: mod.original.rollRad,
                ...(mod.original.materialAssignment ? { materialId: mod.original.materialAssignment.materialId } : {}),
                ...(mod.original.sectionAssignment ? {
                  sectionId: mod.original.sectionAssignment.sectionId,
                  sectionRotationRad: mod.original.sectionAssignment.rotationRad,
                  sectionReflected: mod.original.sectionAssignment.reflected,
                } : {}),
              }
            : m
        );
        if (!validateModelLengths(model.nodes, nextMembers, tol)) {
          return { ok: false, error: "short-member", diagnostics: [] };
        }
        modifications.delete(command.entityId);
        const after = withModifications({ ...model, members: nextMembers });
        return finalizeModel(
          project, model, after, command.type, "cmd.restoreIfc", { label: mod.original.label },
          [], [member.id], diagnostics
        );
      }
    }

    case "generate-structure": {
      const validationError = validateGeneratorSpec(command.spec);
      if (validationError) {
        return {
          ok: false,
          error: validationError as CommandError,
          diagnostics: [],
        };
      }
      const generated = materializeGeneratedStructure(
        command.spec,
        (i) => nextSequentialLabel("N", usedNodeLabels, model.nodes.length + i + 1),
        (i) => nextSequentialLabel("M", usedMemberLabels, model.members.length + i + 1),
        () => makeUniqueId(usedIds)
      );
      if (!generated) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const after: StructuralModel = {
        ...model,
        nodes: [...model.nodes, ...generated.nodes],
        members: [...model.members, ...(command.sectionId || command.materialId ? generated.members.map((member) => ({
          ...member, sectionId: command.sectionId, materialId: command.materialId,
        })) : generated.members)],
      };
      const createdIds = [...generated.nodes.map((n) => n.id), ...generated.members.map((m) => m.id)];
      return finalizeModel(
        project, model, after, command.type, "cmd.generate", {
          kind: command.spec.kind,
          nodes: generated.nodes.length,
          members: generated.members.length,
        },
        createdIds, createdIds, diagnostics
      );
    }

    case "create-rigid-link": {
      const label = command.label.trim();
      if (!command.id.trim() || !label || usedIds.has(command.id)) {
        return { ok: false, error: "duplicate-id", diagnostics: [] };
      }
      const master = query.getNode(command.masterNodeId);
      const slave = query.getNode(command.slaveNodeId);
      if (!master || !slave) return { ok: false, error: "missing-entity", diagnostics: [] };
      if (master.id === slave.id) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      if (command.dofs.length === 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      if (command.eccentricityM && !finiteVector(command.eccentricityM)) {
        return { ok: false, error: "invalid-parameters", diagnostics: [] };
      }
      const link: StructuralRigidLink = {
        id: command.id,
        label,
        masterNodeId: master.id,
        slaveNodeId: slave.id,
        kind: command.kind,
        dofs: [...new Set(command.dofs)],
        frame: command.frame ?? "global",
        ...(command.eccentricityM ? { eccentricityM: cleanZero(command.eccentricityM) } : {}),
        ...(command.notes ? { notes: command.notes } : {}),
        provenance: userProvenance,
      };
      const after: StructuralModel = {
        ...model,
        rigidLinks: [...(model.rigidLinks ?? []), link],
      };
      return finalizeModel(
        project, model, after, command.type, "cmd.createRigidLink", { label },
        [link.id], [link.id, master.id, slave.id], diagnostics,
      );
    }

    case "update-rigid-link": {
      const existing = (model.rigidLinks ?? []).find((rl) => rl.id === command.id);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const masterId = command.masterNodeId ?? existing.masterNodeId;
      const slaveId = command.slaveNodeId ?? existing.slaveNodeId;
      if (!query.getNode(masterId) || !query.getNode(slaveId)) {
        return { ok: false, error: "missing-entity", diagnostics: [] };
      }
      if (masterId === slaveId) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      const nextDofs = command.dofs ? [...new Set(command.dofs)] : existing.dofs;
      if (nextDofs.length === 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      if (command.eccentricityM && !finiteVector(command.eccentricityM)) {
        return { ok: false, error: "invalid-parameters", diagnostics: [] };
      }
      const updated: StructuralRigidLink = {
        ...existing,
        label: command.label?.trim() || existing.label,
        masterNodeId: masterId,
        slaveNodeId: slaveId,
        kind: command.kind ?? existing.kind,
        dofs: nextDofs,
        frame: command.frame ?? existing.frame,
        ...(command.eccentricityM !== undefined ? { eccentricityM: cleanZero(command.eccentricityM) } : {}),
        ...(command.notes !== undefined ? { notes: command.notes } : {}),
      };
      const after: StructuralModel = {
        ...model,
        rigidLinks: (model.rigidLinks ?? []).map((rl) => (rl.id === existing.id ? updated : rl)),
      };
      return finalizeModel(
        project, model, after, command.type, "cmd.updateRigidLink", { label: updated.label },
        [], [updated.id, masterId, slaveId], diagnostics,
      );
    }

    case "delete-rigid-link": {
      const existing = (model.rigidLinks ?? []).find((rl) => rl.id === command.id);
      if (!existing) return { ok: false, error: "missing-entity", diagnostics: [] };
      const remaining = (model.rigidLinks ?? []).filter((rl) => rl.id !== command.id);
      const after: StructuralModel = { ...model };
      if (remaining.length > 0) (after as { rigidLinks?: readonly StructuralRigidLink[] }).rigidLinks = remaining;
      else delete (after as { rigidLinks?: readonly StructuralRigidLink[] }).rigidLinks;
      return finalizeModel(
        project, model, after, command.type, "cmd.deleteRigidLink", { label: existing.label },
        [], [existing.id, existing.masterNodeId, existing.slaveNodeId], diagnostics,
      );
    }

    case "set-member-end-offsets": {
      const member = query.getMember(command.memberId);
      if (!member) return { ok: false, error: "missing-entity", diagnostics: [] };
      const startOff = command.endOffsetsM?.start;
      const endOff = command.endOffsetsM?.end;
      if ((startOff && !finiteVector(startOff)) || (endOff && !finiteVector(endOff))) {
        return { ok: false, error: "invalid-parameters", diagnostics: [] };
      }
      const hasStart = startOff && (Math.abs(startOff[0]) > 0 || Math.abs(startOff[1]) > 0 || Math.abs(startOff[2]) > 0);
      const hasEnd = endOff && (Math.abs(endOff[0]) > 0 || Math.abs(endOff[1]) > 0 || Math.abs(endOff[2]) > 0);
      recordIfcMemberModification(modifications, member, "set-member-end-offsets");
      const nextMember: StructuralMember = { ...member };
      if (hasStart || hasEnd) {
        (nextMember as { endOffsetsM?: Readonly<{ start?: Vector; end?: Vector }> }).endOffsetsM = {
          ...(hasStart ? { start: cleanZero(startOff!) } : {}),
          ...(hasEnd ? { end: cleanZero(endOff!) } : {}),
        };
        (nextMember as { endOffsetsFrame?: "global" | "local" }).endOffsetsFrame = command.endOffsetsFrame ?? member.endOffsetsFrame ?? "global";
        delete (nextMember as { unresolvedEndOffsets?: true }).unresolvedEndOffsets;
      } else {
        delete (nextMember as { endOffsetsM?: Readonly<{ start?: Vector; end?: Vector }> }).endOffsetsM;
        delete (nextMember as { endOffsetsFrame?: "global" | "local" }).endOffsetsFrame;
        delete (nextMember as { unresolvedEndOffsets?: true }).unresolvedEndOffsets;
      }
      const after = withModifications({
        ...model,
        members: model.members.map((m) => (m.id === member.id ? nextMember : m)),
      });
      return finalizeModel(
        project, model, after, command.type, "cmd.setEndOffsets", { label: member.label },
        [], [member.id], diagnostics,
      );
    }

    case "connect-intersection": {
      if (!finiteVector(command.point) || command.memberIds.length === 0) {
        return { ok: false, error: "invalid-parameters", diagnostics: [] };
      }
      const uniqueMemberIds = [...new Set(command.memberIds)];
      let junctionNodeId = command.existingNodeId;
      const subCommands: StructuralCommand[] = [];
      if (junctionNodeId) {
        if (!query.getNode(junctionNodeId)) return { ok: false, error: "missing-entity", diagnostics: [] };
      } else {
        // Reuse an existing node already within project tolerance if present
        const coincident = model.nodes.find((n) => distance(n.position, command.point) <= Math.max(tol, 1e-6));
        if (coincident) {
          junctionNodeId = coincident.id;
        } else {
          junctionNodeId = makeUniqueId(usedIds);
          subCommands.push({
            type: "create-node",
            id: junctionNodeId,
            label: nextSequentialLabel("N", usedNodeLabels, model.nodes.length + 1),
            position: cleanZero(command.point),
          });
        }
      }
      for (const mId of uniqueMemberIds) {
        const mem = query.getMember(mId);
        if (!mem) return { ok: false, error: "missing-entity", diagnostics: [] };
        // Skip splitting if node is already an endpoint of this member
        if (mem.startNodeId === junctionNodeId || mem.endNodeId === junctionNodeId) continue;
        subCommands.push({
          type: "split-member",
          memberId: mId,
          mode: { kind: "existing-node", nodeId: junctionNodeId },
        });
      }
      if (subCommands.length === 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };
      return runStructuralTransaction(project, modelId, subCommands, "cmd.connectIntersection");
    }
  }
}

/**
 * Atomic multi-step transaction runner.
 * Either commits all commands as one combined reversible ChangeSet or rolls back cleanly
 * leaving zero orphan nodes or partial mutations.
 */
export function runStructuralTransaction(
  project: StructuralProject,
  modelId: string,
  commands: readonly StructuralCommand[],
  summaryKey = "cmd.transaction"
): CommandExecutionResult {
  const initialModel = project.models.find((m) => m.id === modelId);
  if (!initialModel) return { ok: false, error: "unknown-model", diagnostics: [] };
  if (commands.length === 0) return { ok: false, error: "invalid-parameters", diagnostics: [] };

  let current = project;
  const createdIds: string[] = [];
  const affectedIds: string[] = [];
  const diagnostics: StructuralDiagnostic[] = [];

  for (const cmd of commands) {
    const res = executeStructuralCommand(current, modelId, cmd);
    if (!res.ok) {
      // Atomic rollback: return error without returning any intermediate state
      return { ok: false, error: res.error, diagnostics: [...diagnostics, ...res.diagnostics] };
    }
    current = res.project;
    createdIds.push(...res.createdIds);
    affectedIds.push(...res.affectedIds);
    diagnostics.push(...res.diagnostics);
  }

  const finalModel = current.models.find((m) => m.id === modelId)!;
  return finalizeModel(
    project,
    initialModel,
    finalModel,
    "transaction",
    summaryKey,
    { count: commands.length },
    createdIds,
    [...new Set(affectedIds)],
    diagnostics
  );
}

/**
 * V0.2 backward-compatible wrapper around executeStructuralCommand.
 */
export function applyStructuralCommand(
  project: StructuralProject,
  modelId: string,
  command: StructuralCommand
): CommandResult {
  const result = executeStructuralCommand(project, modelId, command);
  return result.ok ? { project: result.project } : { error: result.error };
}

export function previewEntityTransform(
  model: StructuralModel,
  entityIds: readonly string[],
  mapPoint: (p: Vector) => Vector
): {
  readonly nodes: readonly { readonly id: string; readonly position: Vector }[];
  readonly members: readonly { readonly id: string; readonly start: Vector; readonly end: Vector }[];
} {
  const { nodeIds } = resolveAffectedNodesAndMembers(model, entityIds);
  const transformedPos = new Map<string, Vector>();
  const nodes: { id: string; position: Vector }[] = [];
  for (const n of model.nodes) {
    if (nodeIds.has(n.id)) {
      const pos = mapPoint(n.position);
      transformedPos.set(n.id, pos);
      nodes.push({ id: n.id, position: pos });
    } else {
      transformedPos.set(n.id, n.position);
    }
  }
  const members: { id: string; start: Vector; end: Vector }[] = [];
  for (const m of model.members) {
    if (nodeIds.has(m.startNodeId) || nodeIds.has(m.endNodeId)) {
      const s = transformedPos.get(m.startNodeId);
      const e = transformedPos.get(m.endNodeId);
      if (s && e) members.push({ id: m.id, start: s, end: e });
    }
  }
  return { nodes, members };
}

export function isEntityModifiedFromIfc(model: StructuralModel, entityId: string): EntityModification | undefined {
  return model.modifications?.find((m) => m.entityId === entityId);
}

export function getEntityGroups(model: StructuralModel, entityId: string): readonly StructuralGroup[] {
  return (model.groups ?? []).filter((g) => g.entityIds.includes(entityId));
}

export function getNextEntityLabel(prefix: string, entries: readonly Entity[], padWidth = 3): string {
  const used = new Set(entries.map((e) => e.label));
  return nextSequentialLabel(prefix, used, entries.length + 1, padWidth);
}

export { dot, subtract };
