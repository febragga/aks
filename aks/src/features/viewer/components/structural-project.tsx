"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { isEntityModifiedFromIfc, type StructuralCommand } from "../../../lib/aks/structural/commands";
import { toSI } from "../../../lib/aks/structural/geometry";
import type { ConstructionPlane } from "../../../lib/aks/structural/cplane";
import {
  type Entity,
  type SourceReference,
  type StructuralDiagnostic,
  type StructuralModel,
  type StructuralProject,
  type Vector,
} from "../../../lib/aks/structural/model";
import { entityCollections, type StructuralQuery } from "../../../lib/aks/structural/query";
import type { SelectionFilter } from "../../../lib/aks/structural/selection";
import { diagnosticCopy, memberTypeCopy, structuralCopy } from "../structural-copy";
import { categoryLabels, getSectionCopy } from "../section-copy";
import { SectionPropertyTable } from "./section-preview";
import { materialCopy } from "../material-copy";
import { defaultMaterialUnits, MaterialProperties, MemberMechanicalSummary } from "./material-properties";
import type { LoadingTab } from "./load-workspace";
import { loadCopy } from "../load-copy";
import { SurfaceInspector, SurfaceLibrary, SurfaceModeler, type RegisterSurfacePicker } from "./surface-workspace";
import { MemberDerivedLoadsInspector, SurfaceLoadTransferInspector } from "./load-transfer-panel";
import type { LoadTransferReport } from "../../../lib/aks/structural/load-transfer/contracts";

const loadingTabs = new Set<Collection>(["loads", "supports", "releases", "loadCases", "combinations"]);

type Selection = (id: string | null, multi?: boolean) => void;
type Collection = typeof entityCollections[number] | "groups" | "sources" | "diagnostics";
const pageSize = 30;

function useCopy() {
  const i18n = useI18n();
  return { copy: structuralCopy[i18n.locale], language: i18n.locale === "pt-BR" ? 0 : i18n.locale === "en" ? 1 : 2, ...i18n };
}

export function ProjectExplorer({
  project,
  model,
  cplane,
  registerSurfacePicker,
  pickingSurface,
  diagnostics,
  selected,
  selectedIds = [],
  selectionFilter = "all",
  select,
  onSelectGroup,
  onFilterChange,
  onDiagnostic,
  onCommand,
  onSection,
  onMaterial,
  onLoading,
}: {
  project: StructuralProject;
  model: StructuralModel;
  cplane?: ConstructionPlane;
  registerSurfacePicker?: RegisterSurfacePicker;
  pickingSurface?: boolean;
  diagnostics: StructuralDiagnostic[];
  selected: string | null;
  selectedIds?: readonly string[];
  selectionFilter?: SelectionFilter;
  select: Selection;
  onSelectGroup?: (groupId: string) => void;
  onFilterChange?: (filter: SelectionFilter) => void;
  onDiagnostic: (diagnostic: StructuralDiagnostic) => void;
  onCommand: (command: StructuralCommand) => boolean;
  onSection?: (id?: string) => void;
  onMaterial?: (id?: string) => void;
  onLoading?: (tab: LoadingTab, id?: string) => void;
}) {
  const { copy: c, language, locale } = useCopy();
  const opt = c.modeler.options;
  const [collection, setCollection] = useState<Collection>("nodes");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [groupName, setGroupName] = useState("");
  const modelGroups = model.groups ?? [];

  const category =
    collection === "diagnostics"
      ? []
      : collection === "sources"
        ? project.sources.map((source) => ({ id: source.id, label: source.name }))
        : collection === "groups"
          ? modelGroups.map((g) => ({ id: g.id, label: g.label }))
          : model[collection];
  const keyword = filter.trim().toLowerCase();
  const entities = category.filter(({ id, label }) => !keyword || label.toLowerCase().includes(keyword) || id.toLowerCase().includes(keyword));
  const messages =
    collection === "diagnostics"
      ? diagnostics.filter((item) => !keyword || (diagnosticCopy[item.code][language] + " " + item.entityId).toLowerCase().includes(keyword))
      : [];
  const total = collection === "diagnostics" ? messages.length : entities.length;
  const entityLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const kind of entityCollections) for (const entity of model[kind]) labels.set(entity.id, entity.label);
    return labels;
  }, [model]);
  const modifiedSet = useMemo(() => new Set((model.modifications ?? []).map((m) => m.entityId)), [model.modifications]);
  const maxPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  const current = Math.min(page, maxPage);
  const start = current * pageSize;
  const groups = [...entityCollections, "groups", "sources", "diagnostics"] as const;

  return (
    <section className="aks-project-pane" data-aks-panel="project-explorer" aria-label={c.explorer}>
      <h2>{c.explorer}</h2>
      <p className="aks-project-meta">
        {model.label} · {model.nodes.length} {c.categories.nodes.toLowerCase()} · {model.members.length} {c.categories.members.toLowerCase()}
      </p>
      <CreateForms model={model} unit={project.displayLength} onCommand={onCommand} />
      <SurfaceModeler model={model} cplane={cplane} selection={selectedIds} tolerance={project.toleranceM} unit={project.displayLength}
        onCommand={onCommand} registerPicker={registerSurfacePicker} picking={pickingSurface} />
      <SurfaceLibrary model={model} unit={project.displayLength} onCommand={onCommand} />
      {onSection && <button type="button" className="gg-btn gg-btn--secondary aks-section-explorer" onClick={() => onSection()}>
        {getSectionCopy(locale).copy.library}
      </button>}
      {onMaterial && <button type="button" className="gg-btn gg-btn--secondary aks-section-explorer" onClick={() => onMaterial()}>
        {materialCopy(locale)("library")}
      </button>}
      <div className="aks-explorer-quick">
        {onFilterChange && (
          <label>
            {opt.selectionFilter}
            <select value={selectionFilter} onChange={(e) => onFilterChange(e.target.value as SelectionFilter)}>
              <option value="all">{opt.filterAll}</option>
              <option value="nodes">{opt.filterNodes}</option>
              <option value="members">{opt.filterMembers}</option>
              <option value="surfaces">{c.categories.surfaces}</option>
            </select>
          </label>
        )}
        <button
          type="button"
          className="gg-btn gg-btn--secondary gg-btn--sm aks-renumber-btn"
          disabled={!model.nodes.length && !model.members.length}
          onClick={() => onCommand({ type: "renumber-entities", kind: "both" })}
        >
          {opt.renumber}
        </button>
      </div>
      <label>
        {c.group}
        <select value={collection} onChange={(e) => { setCollection(e.target.value as Collection); setPage(0); }}>
          {groups.map((key) => (
            <option key={key} value={key}>
              {c.categories[key]} (
              {key === "sources"
                ? project.sources.length
                : key === "diagnostics"
                  ? diagnostics.length
                  : key === "groups"
                    ? modelGroups.length
                    : model[key].length}
              )
            </option>
          ))}
        </select>
      </label>
      <input
        type="search"
        aria-label={c.search}
        placeholder={c.search}
        value={filter}
        onChange={(e) => { setFilter(e.target.value); setPage(0); }}
      />
      {collection === "groups" && (
        <form
          className="aks-group-create"
          onSubmit={(e) => {
            e.preventDefault();
            const label = groupName.trim() || `G${String(modelGroups.length + 1).padStart(2, "0")}`;
            const ok = onCommand({
              type: "create-group",
              id: crypto.randomUUID(),
              label,
              entityIds: selectedIds,
            });
            if (ok) setGroupName("");
          }}
        >
          <input
            type="text"
            value={groupName}
            placeholder={opt.groupName}
            aria-label={opt.groupName}
            onChange={(e) => setGroupName(e.target.value)}
          />
          <button type="submit" className="gg-btn gg-btn--secondary gg-btn--sm">
            {opt.createGroup}
          </button>
        </form>
      )}
      {total === 0 && <p className="aks-project-meta">{c.noItems}</p>}
      {collection === "diagnostics" ? (
        <ul className="aks-project-list">
          {messages.slice(start, start + pageSize).map((item, index) => (
            <li key={index}>
              <button type="button" onClick={() => onDiagnostic(item)} data-severity={item.severity}>
                {diagnosticCopy[item.code][language]}
                {item.entityId && entityLabels.has(item.entityId) ? " · " + entityLabels.get(item.entityId) : ""}
              </button>
              {item.evidence?.length ? <small>{item.evidence.join(" · ")}</small> : null}
            </li>
          ))}
        </ul>
      ) : collection === "sources" ? (
        <ul className="aks-project-list">
          {project.sources
            .filter(({ id }) => entities.some((entry) => entry.id === id))
            .slice(start, start + pageSize)
            .map((source) => (
              <li key={source.id}>
                <strong>{source.name}</strong>
                <small>{source.schema ?? source.format} · {source.revisionId}</small>
              </li>
            ))}
        </ul>
      ) : collection === "groups" ? (
        <ul className="aks-project-list">
          {modelGroups
            .filter(({ id }) => entities.some((entry) => entry.id === id))
            .slice(start, start + pageSize)
            .map((g) => (
              <li key={g.id} className="aks-group-row">
                <div>
                  <strong>{g.label}</strong>
                  <small>{g.entityIds.length} · {g.visible === false ? "hidden" : "visible"}</small>
                </div>
                <div className="aks-group-actions">
                  {onSelectGroup && (
                    <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={() => onSelectGroup(g.id)}>
                      {opt.selectGroup}
                    </button>
                  )}
                  <button
                    type="button"
                    className="gg-btn gg-btn--ghost gg-btn--sm"
                    disabled={!selectedIds.length}
                    onClick={() => onCommand({ type: "assign-group", groupId: g.id, entityIds: selectedIds })}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="gg-btn gg-btn--ghost gg-btn--sm"
                    onClick={() => onCommand({ type: "set-group-visibility", groupId: g.id, visible: g.visible === false })}
                  >
                    {g.visible === false ? "Show" : "Hide"}
                  </button>
                  <button
                    type="button"
                    className="gg-btn gg-btn--ghost gg-btn--sm"
                    onClick={() => onCommand({ type: "delete-group", groupId: g.id })}
                  >
                    ×
                  </button>
                </div>
              </li>
            ))}
        </ul>
      ) : (
        <ul className="aks-project-list">
          {entities.slice(start, start + pageSize).map(({ id, label }) => (
            <li key={id}>
              <button
                type="button"
                aria-pressed={selected === id || selectedIds.includes(id)}
                onClick={(event) => {
                  if (onLoading && loadingTabs.has(collection) && !event.ctrlKey && !event.metaKey && !event.shiftKey) onLoading(collection as LoadingTab, id);
                  else select(id, event.ctrlKey || event.metaKey || event.shiftKey);
                }}
              >
                {label}
                {modifiedSet.has(id) ? " *" : ""}
              </button>
            </li>
          ))}
        </ul>
      )}
      {maxPage > 0 && (
        <div className="aks-project-pagination">
          <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>{c.previous}</button>
          <span>{c.page} {current + 1}/{maxPage + 1}</span>
          <button type="button" disabled={current === maxPage} onClick={() => setPage(current + 1)}>{c.next}</button>
        </div>
      )}
    </section>
  );
}

function coordinateFields(unit: StructuralProject["displayLength"], position?: Vector) {
  return (
    <div className="aks-coordinate-fields">
      {["X", "Y", "Z"].map((axis, i) => (
        <label key={axis}>
          {axis} ({unit})
          <input
            name={axis}
            type="number"
            step="any"
            required
            defaultValue={position === undefined ? undefined : position[i] / toSI("length", 1, unit)}
          />
        </label>
      ))}
    </div>
  );
}

function readPosition(form: FormData, unit: StructuralProject["displayLength"]): Vector {
  const value = (key: string) => {
    const raw = form.get(key);
    if (typeof raw !== "string" || !raw.trim()) return NaN;
    try { return toSI("length", Number(raw), unit); } catch { return NaN; }
  };
  return [value("X"), value("Y"), value("Z")];
}

function CreateForms({
  model,
  unit,
  onCommand,
}: {
  model: StructuralModel;
  unit: StructuralProject["displayLength"];
  onCommand: (command: StructuralCommand) => boolean;
}) {
  const { copy: c } = useCopy();
  const nextLabel = (prefix: string, entries: readonly Entity[]) => {
    const labels = new Set(entries.map(({ label }) => label));
    let n = entries.length + 1;
    while (labels.has(prefix + n)) n++;
    return prefix + n;
  };
  function add(event: FormEvent<HTMLFormElement>, type: "create-node" | "create-member") {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const id = crypto.randomUUID();
    const label = String(form.get("label") ?? "").trim() || nextLabel(type === "create-node" ? "N" : "M", type === "create-node" ? model.nodes : model.members);
    const success =
      type === "create-node"
        ? onCommand({ type, id, label, position: readPosition(form, unit) })
        : onCommand({ type, id, label, startNodeId: String(form.get("from") ?? ""), endNodeId: String(form.get("to") ?? "") });
    if (success) event.currentTarget.reset();
  }
  return (
    <div className="aks-project-forms">
      <details className="aks-disclosure">
        <summary>{c.addNode}</summary>
        <form onSubmit={(event) => add(event, "create-node")}>
          <label>{c.name}<input name="label" maxLength={120} placeholder={nextLabel("N", model.nodes)} /></label>
          {coordinateFields(unit)}
          <button className="gg-btn gg-btn--secondary" type="submit">{c.addNode}</button>
        </form>
      </details>
      <details className="aks-disclosure">
        <summary>{c.addMember}</summary>
        {model.nodes.length < 2 ? (
          <p className="aks-project-meta">{c.needNodes}</p>
        ) : (
          <form onSubmit={(event) => add(event, "create-member")}>
            <label>{c.name}<input name="label" maxLength={120} placeholder={nextLabel("M", model.members)} /></label>
            {(["from", "to"] as const).map((side) => (
              <label key={side}>
                {side === "from" ? c.first : c.last}
                <select name={side} required defaultValue="">
                  <option value="" disabled>{c.select}</option>
                  {model.nodes.map(({ id, label }, index) => (
                    <option key={id} value={id}>{label} · {index + 1}</option>
                  ))}
                </select>
              </label>
            ))}
            <button className="gg-btn gg-btn--secondary" type="submit">{c.addMember}</button>
          </form>
        )}
      </details>
    </div>
  );
}

export function ProjectInspector({
  model,
  query,
  selection,
  selectedIds = [],
  diagnostics,
  unit,
  tolerance,
  select,
  onSelectComponent,
  onSelectIncident,
  onInvertSelection,
  onClearSelection,
  onCommand,
  onFit,
  onPhysical,
  onIfcRecord,
  sourceAvailable,
  onSection,
  onMaterial,
  onLoading,
  loadTransferReport,
}: {
  model: StructuralModel;
  query: StructuralQuery;
  selection: string | null;
  selectedIds?: readonly string[];
  diagnostics: StructuralDiagnostic[];
  unit: StructuralProject["displayLength"];
  tolerance: number;
  select: Selection;
  onSelectComponent?: () => void;
  onSelectIncident?: () => void;
  onInvertSelection?: () => void;
  onClearSelection?: () => void;
  onCommand: (command: StructuralCommand) => boolean;
  onFit: (id: string) => void;
  onPhysical: (ref: SourceReference) => void;
  onIfcRecord: (ref: SourceReference) => void;
  sourceAvailable: (ref: SourceReference) => boolean;
  onSection?: (id?: string) => void;
  onMaterial?: (id?: string) => void;
  onLoading?: (tab: LoadingTab, id?: string) => void;
  loadTransferReport?: LoadTransferReport;
}) {
  const { copy: c, format, language, locale } = useCopy();
  const { copy: sc } = getSectionCopy(locale);
  const opt = c.modeler.options;
  const entity = selection ? query.getEntity(selection) : undefined;
  const references = entity?.provenance.references ?? [];
  const id = entity?.id ?? "";
  const node = query.getNode(id), member = query.getMember(id);
  const surface = model.surfaces.find((item) => item.id === id);
  const frame = query.getMemberFrame(id), length = query.getMemberLength(id);
  const section = query.getMemberSection(id) ?? query.getSection(id);
  const material = query.getMemberMaterial(id);
  const inspectedMaterial = query.getMaterial(id);
  const mechanics = query.getMemberStiffness(id);
  const physical = query.getPhysicalAssociations(id);
  const modification = id ? isEntityModifiedFromIfc(model, id) : undefined;
  const entityGroups = id ? query.getGroupsForEntity(id) : [];
  const items = useMemo(() => diagnostics.filter((item) => item.entityId === selection), [diagnostics, selection]);
  const number = (n: number) => format.number(n, { maximumFractionDigits: 8 });
  const lengthValue = (n: number) => number(n / toSI("length", 1, unit));
  const vector = (v: Vector, convert = number) => v.map(convert).join(" · ");
  const link = (targetId: string, label?: string, tab?: LoadingTab) => (
    <button className="aks-project-link" type="button" onClick={() => tab && onLoading ? onLoading(tab, targetId) : select(targetId)}>
      {label ?? query.getEntity(targetId)?.label ?? targetId}
    </button>
  );
  const other = !node && !member ? entity : undefined;
  const supports = node ? model.supports.filter(({ target }) => target.id === node.id) : [];
  const connections = node || member ? model.connections.filter(({ nodeId, memberId }) => nodeId === id || memberId === id) : [];
  const releases = member ? model.releases.filter(({ memberId }) => memberId === id) : [];
  const loads = node || member ? model.loads.filter(({ target, action }) => target.id === id
    || (member && target.kind === "model" && action.type === "self-weight"
      && (action.scope?.mode !== "members" || action.scope.memberIds.includes(id)))) : [];

  return (
    <section className="aks-project-pane" aria-label={c.inspector} data-aks-panel="project-inspector">
      <h2>{c.inspector}</h2>
      {selectedIds.length > 1 && (
        <div className="aks-multi-selection-bar">
          <strong className="gg-mono">{selectedIds.length} {opt.multiSelected}</strong>
          <div className="aks-selection-actions">
            {onSelectComponent && <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={onSelectComponent}>{opt.selectComponent}</button>}
            {onSelectIncident && <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={onSelectIncident}>{opt.selectIncident}</button>}
            {onInvertSelection && <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={onInvertSelection}>{opt.invertSelection}</button>}
            {onClearSelection && <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={onClearSelection}>{opt.clearSelection}</button>}
          </div>
        </div>
      )}
      {!entity ? (
        <p className="aks-project-meta">{c.select}</p>
      ) : (
        <>
          <h3>{entity.label}</h3>
          {modification && (
            <div className="aks-ifc-modified-badge" role="status">
              <span>{opt.modifiedFromIfc}</span>
              {modification.original.position && (
                <small className="gg-mono">
                  {opt.originalValue}: {vector(modification.original.position, lengthValue)} {unit}
                </small>
              )}
              <button
                type="button"
                className="gg-btn gg-btn--secondary gg-btn--sm"
                onClick={() => onCommand({ type: "restore-ifc-entity", entityId: id })}
              >
                {opt.restoreIfc}
              </button>
            </div>
          )}
          <dl className="aks-project-facts">
            <dt>ID</dt>
            <dd className="gg-mono">
              {entity.id.length > 38 ? (
                <details>
                  <summary title={entity.id}>{entity.id.slice(0, 13)}…{entity.id.slice(-12)}</summary>
                  <small>{entity.id}</small>
                </details>
              ) : (
                entity.id
              )}
            </dd>
            <dt>{c.source}</dt>
            <dd>{entity.provenance.origin}{entity.provenance.method && <small>{entity.provenance.method}</small>}</dd>
            {node && (
              <>
                <dt>{c.position}</dt><dd className="gg-mono">{vector(node.position, lengthValue)} {unit}</dd>
                <dt>{c.incident}</dt><dd>{query.getIncidentMembers(id).map((item) => <span key={item.id}>{link(item.id)}</span>)}</dd>
              </>
            )}
            {member && (
              <>
                <dt>{c.type}</dt><dd>{member.declaredType ?? memberTypeCopy[member.type][language]}</dd>
                <dt>{c.first}</dt><dd>{link(member.startNodeId)}</dd>
                <dt>{c.last}</dt><dd>{link(member.endNodeId)}</dd>
                <dt>{c.length}</dt><dd>{length === undefined ? c.none : lengthValue(length) + " " + unit}</dd>
                <dt>{c.frame}</dt>
                <dd className="gg-mono">
                  {frame ? (
                    <>
                      <span>{frame.basis === "declared" ? c.declared : c.derived}</span>
                      <small>X {vector(frame.x)}</small><small>Y {vector(frame.y)}</small><small>Z {vector(frame.z)}</small>
                    </>
                  ) : c.none}
                </dd>
                <dt>{c.section}</dt><dd>{section ? link(section.id, section.label) : c.none}</dd>
                {section && <><dt>{sc.rotation}</dt><dd>{number((member.sectionRotationRad ?? 0) * 180 / Math.PI)}°</dd></>}
                <dt>{c.material}</dt><dd>{material ? link(material.id, material.label) : c.none}</dd>
              </>
            )}
            {entityGroups.length > 0 && (
              <>
                <dt>{c.categories.groups}</dt>
                <dd>{entityGroups.map((g) => <span key={g.id} className="aks-group-chip">{g.label}</span>)}</dd>
              </>
            )}
            {supports.length > 0 && <><dt>{c.categories.supports}</dt><dd>{supports.map((item) => <span key={item.id}>{link(item.id, item.label, "supports")}</span>)}</dd></>}
            {connections.length > 0 && <><dt>{c.categories.connections}</dt><dd>{connections.map((item) => <span key={item.id}>{link(item.id)}</span>)}</dd></>}
            {releases.length > 0 && <><dt>{c.categories.releases}</dt><dd>{releases.map((item) => <span key={item.id}>{link(item.id, item.label, "releases")}</span>)}</dd></>}
            {loads.length > 0 && <><dt>{c.categories.loads}</dt><dd>{loads.slice(0, 20).map((item) => <span key={item.id}>{link(item.id, item.label, "loads")}</span>)}</dd></>}
          </dl>
          {onLoading && (node || member) && <div className="aks-inspector-actions">
            <button type="button" className="gg-btn gg-btn--secondary" onClick={() => onLoading(node ? "supports" : "loads")}>
              {loadCopy(locale).t("library")}
            </button>
          </div>}
          {(member || section) && onSection && <div className="aks-inspector-actions">
            <button type="button" className="gg-btn gg-btn--secondary" onClick={() => onSection(section?.id)}>{sc.library}</button>
          </div>}
          {(member || inspectedMaterial) && onMaterial && <div className="aks-inspector-actions">
            <button type="button" className="gg-btn gg-btn--secondary" onClick={() => onMaterial((material ?? inspectedMaterial)?.id)}>
              {materialCopy(locale)("library")}
            </button>
          </div>}
          {mechanics && <MemberMechanicalSummary values={mechanics} locale={locale} />}
          {member && loadTransferReport && (
            <MemberDerivedLoadsInspector
              member={member}
              model={model}
              report={loadTransferReport}
              onSelectEntity={(targetId) => select(targetId)}
            />
          )}
          {inspectedMaterial && <MaterialProperties material={inspectedMaterial} units={defaultMaterialUnits} locale={locale} />}
          {section && <>
            <p className="aks-project-meta">{categoryLabels[section.category][language]} · {sc.assigned} {query.getSectionMembers(section.id).length}</p>
            <SectionPropertyTable section={section} unit="mm" compact />
          </>}
          {surface?.type === "planar" && <SurfaceInspector key={surface.id} model={model} surface={surface}
            tolerance={tolerance} unit={unit} onCommand={onCommand} onFit={onFit} />}
          {surface?.type === "planar" && loadTransferReport && (
            <SurfaceLoadTransferInspector
              surface={surface}
              model={model}
              report={loadTransferReport}
              tolerance={tolerance}
              onSelectEntity={(targetId) => select(targetId)}
            />
          )}
          {other && surface?.type !== "planar" && !section && !inspectedMaterial && (
            <dl className="aks-project-facts">
              {Object.entries(other)
                .filter(([key, value]) => !["id", "label", "provenance"].includes(key) && value !== undefined)
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>
                      {typeof value === "string" && query.getEntity(value)
                        ? link(value)
                        : typeof value === "object"
                          ? <pre>{JSON.stringify(value, null, 2)}</pre>
                          : String(value)}
                    </dd>
                  </div>
                ))}
              {"target" in other && typeof other.target === "object" && other.target && "id" in other.target && typeof other.target.id === "string" ? (
                <div><dt>{c.selection}</dt><dd>{link(other.target.id)}</dd></div>
              ) : null}
            </dl>
          )}
          {references.length > 0 && (
            <details className="aks-disclosure">
              <summary>IFC ({references.length})</summary>
              <ul className="aks-project-list">
                {references.map((ref, i) => (
                  <li key={i}>
                    <small>{ref.className} #{ref.expressId} {ref.globalId}</small>
                    {sourceAvailable(ref) && <button type="button" onClick={() => onIfcRecord(ref)}>{c.openIfcRecord}</button>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {physical.length > 0 && (
            <details className="aks-disclosure" open>
              <summary>{c.physicalRefs} ({physical.length})</summary>
              <ul className="aks-project-list">
                {physical.map(({ physical: ref, relation }, i) => (
                  <li key={i}>
                    <small>{ref.className} #{ref.expressId} · {relation.className} #{relation.expressId}</small>
                    {sourceAvailable(ref) && <button type="button" onClick={() => onPhysical(ref)}>{c.viewPhysical}</button>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {items.length > 0 && (
            <ul className="aks-project-list" aria-label={c.diagnostics}>
              {items.map((item, i) => <li key={i}><small>{diagnosticCopy[item.code][language]}</small></li>)}
            </ul>
          )}
          {(node || member) && (
            <div className="aks-inspector-actions">
              <button type="button" className="gg-btn gg-btn--secondary" onClick={() => onFit(id)}>{c.fit}</button>
              {onSelectComponent && (
                <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={onSelectComponent}>
                  {opt.selectComponent}
                </button>
              )}
            </div>
          )}
          {(node || member) && (
            <details className="aks-disclosure">
              <summary>{opt.rename}</summary>
              <form
                key={"rename-" + id + entity.label}
                onSubmit={(event) => {
                  event.preventDefault();
                  const next = String(new FormData(event.currentTarget).get("label") ?? "").trim();
                  if (next) onCommand({ type: "rename-entity", id, label: next });
                }}
              >
                <label>
                  {c.name}
                  <input name="label" defaultValue={entity.label} maxLength={120} required />
                </label>
                <button type="submit" className="gg-btn gg-btn--secondary">{opt.rename}</button>
              </form>
            </details>
          )}
          {node && (
            <details className="aks-disclosure">
              <summary>{c.edit}</summary>
              <form
                key={id + JSON.stringify(node.position) + unit}
                onSubmit={(event) => {
                  event.preventDefault();
                  onCommand({ type: "update-node", id, position: readPosition(new FormData(event.currentTarget), unit) });
                }}
              >
                {coordinateFields(unit, node.position)}
                <button type="submit" className="gg-btn gg-btn--secondary">{c.update}</button>
              </form>
            </details>
          )}
          {(node || member) && (
            <button
              type="button"
              className="gg-btn gg-btn--secondary"
              onClick={() => onCommand({ type: node ? "delete-node" : "delete-member", id })}
            >
              {c.remove}
            </button>
          )}
        </>
      )}
    </section>
  );
}
