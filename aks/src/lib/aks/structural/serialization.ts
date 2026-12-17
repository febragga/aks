import type { StructuralMaterial, StructuralProject, StructuralSection } from "./model.ts";
import { constitutiveModels, materialCategories, materialDiagnosticCodes, materialPropertyUnits } from "./materials/types.ts";
import { entityCollections } from "./query.ts";
import { sectionFamilies } from "./sections/geometry.ts";

type Check = (value: unknown) => boolean;
const string: Check = (v) => typeof v === "string";
const id: Check = (v) => typeof v === "string" && v.trim().length > 0;
const numeric: Check = (v) => typeof v === "number" && Number.isFinite(v);
const positive: Check = (v) => numeric(v) && (v as number) > 0;
const nonnegative: Check = (v) => numeric(v) && (v as number) >= 0;
const count: Check = (v) => Number.isSafeInteger(v) && nonnegative(v);
const express: Check = (v) => Number.isSafeInteger(v) && positive(v);
const choices = (...options: readonly unknown[]): Check => (v) => options.includes(v);
const either = (...checks: Check[]): Check => (v) => checks.some((check) => check(v));
const optional = (check: Check): Check => (v) => v === undefined || check(v);
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const record = (check: Check): Check => (v) => object(v) && Object.values(v).every(check);
const shape = (fields: Record<string, Check>): Check => (v) => object(v)
  && Object.entries(fields).every(([key, check]) => check(Object.hasOwn(v, key) ? v[key] : undefined))
  && Object.keys(v).every((key) => Object.hasOwn(fields, key));
const finiteTuple = (size: number): Check => (v) => Array.isArray(v) && v.length === size && v.every(numeric);
const vector = finiteTuple(3), point = finiteTuple(2);
const scalar = either(string, numeric, choices(true, false, null));
const attributes = record(either(scalar, list(scalar)));
const reference = shape({ sourceId: id, className: id, expressId: express, globalId: optional(id) });
const provenance = shape({
  origin: choices("ifc-declared", "ifc-derived", "user", "parametric", "catalog", "cad", "computed", "assumed", "unknown"),
  confidence: optional(choices("verified-data", "partial", "unknown")), method: optional(string),
  references: optional(list(reference)),
});
const entity = { id, label: id, provenance };
const frame = shape({ origin: vector, x: vector, y: vector, z: vector, basis: choices("declared", "derived") });
const sectionProps = shape({
  areaM2: optional(numeric), centroidM: optional(point), iyM4: optional(numeric), izM4: optional(numeric),
  iyzM4: optional(numeric), principalRotationRad: optional(numeric), torsionM4: optional(numeric),
  elasticModulusYM3: optional(numeric), elasticModulusZM3: optional(numeric), shearAreaYM2: optional(numeric),
  shearAreaZM2: optional(numeric), warpingM6: optional(numeric),
});
const declared = shape({ value: numeric, unit: string, siValue: optional(numeric), reference: optional(reference),
  attachedTo: optional(reference), unitSource: optional(choices("explicit", "project", "dimensionless")) });
const condition = either(shape({ type: choices("free", "fixed", "unknown") }), shape({ type: choices("spring"), stiffness: positive }));
const conditions = shape({ tx: optional(condition), ty: optional(condition), tz: optional(condition),
  rx: optional(condition), ry: optional(condition), rz: optional(condition) });
const end = choices("start", "end");
const target = shape({ kind: choices("node", "member", "surface"), id });
const loadTarget = shape({ kind: choices("node", "member", "surface", "model"), id });
const spanBasis = optional(choices("clear-span", "centerline"));
const positionBasis = optional(choices("relative", "absolute-m"));
const surfaceAreaBasis = optional(choices("actual-surface", "projected-horizontal"));
const surfaceVariation = optional(either(
  shape({ kind: choices("linear"), referenceLocal: point, gradientXPaPerM: vector, gradientYPaPerM: vector }),
  shape({ kind: choices("unsupported"), description: optional(string) }),
));
const selfWeightScope = optional(either(
  shape({ mode: choices("all-members") }),
  shape({ mode: choices("members"), memberIds: list(id) }),
  shape({ mode: choices("all-surfaces") }),
  shape({ mode: choices("surfaces"), surfaceIds: list(id) }),
  shape({ mode: choices("all-structural") }),
));
const transferConfig = optional(shape({
  strategy: choices("one-way", "two-way-tributary", "direct", "fem-surface", "recommended"),
  spanDirectionLocal: optional(point),
  supportMemberIds: optional(list(id)),
  activeRepresentation: optional(choices("member-equivalent", "fem-surface")),
  eligible: optional(choices(true, false)),
}));
const action = either(
  shape({ type: choices("point"), forceN: optional(vector), momentNm: optional(vector), positionM: optional(numeric),
    position: optional(numeric), positionBasis, spanBasis }),
  shape({ type: choices("line"), forceNPerM: optional(vector), endForceNPerM: optional(vector),
    momentNmPerM: optional(vector), endMomentNmPerM: optional(vector), startPosition: optional(numeric),
    endPosition: optional(numeric), positionBasis, spanBasis,
    lengthMetric: optional(either(shape({ kind: choices("true") }),
      shape({ kind: choices("projected"), projectionAxis: either(choices("global-x", "global-y", "global-z"), vector) }))) }),
  shape({ type: choices("surface"), pressurePa: vector, areaBasis: surfaceAreaBasis,
    regionM: optional(list(vector)), regionLocal: optional(list(point)), variation: surfaceVariation }),
  shape({ type: choices("surface-line"), startLocal: point, endLocal: point,
    forceNPerM: vector, endForceNPerM: optional(vector), momentNmPerM: optional(vector), endMomentNmPerM: optional(vector) }),
  shape({ type: choices("surface-point"), pointLocal: point, forceN: optional(vector), momentNm: optional(vector) }),
  shape({ type: choices("temperature"), changeK: numeric, gradientBasis: optional(choices("face-delta-k", "gradient-k-per-m")),
    deltaY: optional(numeric), deltaZ: optional(numeric), spanBasis }),
  shape({ type: choices("displacement"), translationM: optional(vector), rotationRad: optional(vector) }),
  shape({ type: choices("self-weight"), accelerationMS2: vector, factor: optional(numeric), spanBasis, scope: selfWeightScope }),
);
const diagnostic = shape({
  code: choices("invalid-position", "invalid-reference", "short-member", "isolated-node", "coincident-nodes", "duplicate-member",
    "invalid-frame", "missing-section", "missing-material", "missing-section-properties", "missing-material-properties",
    "unknown-length-unit", "unsupported-representation", "unsupported-record", "unresolved-connection", "unassigned-items",
    "ambiguous-assignment", "ambiguous-property", "physical-only", "partial-conditions", "missing-load-units", "ambiguous-projected-load",
    "modified-from-ifc", "non-transferable-property", "conflicting-boundary-condition",
    "invalid-section-geometry", "unsupported-section-geometry", "missing-section-torsion", "invalid-section-orientation",
    "affected-adjacent-members", "apparent-crossing-rejected", ...materialDiagnosticCodes),
  category: choices("integrity", "geometry", "import", "readiness", "authoring"), severity: choices("error", "warning", "info"),
  entityId: optional(id), evidence: optional(list(either(string, numeric))), provenance,
});
const memberType = choices("generic", "beam", "column", "frame", "truss", "cable", "rigid-link", "spring");
const groupSchema = shape({
  ...entity,
  entityIds: list(id),
  visible: optional(choices(true, false)),
  color: optional(string),
});
const snapshotSchema = shape({
  label: id,
  position: optional(vector),
  startNodeId: optional(id),
  endNodeId: optional(id),
  type: optional(memberType),
  referenceZ: optional(vector),
  rollRad: optional(numeric),
  sectionAssignment: optional(shape({ sectionId: optional(id), rotationRad: optional(numeric), reflected: optional(choices(true, false)) })),
  materialAssignment: optional(shape({ materialId: optional(id) })),
});
const modificationSchema = shape({
  entityId: id,
  kind: choices("node", "member"),
  original: snapshotSchema,
  modifiedAt: string,
  reason: optional(string),
});
const cplaneSchema = shape({
  id,
  label: id,
  preset: choices("world-xy", "world-xz", "world-yz", "top", "bottom", "front", "back", "left", "right", "custom"),
  origin: vector,
  u: vector,
  v: vector,
  normal: vector,
});
const gridSchema = shape({
  visible: choices(true, false),
  snapEnabled: choices(true, false),
  majorSpacingM: positive,
  minorSpacingM: positive,
  subdivisions: express,
  extentM: positive,
});
const modelingSchema = shape({
  cplane: optional(cplaneSchema),
  grid: optional(gridSchema),
  polarIncrementDeg: optional(positive),
});
const dxfMetadata = shape({
  format: choices("dxf"), fileName: (v) => typeof v === "string" && /^[^/\\\u0000-\u001f]{1,255}$/.test(v),
  sha256: optional((v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v)),
  version: optional(string), declaredUnitCode: optional(Number.isSafeInteger),
  confirmedUnit: choices("mm", "cm", "m", "in", "ft"), metersPerUnit: positive,
  originWcsM: vector, yAxisWcs: vector, zAxisWcs: vector, planarDeviationM: nonnegative,
  planarityToleranceM: positive, coincidenceToleranceM: positive, sourceEntityCount: count, unsupportedEntityCount: count,
  selectedLayers: list(string), selectedEntityIds: list(id), regionIndex: optional(count),
  duplicateSegmentsRemoved: count, degenerateSegmentsRemoved: count, maxCoincidenceShiftM: nonnegative,
  advancedProperties: choices("unavailable"),
  repairs: list(shape({ ends: (v) => Array.isArray(v) && v.length === 2 && v.every(point), midpoint: point, distanceM: positive })),
  curves: list(shape({ entityId: id, kind: choices("ARC", "CIRCLE", "bulge"), centerM: vector, radiusM: positive, normal: vector,
    startDirection: vector, sweepRad: numeric, chordDeviationM: nonnegative })),
});
const sectionSchema = shape({ ...entity, category: choices("ifc", "parametric", "catalog", "custom"), profileType: optional(string),
  dimensionsM: optional(record(numeric)), geometry: optional(shape({ outer: list(list(point)), holes: list(list(point)),
    toleranceM: positive, referenceOriginM: optional(point), approximated: optional(choices(true, false)), maxChordDeviationM: optional(nonnegative) })),
  properties: optional(sectionProps), attributes: optional(attributes),
  definition: optional(shape({ family: choices(...sectionFamilies), dimensionsM: record(numeric) })),
  placement: optional(shape({ originM: point, rotationRad: numeric })), revision: optional(express),
  useSourceOrigin: optional(choices(true, false)), insertionM: optional(point), customImport: optional(dxfMetadata),
  catalog: optional(shape({ id, source: id, edition: id, url: id, region: id, originalUnits: id, license: id })) });

export function isSectionDocument(value: unknown): value is StructuralSection {
  return sectionSchema(value);
}

const propertySource = shape({
  method: choices("entered", "catalog", "ifc"), source: optional(string), standard: optional(string), edition: optional(string),
  conditions: optional(string), basis: optional(choices("mean", "characteristic", "nominal", "design", "unspecified")),
  original: optional(shape({ value: numeric, unit: id })),
});
const materialSchema = shape({
  ...entity, category: optional(choices(...materialCategories)), structuralClass: optional(string),
  constitutiveModel: optional(choices(...constitutiveModels)), suggestedCategory: optional(choices(...materialCategories)),
  ifcConstitutiveModel: optional(string), idealizationSource: optional(choices("ifc-category-and-mechanical-pset", "user-confirmed")),
  elastic: optional(shape({ ePa: optional(numeric), gPa: optional(numeric), poisson: optional(numeric), bulkPa: optional(numeric) })),
  strength: optional(shape({ compressionPa: optional(numeric), tensionPa: optional(numeric), yieldPa: optional(numeric), ultimatePa: optional(numeric) })),
  densityKgM3: optional(numeric), unitWeightNPerM3: optional(numeric), thermalExpansionPerK: optional(numeric),
  declared: optional(record(declared)), revision: optional(express), notes: optional(string), imported: optional(choices(true)),
  ifcAttributes: optional(attributes),
  catalog: optional(shape({ id, standard: id, edition: id, source: id, license: id })),
  appearance: optional(shape({ colorHex: (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) })),
  extendedParameters: optional(record(either(numeric, string, choices(true, false)))),
  composition: optional(shape({ root: reference, constituents: list(reference), attributes,
    records: optional(list(shape({ reference, attributes }))) })),
  importConflicts: optional(list(choices(...Object.keys(materialPropertyUnits)))),
  propertySources: optional(shape(Object.fromEntries(Object.keys(materialPropertyUnits).map((key) => [key, optional(propertySource)])))),
});

export function isMaterialDocument(value: unknown): value is StructuralMaterial {
  return materialSchema(value);
}

const confirmation = choices("proposed", "confirmed");
const surfaceDomain = either(shape({ kind: choices("point"), point }), shape({ kind: choices("line"), start: point, end: point }));
const surfaceLayer = shape({ id, label: id, thicknessM: numeric, materialId: optional(id) });
const surfaceSection = shape({ ...entity, family: choices("homogeneous-constant", "multilayer"), thicknessM: numeric,
  materialId: optional(id), layers: optional(list(surfaceLayer)), constitutiveModel: choices("linear-elastic-isotropic", "unspecified"),
  assumptions: optional(list(string)), metadata: optional(attributes) });
const nativeSurface = shape({ ...entity, type: choices("planar"),
  physicalKind: choices("slab", "wall", "foundation-slab", "roof-slab", "ramp", "generic"),
  behavior: choices("plate", "membrane", "shell", "unspecified"), frame, outer: list(point), sectionId: optional(id),
  reference: either(shape({ kind: choices("top", "middle", "bottom") }), shape({ kind: choices("custom"), offsetM: numeric })),
  openings: list(shape({ ...entity, kind: choices("through", "recess", "niche", "interference", "candidate"),
    loop: list(point), confirmation })),
  connections: list(shape({ ...entity, target, domain: surfaceDomain, targetDomain: optional(surfaceDomain),
    memberInterval: optional(point), eccentricityM: optional(vector), continuity: choices("contact", "undefined", "rigid", "released", "elastic"),
    conditions: optional(conditions), frame: optional(choices("global", "surface-local")), confirmation })),
  boundaries: list(shape({ ...entity, kind: choices("point-support", "line-support", "edge-restraint", "free-edge"),
    domain: surfaceDomain, conditions, frame: choices("global", "surface-local") })), confirmation, metadata: optional(attributes) });

const model = shape({
  ...entity,
  nodes: list(shape({ ...entity, position: vector })),
  members: list(shape({ ...entity, startNodeId: id, endNodeId: id, type: memberType, declaredType: optional(string),
    referenceZ: optional(vector), rollRad: optional(numeric), sectionId: optional(id), materialId: optional(id),
    sectionRotationRad: optional(numeric), sectionReflected: optional(choices(true, false)),
    endOffsetsM: optional(shape({ start: optional(vector), end: optional(vector) })),
    endOffsetsFrame: optional(choices("global", "local")),
    unresolvedEndOffsets: optional(choices(true)),
    parentMemberId: optional(id),
    ifcMaterialAssociations: optional(list(reference)) })),
  surfaces: list(either(nativeSurface, shape({ ...entity, type: choices("surface", "plate", "shell", "membrane"), contoursM: optional(list(list(vector))),
    placement: optional(frame), attributes: optional(attributes) }))),
  surfaceSections: optional(list(surfaceSection)),
  sections: list(sectionSchema),
  materials: list(materialSchema),
  connections: list(shape({ ...entity, memberId: id, nodeId: id, end: optional(end), status: choices("declared", "proposed"),
    conditions: optional(conditions), frame: optional(frame), eccentricityM: optional(vector) })),
  supports: list(shape({ ...entity, target, conditions, frame: optional(frame), notes: optional(string),
    preset: optional(choices("fixed", "pinned", "roller-x", "roller-y", "roller-z", "roller-normal-z", "elastic", "oriented", "custom")) })),
  releases: list(shape({ ...entity, memberId: id, end, conditions, notes: optional(string),
    preset: optional(choices("pinned-bending", "pinned-ry", "pinned-rz", "axial-slider", "torsion-free", "partial-spring", "custom")) })),
  loadCases: list(shape({ ...entity, category: optional(string), description: optional(string), unavailableActions: optional(list(reference)) })),
  loads: list(shape({ ...entity, target: loadTarget, caseId: optional(id), frame: either(choices("global", "local"), frame),
    action, active: optional(choices(true, false)), transfer: transferConfig, sourceActionId: optional(id), notes: optional(string), declared: optional(record(declared)) })),
  combinations: list(shape({ ...entity, factors: list(shape({ caseId: id, factor: numeric, reference: optional(reference) })),
    method: optional(choices("linear-superposition")), limitState: optional(choices("uls", "sls", "custom")), notes: optional(string) })),
  physicalAssociations: list(shape({ analyticalId: id, physical: reference, relation: reference, method: choices("ifc-explicit", "ifc-derived") })),
  retained: list(shape({ ...entity, attributes, representationIds: list(express) })),
  importDiagnostics: list(diagnostic),
  rigidLinks: optional(list(shape({
    ...entity,
    masterNodeId: id,
    slaveNodeId: id,
    eccentricityM: optional(vector),
    kind: choices("rigid-full", "rigid-translational", "diaphragm-xy", "custom"),
    dofs: list(choices("tx", "ty", "tz", "rx", "ry", "rz")),
    frame: either(choices("global", "local"), frame),
    physicalReferences: optional(list(reference)),
    notes: optional(string),
    metadata: optional(record(either(string, numeric, choices(true, false)))),
  }))),
  groups: optional(list(groupSchema)),
  modifications: optional(list(modificationSchema)),
});
const source = shape({ id, revisionId: id, format: choices("ifc", "manual", "parametric", "cad"), name: id,
  schema: optional(string), sha256: optional(id), crs: optional(string),
  units: optional(record(shape({ unit: string, siFactor: either(positive, choices(null)), siOffset: optional(numeric) }))) });
const projectSchema = shape({ id, revisionId: id, schemaVersion: choices(1), name: id, units: choices("SI"),
  displayLength: choices("m", "mm", "cm"), coordinateSystem: choices("right-handed-z-up"), toleranceM: positive,
  sources: list(source), models: list(model), modeling: optional(modelingSchema) });

export type ProjectFileError = "project-json" | "project-version" | "project-schema" | "project-references" | "project-size";
export const structuralFileLimit = 64 * 1024 * 1024;

function referencesAreValid(project: StructuralProject) {
  const sources = new Set(project.sources.map(({ id }) => id));
  const ids = new Set([project.id, project.revisionId, ...sources]);
  if (ids.size !== project.sources.length + 2) return false;
  const validProvenance = (provenance: StructuralProject["models"][number]["provenance"]) =>
    (provenance.references ?? []).every(({ sourceId }) => sources.has(sourceId));
  for (const model of project.models) {
    if (ids.has(model.id) || !validProvenance(model.provenance)) return false;
    ids.add(model.id);
    const local = new Map<string, typeof entityCollections[number]>();
    for (const collection of entityCollections) for (const entity of model[collection]) {
      if (ids.has(entity.id) || !validProvenance(entity.provenance)) return false;
      ids.add(entity.id);
      local.set(entity.id, collection);
    }
    const validTarget = (target: { kind: string; id: string }) => local.get(target.id) === target.kind + "s";
    const surfaceSectionIds = new Set<string>();
    for (const section of model.surfaceSections ?? []) {
      if (ids.has(section.id) || !validProvenance(section.provenance)
        || (section.materialId && local.get(section.materialId) !== "materials")
        || section.layers?.some((layer) => layer.materialId && local.get(layer.materialId) !== "materials")) return false;
      ids.add(section.id);
      surfaceSectionIds.add(section.id);
    }
    const nativeIds = new Set(model.surfaces.filter((surface) => surface.type === "planar").map(({ id }) => id));
    for (const surface of model.surfaces) {
      if (surface.type !== "planar") continue;
      if (surface.sectionId && !surfaceSectionIds.has(surface.sectionId)) return false;
      for (const entity of [...surface.openings, ...surface.connections, ...surface.boundaries]) {
        if (ids.has(entity.id) || !validProvenance(entity.provenance)) return false;
        ids.add(entity.id);
      }
      if (surface.connections.some(({ target }) => !validTarget(target) || target.id === surface.id
        || (target.kind === "surface" && !nativeIds.has(target.id)))) return false;
    }
    const members = new Map(model.members.map((item) => [item.id, item]));
    if (model.members.some((m) => local.get(m.startNodeId) !== "nodes" || local.get(m.endNodeId) !== "nodes" ||
      (m.sectionId && local.get(m.sectionId) !== "sections") || (m.materialId && local.get(m.materialId) !== "materials"))) return false;
    if (model.connections.some((c) => {
      const member = members.get(c.memberId);
      return !member || local.get(c.nodeId) !== "nodes" || (c.end === "start" && member.startNodeId !== c.nodeId) ||
        (c.end === "end" && member.endNodeId !== c.nodeId);
    })) return false;
    if (model.supports.some(({ target }) => !validTarget(target)) || model.releases.some(({ memberId }) => !members.has(memberId))) return false;
    if (model.loads.some(({ target, caseId, action, transfer }) => (target.kind === "model"
      ? target.id !== model.id || action.type !== "self-weight" : !validTarget(target)) || (caseId && local.get(caseId) !== "loadCases")
      || (action.type === "self-weight" && action.scope?.mode === "members" && action.scope.memberIds.some((id) => !members.has(id)))
      || (action.type === "self-weight" && action.scope?.mode === "surfaces" && action.scope.surfaceIds.some((id) => local.get(id) !== "surfaces"))
      || (transfer?.supportMemberIds?.some((id) => !members.has(id)))) ||
      model.combinations.some(({ factors }) => factors.some(({ caseId }) => local.get(caseId) !== "loadCases"))) return false;
    if (model.physicalAssociations.some(({ analyticalId, physical, relation }) => !local.has(analyticalId) ||
      !sources.has(physical.sourceId) || physical.sourceId !== relation.sourceId)) return false;
    const validSource = (ref?: { sourceId: string }) => !ref || sources.has(ref.sourceId);
    if (model.loads.some(({ declared }) => Object.values(declared ?? {}).some((value) => !validSource(value.reference) || !validSource(value.attachedTo)))
      || model.loadCases.some(({ unavailableActions }) => unavailableActions?.some((ref) => !validSource(ref)))
      || model.combinations.some(({ factors }) => factors.some(({ reference }) => !validSource(reference)))) return false;
    if (model.members.some(({ ifcMaterialAssociations }) => ifcMaterialAssociations?.some((ref) => !validSource(ref)))) return false;
    for (const material of model.materials) {
      // A portable copy retains citations to the external file. Imported identities remain project-local.
      if (!material.imported && material.provenance.method === "copy-from-ifc-material") continue;
      if (Object.values(material.declared ?? {}).some(({ reference, attachedTo }) => !validSource(reference) || !validSource(attachedTo))) return false;
      const composition = material.composition;
      if (composition && (!validSource(composition.root) || composition.constituents.some((ref) => !validSource(ref))
        || composition.records?.some(({ reference }) => !validSource(reference)))) return false;
    }
    if (model.importDiagnostics.some((item) => !validProvenance(item.provenance) || (item.entityId && !local.has(item.entityId)))) return false;
    for (const link of model.rigidLinks ?? []) {
      if (ids.has(link.id) || !validProvenance(link.provenance)) return false;
      ids.add(link.id);
      if (local.get(link.masterNodeId) !== "nodes" || local.get(link.slaveNodeId) !== "nodes") return false;
      if (link.physicalReferences?.some((ref) => !validSource(ref))) return false;
    }
    for (const group of model.groups ?? []) {
      if (ids.has(group.id) || !validProvenance(group.provenance)) return false;
      ids.add(group.id);
      if (group.entityIds.some((eid) => !local.has(eid))) return false;
    }
    for (const mod of model.modifications ?? []) {
      const sectionId = mod.original.sectionAssignment?.sectionId;
      const materialId = mod.original.materialAssignment?.materialId;
      if (!local.has(mod.entityId) || (sectionId && local.get(sectionId) !== "sections")
        || (materialId && local.get(materialId) !== "materials")) return false;
    }
  }
  return true;
}

function parseDocument(value: unknown): StructuralProject {
  if (!object(value) || value.schemaVersion !== 1) throw new Error("project-version" satisfies ProjectFileError);
  if (!projectSchema(value)) throw new Error("project-schema" satisfies ProjectFileError);
  const project = value as unknown as StructuralProject;
  if (!referencesAreValid(project)) throw new Error("project-references" satisfies ProjectFileError);
  return project;
}

/**
 * Deterministic normalization helper: validates and returns a canonical schemaVersion 1
 * StructuralProject preserving all V0.2–V0.4.1 fields, IDs, IFC references, loads, and links.
 */
export function normalizeStructuralProject(project: StructuralProject): StructuralProject {
  return parseDocument(project);
}

export function serializeStructuralProject(project: StructuralProject) {
  parseDocument(project);
  const content = JSON.stringify(project, null, 2) + "\n";
  if (new TextEncoder().encode(content).byteLength > structuralFileLimit) throw new Error("project-size" satisfies ProjectFileError);
  return content;
}

export function deserializeStructuralProject(content: string) {
  if (content.length > structuralFileLimit) throw new Error("project-size" satisfies ProjectFileError);
  let value: unknown;
  try { value = JSON.parse(content); } catch { throw new Error("project-json" satisfies ProjectFileError); }
  return parseDocument(value);
}
