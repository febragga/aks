"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { CommandError } from "../../../lib/aks/structural/commands";
import type { LoadsCommand } from "../../../lib/aks/structural/loads/commands";
import { queryProjectLoads, type ActionEvaluation } from "../../../lib/aks/structural/loads/query";
import { convertActionUnit } from "../../../lib/aks/structural/loads/units";
import { loadExampleIds } from "../../../lib/aks/structural/loads/examples";
import { degreesOfFreedom, releaseConditions, releaseWarnings, supportConditions, validConditions, validSupport } from "../../../lib/aks/structural/supports/conditions";
import { userProvenance, type DofConditions, type Frame, type LoadCase, type LoadCombination, type MemberPositionBasis,
  type MemberRelease, type MemberSpanBasis, type ReleasePreset, type StructuralLoad, type StructuralLoadAction,
  type StructuralModel, type StructuralProject, type StructuralSupport, type SupportPreset, type Vector } from "../../../lib/aks/structural/model";
import { structuralCopy } from "../structural-copy";
import { loadCopy } from "../load-copy";

export type LoadingTab = "loads" | "supports" | "releases" | "loadCases" | "combinations";
export type LoadEditorKind = "pointForce" | "pointMoment" | "lineForce" | "lineMoment" | "thermal" | "weight";
export type LoadingView = { readonly caseId: string; readonly scale: number; readonly labels: boolean; readonly visible: boolean };
export type LoadingPreview = { readonly evaluations?: readonly ActionEvaluation[]; readonly supports?: readonly StructuralSupport[];
  readonly releases?: readonly MemberRelease[] };
const tabs: readonly LoadingTab[] = ["loads", "supports", "releases", "loadCases", "combinations"];
const kinds: readonly LoadEditorKind[] = ["pointForce", "pointMoment", "lineForce", "lineMoment", "thermal", "weight"];
const button = "gg-btn gg-btn--secondary";
const zero: Vector = [0, 0, 0];
const supportPresets = {
  fixed: "fixedSupport", pinned: "pinned", "roller-x": "rollerX", "roller-y": "rollerY", "roller-z": "rollerZ",
  "roller-normal-z": "rollerNormal", elastic: "elastic", oriented: "oriented", custom: "custom",
} as const;
const releasePresets = { "pinned-bending": "pinnedBending", "pinned-ry": "pinnedY", "pinned-rz": "pinnedZ",
  "axial-slider": "axialSlider", "torsion-free": "torsionFree", "partial-spring": "partialSpring", custom: "custom" } as const;
const loadCategories = ["dead", "live", "wind", "snow", "thermal", "seismic", "weight", "other"] as const;
type RecordItem = StructuralLoad | StructuralSupport | MemberRelease | LoadCase | LoadCombination;
type Copy = ReturnType<typeof loadCopy>["t"];

function number(data: FormData, key: string, fallback?: number) {
  const raw = String(data.get(key) ?? "").trim().replace(",", ".");
  if (!raw && fallback !== undefined) return fallback;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) || !Number.isFinite(Number(raw))) throw new RangeError(key);
  return Number(raw);
}
const string = (data: FormData, key: string) => String(data.get(key) ?? "");
const readVector = (data: FormData, key: string): Vector => [number(data, key + "X"), number(data, key + "Y"), number(data, key + "Z")];
const renderVector = (v: Vector, locale: string, factor = 1) => v.map((value) =>
  (value * factor).toLocaleString(locale, { maximumSignificantDigits: 6 })).join(" · ");
function vectorInputs(name: string, label: string, value: Vector = zero) {
  return <fieldset className="aks-load-vector"><legend>{label}</legend>
    {(["X", "Y", "Z"] as const).map((axis, i) => <label key={axis}>{axis}
      <input name={name + axis} aria-label={label + " " + axis} inputMode="decimal" defaultValue={value[i]} required /></label>)}
  </fieldset>;
}
function frameFields(t: Copy, frame?: Frame) {
  return <fieldset className="aks-load-form-grid"><legend>{t("globalNote")}</legend>
    {vectorInputs("frameX", "eₓ", frame?.x ?? [1, 0, 0])}
    {vectorInputs("frameY", "eᵧ", frame?.y ?? [0, 1, 0])}
    {vectorInputs("frameZ", "e𝓏", frame?.z ?? [0, 0, 1])}
  </fieldset>;
}
function readFrame(data: FormData, origin: Vector = zero): Frame {
  return { origin, x: readVector(data, "frameX"), y: readVector(data, "frameY"), z: readVector(data, "frameZ"), basis: "declared" };
}

function BoundaryForm({ t, release, entry, preset, setPreset }: {
  t: Copy; release: boolean; entry?: StructuralSupport | MemberRelease; preset: string; setPreset: (value: string) => void;
}) {
  const options: Readonly<Record<string, Parameters<Copy>[0]>> = release ? releasePresets : supportPresets;
  const original = entry?.preset ?? "custom";
  const conditions = preset === original && entry ? entry.conditions
    : release ? releaseConditions(preset as ReleasePreset) : supportConditions(preset as SupportPreset);
  const [springFields, setSpringFields] = useState<DofConditions>({});
  const support = entry && "target" in entry ? entry : undefined;
  return <>
    <div className="aks-load-form-grid">
      <label>{t("preset")}<select aria-label={t("preset")} value={preset} onChange={(event) => { setSpringFields({}); setPreset(event.target.value); }}>
        {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
      </select></label>
      {release ? <label>{t("position")}<select name="end" disabled={Boolean(entry)} defaultValue={entry && "end" in entry ? entry.end : "start"}>
        <option value="start">{t("start")}</option><option value="end">{t("end")}</option>
      </select></label> : null}
    </div>
    {!release && (preset === "oriented" || preset === "custom" || Boolean(support?.frame)) && frameFields(t, support?.frame)}
    <div className="aks-load-form-grid" key={preset}>
      {degreesOfFreedom.map((dof, i) => {
        const name = (release ? ["Fx", "Fy", "Fz", "Mx", "My", "Mz"] : ["Ux", "Uy", "Uz", "Rx", "Ry", "Rz"])[i];
        const value = springFields[dof] ?? conditions[dof];
        const spring = value?.type === "spring";
        return <div key={dof}><label>{name}
          <select name={dof} defaultValue={value?.type ?? "unknown"} onChange={(event) => {
            const type = event.target.value as "free" | "fixed" | "spring" | "unknown";
            setSpringFields({ ...springFields, [dof]: type === "spring" ? { type, stiffness: 1 } : { type } });
          }}>
            <option value="free">{t(release ? "released" : "free")}</option>
            <option value="fixed">{t(release ? "rigid" : "fixed")}</option>
            <option value="spring">{t("spring")}</option>
            {value?.type === "unknown" && <option value="unknown">{t("unknown")}</option>}
          </select>
        </label>{spring && <>
          <label>{name} · k<input name={dof + "-stiffness"} inputMode="decimal" defaultValue={value.stiffness} required /></label>
          <label>{t("units")} · {name}<select name={dof + "-unit"}><option>{i < 3 ? "N/m" : "N·m/rad"}</option>
            <option>{i < 3 ? "kN/m" : "kN·m/rad"}</option></select></label>
        </>}</div>;
      })}
    </div>
  </>;
}

function readConditions(data: FormData): DofConditions {
  return Object.fromEntries(degreesOfFreedom.map((dof, i) => {
    const type = string(data, dof);
    return [dof, type === "spring" ? { type, stiffness: convertActionUnit(i < 3 ? "translationSpring" : "rotationSpring",
      number(data, dof + "-stiffness"), string(data, dof + "-unit")) } : { type }];
  }));
}

function LoadForm({ t, model, entry, kind, setKind }: {
  t: Copy; model: StructuralModel; entry?: StructuralLoad; kind: LoadEditorKind; setKind: (kind: LoadEditorKind) => void;
}) {
  const action = entry?.action;
  const [frame, setFrame] = useState(typeof entry?.frame === "object" ? "custom" : entry?.frame ?? "global");
  const [projection, setProjection] = useState(action?.type === "line" && action.lengthMetric?.kind === "projected");
  const [varying, setVarying] = useState(action?.type === "line" && Boolean(action.endForceNPerM || action.endMomentNmPerM));
  const line = kind === "lineForce" || kind === "lineMoment";
  const point = kind === "pointForce" || kind === "pointMoment";
  const thermal = kind === "thermal";
  const weight = kind === "weight";
  const positionBasis = action?.type === "line" || action?.type === "point" ? action.positionBasis : undefined;
  const initial = action?.type === "point" ? kind === "pointForce" ? action.forceN : action.momentNm
    : action?.type === "line" ? kind === "lineForce" ? action.forceNPerM : action.momentNmPerM : undefined;
  const finish = action?.type === "line" ? kind === "lineForce" ? action.endForceNPerM : action.endMomentNmPerM : undefined;
  const unitRoot = kind === "pointForce" ? "N" : kind === "pointMoment" ? "N·m" : kind === "lineForce" ? "N/m" : "N·m/m";
  const unitSuffix = unitRoot.slice(1);
  const axis = action?.type === "line" && action.lengthMetric?.kind === "projected" ? action.lengthMetric.projectionAxis : "global-z";
  return <>
    <div className="aks-load-form-grid">
      <label>{t("type")}<select aria-label={t("type")} value={kind} onChange={(event) => setKind(event.target.value as LoadEditorKind)}>
        {kinds.map((key) => <option key={key} value={key}>{t(key)}</option>)}
      </select></label>
      <label>{t("case")}<select name="case" aria-label={t("case")} defaultValue={entry?.caseId ?? model.loadCases[0]?.id ?? ""} required>
        <option value="">{t("selectCase")}</option>
        {model.loadCases.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      {(point || line) && <label>{t("frame")}<select aria-label={t("frame")} value={frame} name="frame" onChange={(event) => setFrame(event.target.value)}>
        <option value="global">{t("global")}</option><option value="local">{t("local")}</option><option value="custom">{t("custom")}</option>
      </select></label>}
      <label>{t("span")}<select aria-label={t("span")} name="span" defaultValue={action && "spanBasis" in action && action.spanBasis ? action.spanBasis : point ? "centerline" : "clear-span"}>
        <option value="clear-span">{t("clearSpan")}</option><option value="centerline">{t("centerline")}</option>
      </select></label>
      {weight && <label>{t("scope")}<select name="scope" defaultValue={action?.type === "self-weight" && action.scope?.mode === "members" ? "members" : "all"}>
        <option value="all">{t("all")}</option><option value="members">{t("selection")}</option>
      </select></label>}
      {(point || line) && <label>{t("units")}<select name="unit" key={unitRoot}>
        {[unitRoot, "k" + unitRoot, "kgf" + unitSuffix, "tf" + unitSuffix].map((unit) => <option key={unit}>{unit}</option>)}
      </select></label>}
      {kind === "lineForce" && <label>{t("length")}<select name="length" value={projection ? "projected" : "true"} onChange={(event) => setProjection(event.target.value === "projected")}>
        <option value="true">{t("true")}</option><option value="projected">{t("projected")}</option>
      </select></label>}
    </div>
    {(line || point) && frame === "custom" && frameFields(t, typeof entry?.frame === "object" ? entry.frame : undefined)}
    {kind === "lineForce" && projection && vectorInputs("axis", t("axis"), typeof axis === "string"
      ? axis === "global-x" ? [1, 0, 0] : axis === "global-y" ? [0, 1, 0] : [0, 0, 1] : axis)}
    {(point || line) && <>
      {vectorInputs("value", t("components"), initial)}
      <div className="aks-load-form-grid">
        <label>{t("position")}<select name="basis" defaultValue={positionBasis ?? (action?.type === "point" && action.positionM !== undefined ? "absolute-m" : "relative")}>
          <option value="relative">{t("relative")}</option><option value="absolute-m">{t("absolute")}</option>
        </select></label>
        <label>{point ? t("position") + " x" : t("start")}<input name="start" inputMode="decimal" defaultValue={
          action?.type === "point" ? action.position ?? action.positionM ?? 0 : action?.type === "line" ? action.startPosition ?? 0 : 0} /></label>
        {line && <label>{t("end")}<input name="finish" inputMode="decimal" defaultValue={action?.type === "line" ? action.endPosition ?? "" : ""} /></label>}
      </div>
      {line && <label className="aks-load-check"><input type="checkbox" checked={varying} name="varying" onChange={(event) => setVarying(event.target.checked)} />{t("varying")}</label>}
      {line && varying && vectorInputs("last", t("end") + " · " + t("components"), finish ?? initial)}
    </>}
    {thermal && <div className="aks-load-form-grid">
      <label>ΔT (K)<input name="change" inputMode="decimal" defaultValue={action?.type === "temperature" ? action.changeK : 0} required /></label>
      <label>{t("type")} · ΔTᵧ/ΔT𝓏<select name="gradientBasis" defaultValue={action?.type === "temperature" ? action.gradientBasis : "face-delta-k"}>
        <option value="face-delta-k">{t("face")}</option><option value="gradient-k-per-m">{t("gradient")}</option>
      </select></label>
      <label>ΔTᵧ<input name="deltaY" inputMode="decimal" defaultValue={action?.type === "temperature" ? action.deltaY ?? 0 : 0} /></label>
      <label>ΔT𝓏<input name="deltaZ" inputMode="decimal" defaultValue={action?.type === "temperature" ? action.deltaZ ?? 0 : 0} /></label>
    </div>}
    {weight && <>
      {vectorInputs("gravity", "g (m/s²)", action?.type === "self-weight" ? action.accelerationMS2 : [0, 0, -9.80665])}
      <label>{t("factor")}<input name="factor" inputMode="decimal" defaultValue={action?.type === "self-weight" ? action.factor ?? 1 : 1} required /></label>
    </>}
  </>;
}

function kindOf(item: StructuralLoad): LoadEditorKind {
  const action = item.action;
  if (action.type === "self-weight") return "weight";
  if (action.type === "temperature") return "thermal";
  if (action.type === "line") return action.forceNPerM ? "lineForce" : "lineMoment";
  return action.type === "point" && !action.forceN ? "pointMoment" : "pointForce";
}

function loadDrafts(data: FormData, model: StructuralModel, kind: LoadEditorKind, ids: readonly string[], existing?: StructuralLoad) {
  const label = string(data, "label");
  const notes = string(data, "notes") || undefined;
  const caseId = string(data, "case");
  const selected = ids.includes("@selection") ? [] : ids;
  const nodes = new Map(model.nodes.map(({ id, position }) => [id, position]));
  const members = new Map(model.members.map(({ id, startNodeId }) => [id, startNodeId]));
  const spanBasis = string(data, "span") as MemberSpanBasis;
  const positionBasis = string(data, "basis") as MemberPositionBasis;
  if (kind === "weight") {
    const memberIds = selected.filter((id) => members.has(id));
    const scope = string(data, "scope") === "all" ? { mode: "all-members" as const } : { mode: "members" as const, memberIds };
    return [{ label, notes, caseId, target: { kind: "model" as const, id: model.id }, frame: "global" as const,
      action: { type: "self-weight" as const, accelerationMS2: readVector(data, "gravity"), factor: number(data, "factor"), spanBasis, scope } }];
  }
  const point = kind === "pointForce" || kind === "pointMoment";
  const thermal = kind === "thermal";
  const convert = (field: string) => {
    const unit = string(data, "unit");
    const quantity = kind === "pointForce" ? "force" : kind === "pointMoment" ? "moment" : kind === "lineForce" ? "lineForce" : "lineMoment";
    const [x, y, z] = readVector(data, field).map((value) => convertActionUnit(quantity, value, unit));
    return [x, y, z] as Vector;
  };
  const value = thermal ? zero : convert("value");
  const endValue = !point && !thermal && data.has("varying") ? convert("last") : undefined;
  return selected.filter((id) => members.has(id) || point && nodes.has(id)).map((id): Omit<StructuralLoad, "id" | "provenance"> => {
    const member = members.has(id);
    const frameName = thermal ? "local" : string(data, "frame");
    const frame = frameName === "custom" ? readFrame(data, nodes.get(members.get(id) ?? id)) : frameName === "local" ? "local" : "global";
    let action: StructuralLoadAction;
    if (point) action = { type: "point", forceN: kind === "pointForce" ? value : existing?.action.type === "point" ? existing.action.forceN : undefined,
      momentNm: kind === "pointMoment" ? value : existing?.action.type === "point" ? existing.action.momentNm : undefined,
      position: member ? number(data, "start") : undefined, positionBasis, spanBasis };
    else if (thermal) action = { type: "temperature", changeK: number(data, "change"),
      gradientBasis: string(data, "gradientBasis") as "face-delta-k" | "gradient-k-per-m",
      deltaY: number(data, "deltaY", 0), deltaZ: number(data, "deltaZ", 0), spanBasis };
    else action = { type: "line", startPosition: number(data, "start"), endPosition: string(data, "finish") ? number(data, "finish") : undefined,
      spanBasis, positionBasis, lengthMetric: kind === "lineForce" && string(data, "length") === "projected"
        ? { kind: "projected", projectionAxis: readVector(data, "axis") } : { kind: "true" },
      forceNPerM: kind === "lineForce" ? value : existing?.action.type === "line" ? existing.action.forceNPerM : undefined,
      endForceNPerM: kind === "lineForce" ? endValue : existing?.action.type === "line" ? existing.action.endForceNPerM : undefined,
      momentNmPerM: kind === "lineMoment" ? value : existing?.action.type === "line" ? existing.action.momentNmPerM : undefined,
      endMomentNmPerM: kind === "lineMoment" ? endValue : existing?.action.type === "line" ? existing.action.endMomentNmPerM : undefined };
    return { label, caseId, notes, target: { kind: member ? "member" : "node", id }, frame, action, sourceActionId: existing?.sourceActionId };
  });
}

export function LoadingControls({ model, view, change, open }: {
  model: StructuralModel; view: LoadingView; change: (next: LoadingView) => void; open: () => void;
}) {
  const { locale } = useI18n();
  const { t } = loadCopy(locale);
  return <div className="aks-load-controls">
    <button className={button} type="button" onClick={open}>{t("library")}</button>
    {(model.loadCases.length > 0 || model.loads.length > 0) && <label>{t("active")}
      <select aria-label={t("active")} value={view.caseId} onChange={(event) => change({ ...view, caseId: event.target.value })}>
        <option value="">{t("hidden")}</option>
        {model.loads.some(({ caseId }) => !caseId) && <option value="@unassigned">{t("noCase")}</option>}
        {model.loadCases.map(({ id, label }) => <option key={id} value={"case:" + id}>{label}</option>)}
        {model.combinations.map(({ id, label }) => <option key={id} value={"combination:" + id}>{t("combinations")} · {label}</option>)}
      </select></label>}
  </div>;
}

export function LoadWorkspace({ project, model, initialTab, initialKind, initialId, selectedIds, view, change,
  execute, close, select, preview }: {
  project: StructuralProject; model: StructuralModel; initialTab: LoadingTab; initialKind?: LoadEditorKind; initialId?: string;
  selectedIds: readonly string[]; view: LoadingView; change: (value: LoadingView) => void;
  execute: (command: LoadsCommand) => CommandError | undefined; close: () => void; select: (ids: readonly string[]) => void;
  preview: (value: LoadingPreview | undefined) => void;
}) {
  const { locale } = useI18n();
  const { t, issue, example } = loadCopy(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const popup = dialog.current;
    popup?.showModal();
    return () => popup?.close();
  }, []);
  const [tab, setTab] = useState(initialTab);
  const [selected, setSelected] = useState(initialId);
  const [filter, setFilter] = useState("");
  const [targetFilter, setTargetFilter] = useState("");
  const [selectedTarget, setSelectedTarget] = useState("@selection");
  const [moveCase, setMoveCase] = useState("");
  const [page, setPage] = useState(0);
  const initialLoad = initialTab === "loads" ? model.loads.find(({ id }) => id === initialId) : undefined;
  const [kind, setKind] = useState<LoadEditorKind>(initialKind ?? (initialLoad ? kindOf(initialLoad) : "pointForce"));
  const [preset, setPreset] = useState<string>(() => initialTab === "releases"
    ? model.releases.find(({ id }) => id === initialId)?.preset ?? "pinned-bending"
    : model.supports.find(({ id }) => id === initialId)?.preset ?? "pinned");
  const [error, setError] = useState("");
  const [draftSummary, setDraftSummary] = useState<readonly ActionEvaluation[]>();
  const [previewing, setPreviewing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const items: readonly RecordItem[] = model[tab];
  const entry = items.find(({ id }) => id === selected);
  const key = tab + ":" + (entry?.id ?? "new");
  const imported = Boolean(entry?.provenance.origin.startsWith("ifc"));
  const action = tab === "loads" ? entry as StructuralLoad | undefined : undefined;
  const unsupported = action?.action.type === "surface" || action?.action.type === "displacement";
  const boundary = tab === "supports" || tab === "releases";
  const collection = items.filter(({ label }) => label.toLocaleLowerCase(locale).includes(filter.trim().toLocaleLowerCase(locale)));
  const nodeIds = useMemo(() => new Set(model.nodes.map(({ id }) => id)), [model.nodes]);
  const memberIds = useMemo(() => new Set(model.members.map(({ id }) => id)), [model.members]);
  const targets = useMemo(() => {
    const text = targetFilter.trim().toLocaleLowerCase(locale);
    const items = tab === "supports" ? model.nodes : tab === "releases" ? model.members : [...model.nodes, ...model.members];
    const list = items.filter(({ id, label }) => id === selectedTarget || !text || label.toLocaleLowerCase(locale).includes(text)).slice(0, 200);
    const current = selectedTarget !== "@selection" && items.find(({ id }) => id === selectedTarget);
    return current && !list.includes(current) ? [current, ...list] : list;
  }, [locale, model.members, model.nodes, selectedTarget, tab, targetFilter]);
  const query = useMemo(() => queryProjectLoads(project, model), [project, model]);
  const selectedCase = view.caseId.startsWith("case:") ? view.caseId.slice(5) : undefined;
  const selectedCombination = view.caseId.startsWith("combination:") ? model.combinations.find(({ id }) => id === view.caseId.slice(12)) : undefined;
  const summary = selectedCombination ? query.forCombination(selectedCombination)
    : view.caseId ? query.forCase(selectedCase) : undefined;
  const loaded = action ? query.forLoad(action) : undefined;
  const [resultsUnit, setResultsUnit] = useState("N");
  const resultFactor = resultsUnit === "kN" ? 0.001 : 1;
  const renderSummary = (evaluation: typeof summary): ReactNode => evaluation && <>
    <p role="status">{t(evaluation.complete ? "available" : "incomplete")}</p>
    {evaluation.resultant && <dl className="aks-load-values">
      <div><dt>F ({resultsUnit})</dt><dd>{renderVector(evaluation.resultant.forceN, locale, resultFactor)}</dd></div>
      <div><dt>M ({resultsUnit}·m)</dt><dd>{renderVector(evaluation.resultant.momentNm, locale, resultFactor)}</dd></div>
    </dl>}
    {evaluation.diagnostics.length > 0 && <ul>{[...new Set(evaluation.diagnostics.map(({ code }) => code))].map((code) => <li key={code}>{issue(code)}</li>)}</ul>}
  </>;
  function clear() {
    preview(undefined); setDraftSummary(undefined); setError(""); setPreviewing(false);
  }
  function choose(nextTab: LoadingTab, item?: RecordItem) {
    clear(); setTab(nextTab); setSelected(item?.id);
    setTargetFilter(""); setSelectedTarget("@selection");
    if (nextTab === "loads") setKind(item && "action" in item ? kindOf(item) : "pointForce");
    if (nextTab === "supports") setPreset(item && "conditions" in item ? item.preset ?? "custom" : "pinned");
    if (nextTab === "releases") setPreset(item && "conditions" in item ? item.preset ?? "custom" : "pinned-bending");
  }
  function dispatch(command: LoadsCommand) {
    const failed = execute(command);
    if (failed) setError(structuralCopy[locale].errors[failed] ?? t("invalid"));
    else clear();
    return !failed;
  }
  function chooseDisplay(item: RecordItem) {
    if (tab === "loadCases" || tab === "combinations") change({ ...view, visible: true, caseId: (tab === "loadCases" ? "case:" : "combination:") + item.id });
    if ("action" in item) change({ ...view, visible: true, caseId: item.caseId ? "case:" + item.caseId : "@unassigned" });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const previewOnly = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "preview";
    const label = string(data, "label");
    const notes = string(data, "notes") || undefined;
    const target = string(data, "target");
    const existingTarget = entry && "target" in entry ? entry.target.id : entry && "memberId" in entry ? entry.memberId : undefined;
    const chosen = existingTarget && (tab !== "loads" || kind !== "weight")
      ? [existingTarget] : target && target !== "@selection" ? [target] : selectedIds;
    try {
      if (tab === "supports") {
        const conditions = readConditions(data);
        const basis = preset === "oriented" || preset === "custom" || entry && "frame" in entry && typeof entry.frame === "object";
        const values = chosen.filter((id) => nodeIds.has(id)).map((id) => ({ label, notes, preset: preset as SupportPreset, conditions,
          target: { kind: "node" as const, id }, frame: basis ? readFrame(data, model.nodes.find((node) => node.id === id)?.position) : undefined }));
        if (!values.length) throw new RangeError("target");
        if (previewOnly) {
          const supports = values.map((value, i) => ({ ...value, id: "preview-support-" + i, provenance: userProvenance }));
          if (!supports.every(validSupport)) throw new RangeError("support");
          preview({ supports }); setPreviewing(true);
        }
        else dispatch({ type: "set-support", values });
      } else if (tab === "releases") {
        const conditions = readConditions(data);
        const end = entry && "end" in entry ? entry.end : string(data, "end") === "end" ? "end" as const : "start" as const;
        const values = chosen.filter((id) => memberIds.has(id)).map((memberId) => ({ label, notes, memberId, end, preset: preset as ReleasePreset, conditions }));
        if (!values.length) throw new RangeError("target");
        if (previewOnly) {
          if (!validConditions(conditions)) throw new RangeError("release");
          preview({ releases: values.map((value, i) => ({ ...value, id: "preview-release-" + i, provenance: userProvenance })) });
          setPreviewing(true);
        }
        else dispatch({ type: "set-member-release", values });
      } else if (tab === "loads") {
        const oldScope = action?.action.type === "self-weight" && action.action.scope?.mode === "members" ? action.action.scope.memberIds : undefined;
        const targets = kind === "weight" && oldScope && !chosen.some((id) => memberIds.has(id)) ? oldScope : chosen;
        const values = loadDrafts(data, model, kind, targets, action);
        if (!values.length) throw new RangeError("target");
        if (previewOnly) {
          const evaluations = values.flatMap((value, i) => query.forLoad({ ...value, id: "preview-load-" + i, provenance: userProvenance }));
          setDraftSummary(evaluations); preview({ evaluations }); setPreviewing(true);
        } else {
          const command: LoadsCommand = action ? { type: kind === "weight" ? "edit-self-weight" : "edit-load", id: action.id, value: values[0] }
            : kind === "weight" ? { type: "create-self-weight", value: values[0] } : { type: "assign-load", values };
          if (dispatch(command)) change({ ...view, visible: true, caseId: "case:" + values[0].caseId });
        }
      } else if (tab === "loadCases") {
        const category = string(data, "category");
        const value = { label, description: string(data, "description"), category: category === "weight" ? "self-weight" : category || undefined };
        dispatch(entry ? { type: "edit-load-case", id: entry.id, value } : { type: "create-load-case", value });
      } else {
        const factors = model.loadCases.filter(({ id }) => string(data, "factor:" + id))
          .map(({ id }) => ({ caseId: id, factor: number(data, "factor:" + id) }));
        const value = { label, notes, limitState: string(data, "limit") as LoadCombination["limitState"], factors };
        dispatch(entry ? { type: "edit-load-combination", id: entry.id, value } : { type: "create-load-combination", value });
      }
    } catch { setError(t("invalid")); }
  }
  const itemPage = Math.min(page, Math.max(0, Math.ceil(collection.length / 30) - 1));
  const selectedLoads = tab === "loads" ? selectedIds.filter((id) => model.loads.some((item) => item.id === id)) : [];
  return <dialog ref={dialog} className="gg-dialog aks-section-dialog aks-material-dialog aks-load-dialog" data-preview={previewing || undefined}
    aria-labelledby="aks-load-title" onCancel={(event) => {
    event.preventDefault(); clear(); close();
  }}>
    <header className="aks-material-heading"><h2 id="aks-load-title">{t("library")}</h2>
      <button type="button" className={button} onClick={() => { clear(); close(); }}>{t("close")}</button>
    </header>
    <nav className="aks-load-tabs" aria-label={t("library")}>{tabs.map((value) =>
      <button key={value} className={button} type="button" aria-pressed={value === tab} onClick={() => { setFilter(""); setPage(0); choose(value); }}>{t(value)}</button>)}</nav>
    <div className="aks-section-workspace">
      <aside className="aks-material-shelf">
        <button type="button" className={button} onClick={() => choose(tab)}>{t("create")}</button>
        <label>{t("search")}<input type="search" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0); }} /></label>
        <ul className="aks-material-list">{collection.slice(itemPage * 30, itemPage * 30 + 30).map((item) => <li key={item.id}>
          <button type="button" className={button} aria-pressed={item.id === entry?.id} onClick={() => { choose(tab, item); chooseDisplay(item); }}>{item.label}</button>
        </li>)}</ul>
        {!collection.length && <p>{t("empty")}</p>}
        {collection.length > 30 && <div className="aks-load-toolbar">
          <button type="button" className={button} disabled={!itemPage} aria-label={t("up")} onClick={() => setPage(itemPage - 1)}>‹</button>
          <output>{itemPage + 1} / {Math.ceil(collection.length / 30)}</output>
          <button type="button" className={button} disabled={(itemPage + 1) * 30 >= collection.length} aria-label={t("down")} onClick={() => setPage(itemPage + 1)}>›</button>
        </div>}
        <details className="aks-load-display"><summary>{t("viewOptions")}</summary>
          <label>{t("scale")}<input type="range" min="0.4" max="2.5" step="0.1" value={view.scale}
            onChange={(event) => change({ ...view, scale: Number(event.target.value) })} /></label>
          <label className="aks-load-check"><input type="checkbox" checked={view.labels} onChange={(event) => change({ ...view, labels: event.target.checked })} />{t("labels")}</label>
          <label className="aks-load-check"><input type="checkbox" checked={view.visible} onChange={(event) => change({ ...view, visible: event.target.checked })} />{t("active")}</label>
        </details>
        <details><summary>{t("examples")}</summary><ul>
          {loadExampleIds.map((id) => <li key={id}><a href={"?load-example=" + id} target="_blank" rel="noreferrer">{example(id)}</a></li>)}
        </ul></details>
      </aside>
      <section className="aks-material-content">
        {error && <p role="alert">{error}</p>}
        <div className="aks-load-toolbar">
          {selectedLoads.length > 0 && <div className="aks-load-controls">
            <label>{t("case")}<select aria-label={t("moveToCase")} value={moveCase} onChange={(event) => setMoveCase(event.target.value)}>
              <option value="">{t("selectCase")}</option>
              {model.loadCases.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <button type="button" className={button} disabled={!moveCase} onClick={() =>
              dispatch({ type: "reassign-load-case", ids: selectedLoads, caseId: moveCase })}>{t("moveToCase")}</button>
          </div>}
          {entry && (tab === "loadCases" || tab === "combinations") && <button type="button" className={button} onClick={() =>
            dispatch({ type: tab === "loadCases" ? "duplicate-load-case" : "duplicate-load-combination", id: entry.id,
              label: entry.label + " · " + t("copy") })}>{t("duplicate")}</button>}
          {entry && (tab === "loadCases" || tab === "combinations") && [-1, 1].map((delta) => {
            const ids = items.map(({ id }) => id);
            const index = ids.indexOf(entry.id);
            const next = index + delta;
            return <button key={delta} type="button" className={button} disabled={next < 0 || next >= ids.length}
              onClick={() => { [ids[index], ids[next]] = [ids[next], ids[index]]; dispatch({ type: tab === "loadCases" ? "order-load-cases" : "order-load-combinations", ids }); }}>
              {t(delta < 0 ? "up" : "down")}</button>;
          })}
          {entry && "target" in entry && entry.target.kind !== "model" && <button type="button" className={button} onClick={() => select([entry.target.id])}>{t("selectTargets")}</button>}
          {entry && "memberId" in entry && <button type="button" className={button} onClick={() => select([entry.memberId])}>{t("selectTargets")}</button>}
          {entry && !imported && <button type="button" className={button} onClick={() => {
            const command: LoadsCommand = boundary ? { type: tab === "supports" ? "remove-support" : "remove-member-release", ids: [entry.id] }
              : { type: tab === "loads" ? "delete-load" : tab === "loadCases" ? "delete-load-case" : "delete-load-combination", id: entry.id };
            if (dispatch(command)) choose(tab);
          }}>{t("remove")}</button>}
        </div>
        {imported || unsupported ? <section aria-label={t("retained")}>
          <h3>{entry?.label}</h3>
          {entry?.provenance.references?.map(({ expressId, className }) => <p key={expressId}>{className} · #{expressId}</p>)}
          {action?.declared && <dl>{Object.entries(action.declared).map(([field, value]) =>
            <div key={field}><dt>{field}</dt><dd>{value.value} {value.unit}</dd></div>)}</dl>}
          {boundary && entry && "conditions" in entry && <dl>{degreesOfFreedom.map((dof) =>
            <div key={dof}><dt>{dof}</dt><dd>{t(entry.conditions[dof]?.type ?? "unknown")}</dd></div>)}</dl>}
        </section> : <form key={key} className="aks-material-editor" onSubmit={submit}>
          <label>{t("name")}<input name="label" defaultValue={entry?.label ?? ""} required /></label>
          {(boundary || tab === "loads") && !entry && <div className="aks-load-form-grid">
            <label>{t("searchTargets")}<input type="search" value={targetFilter} onChange={(event) => setTargetFilter(event.target.value)} /></label>
            <label>{t("target")}<select name="target" aria-label={t("target")} value={selectedTarget} onChange={(event) => setSelectedTarget(event.target.value)}>
            <option value="@selection">{t("selection")} ({selectedIds.length})</option>
            {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label></div>}
          {boundary && <BoundaryForm t={t} release={tab === "releases"} entry={entry as StructuralSupport | MemberRelease | undefined} preset={preset} setPreset={setPreset} />}
          {tab === "loads" && <LoadForm key={kind} t={t} model={model} entry={action} kind={kind} setKind={setKind} />}
          {tab === "loadCases" && <>
            <label>{t("category")}<select name="category" defaultValue={entry && "category" in entry ? entry.category === "self-weight" ? "weight" : entry.category : "other"}>
              {loadCategories.map((category) => <option key={category} value={category}>{t(category)}</option>)}
            </select></label>
            <label>{t("description")}<textarea name="description" defaultValue={entry && "description" in entry ? entry.description : ""} /></label>
          </>}
          {tab === "combinations" && <>
            <label>{t("limitState")}<select name="limit" defaultValue={entry && "limitState" in entry ? entry.limitState : "custom"}>
              <option value="custom">{t("custom")}</option><option value="uls">ULS</option><option value="sls">SLS</option>
            </select></label>
            <p>{t("classifications")}</p>
            <fieldset className="aks-load-form-grid"><legend>{t("factor")}</legend>
              {model.loadCases.map(({ id, label }) => <label key={id}>{label}<input name={"factor:" + id} inputMode="decimal"
                defaultValue={entry && "factors" in entry ? entry.factors.find(({ caseId }) => caseId === id)?.factor ?? "" : ""} /></label>)}
            </fieldset>
          </>}
          {tab !== "loadCases" && <label>{t("note")}<textarea name="notes" defaultValue={entry && "notes" in entry ? entry.notes : ""} /></label>}
          <div className="aks-load-toolbar">
            <button className="gg-btn gg-btn--primary" type="submit">{t("save")}</button>
            {(boundary || tab === "loads") && <button className={button} type="submit" value="preview">{t("preview")}</button>}
            {(boundary || tab === "loads") && <button className={button} type="button" onClick={clear}>{t("clearPreview")}</button>}
          </div>
        </form>}
        {tab === "releases" && entry && "memberId" in entry && releaseWarnings(model.releases.filter(({ memberId }) => memberId === entry.memberId)).length > 0
          && <p role="status">{t("warning")} · {releaseWarnings(model.releases.filter(({ memberId }) => memberId === entry.memberId)).join(", ")}</p>}
        {(draftSummary ?? loaded)?.slice(0, expanded ? 100 : 8).map((evaluation, i) => <ActionDetails key={i} item={evaluation} locale={locale} />)}
        {(draftSummary ?? loaded ?? []).length > 8 && <button type="button" className={button} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {(draftSummary ?? loaded)?.length} · {t("all")}</button>}
        {summary && <section aria-label={t("resultant")}><h3>{t("resultant")}</h3>
          <label>{t("units")}<select value={resultsUnit} onChange={(event) => setResultsUnit(event.target.value)}><option>N</option><option>kN</option></select></label>
          {renderSummary(summary)}
        </section>}
        {draftSummary && <ul>{[...new Set(draftSummary.flatMap(({ diagnostics }) => diagnostics.map(({ code }) => code)))].map((code) => <li key={code}>{issue(code)}</li>)}</ul>}
      </section>
    </div>
  </dialog>;
}

function ActionDetails({ item, locale }: { item: ActionEvaluation; locale: string }) {
  const { t, issue } = loadCopy(locale);
  const weight = item.selfWeight, thermal = item.thermal;
  const show = (value: number) => value.toLocaleString(locale, { maximumSignificantDigits: 6 });
  return <div className="aks-load-details">
    {item.memberId && <small>{item.memberId}</small>}
    {weight && <dl className="aks-load-values">
      <div><dt>ρ (kg/m³)</dt><dd>{show(weight.densityKgM3)}</dd></div>
      <div><dt>A (m²)</dt><dd>{show(weight.areaM2)}</dd></div>
      <div><dt>L (m)</dt><dd>{show(weight.lengthM)}</dd></div>
      <div><dt>m (kg)</dt><dd>{show(weight.massKg)}</dd></div>
      <div><dt>q (N/m)</dt><dd>{renderVector(weight.intensityNPerM, locale)}</dd></div>
    </dl>}
    {thermal && <dl className="aks-load-values">
      <div><dt>ε</dt><dd>{show(thermal.strain)}</dd></div>
      <div><dt>ΔL (m)</dt><dd>{show(thermal.freeExpansionM)}</dd></div>
      <div><dt>κᵧ (1/m)</dt><dd>{show(thermal.curvatureYPerM)}</dd></div>
      <div><dt>κ𝓏 (1/m)</dt><dd>{show(thermal.curvatureZPerM)}</dd></div>
    </dl>}
    {item.resultant && <dl className="aks-load-values" aria-label={t("resultant")}>
      <div><dt>F (N)</dt><dd>{renderVector(item.resultant.forceN, locale)}</dd></div>
      <div><dt>M (N·m)</dt><dd>{renderVector(item.resultant.momentNm, locale)}</dd></div>
    </dl>}
    {item.diagnostics.map(({ code }) => <p key={code}>{issue(code)}</p>)}
  </div>;
}
