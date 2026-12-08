"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { DxfUnit, StructuralSection } from "../../../lib/aks/structural/model";
import { parseNumericInput } from "../../../lib/aks/structural/numeric-input";
import { buildCustomSectionFromDxf, type DxfOptions, type DxfReconstruction } from "../../../lib/aks/structural/sections/dxf-import";
import { dxfLimits, type DxfFileIssue } from "../../../lib/aks/structural/sections/dxf-parser";
import type { DxfMessage, DxfRequest } from "../../../lib/aks/structural/sections/dxf-worker";
import { dxfMessages, getDxfCopy } from "../dxf-copy";
import { getSectionCopy } from "../section-copy";
import { DxfPreview } from "./dxf-preview";
import { SectionPreview, SectionPropertyTable, type SectionUnit } from "./section-preview";

const button = "gg-btn gg-btn--secondary";
const units: readonly DxfUnit[] = ["mm", "cm", "m", "in", "ft"];
type Inventory = Extract<DxfMessage, { type: "inventory" }>;

export function SectionDxfImport({ unit, selectedMembers, editingLabel, commit, cancel }: {
  unit: SectionUnit;
  selectedMembers: number;
  editingLabel?: string;
  commit: (section: StructuralSection, assign: boolean) => boolean;
  cancel: () => void;
}) {
  const { locale } = useI18n();
  const { copy: c, language } = getDxfCopy(locale);
  const { copy: common } = getSectionCopy(locale);
  const runtime = useRef<Worker | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileEpoch = useRef(0);
  const request = useRef<{ id: number; key: string } | undefined>(undefined);
  const sequence = useRef(0);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fault, setFault] = useState<{ code: DxfFileIssue | "processing"; line?: number }>();
  const [loaded, setLoaded] = useState<Inventory>();
  const [resolved, setResolved] = useState<{ key: string; result: DxfReconstruction }>();
  const [preferredUnit, setPreferredUnit] = useState<DxfUnit>();
  const [confirmedUnit, setConfirmedUnit] = useState<DxfUnit>();
  const [layers, setLayers] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [regionIndex, setRegionIndex] = useState<number>();
  const [gap, setGap] = useState("0.5");
  const [applyRepairs, setApplyRepairs] = useState(false);
  const [approved, setApproved] = useState(false);
  const [label, setLabel] = useState(editingLabel ?? "");
  const [selected, setSelected] = useState<string>();
  const [layerFilter, setLayerFilter] = useState("");
  const [page, setPage] = useState(0);
  const [useCadOrigin, setUseCadOrigin] = useState(false);
  const [view, setView] = useState<"inspect" | "validated">("inspect");
  const options = useMemo<DxfOptions>(() => {
    const parsed = parseNumericInput(gap, "mm");
    return { unit: confirmedUnit, layers, excludedEntityIds: excluded, regionIndex,
      gapToleranceM: parsed.ok && parsed.kind === "distance" ? parsed.valueM : NaN, applyRepairs };
  }, [confirmedUnit, layers, excluded, regionIndex, gap, applyRepairs]);
  const key = JSON.stringify(options);
  const valid = resolved?.key === key ? resolved.result : undefined;
  const inventory = loaded?.inventory;
  const result = valid && !fault ? valid : undefined;
  const originSafe = Boolean(result?.plane && Math.hypot(...result.plane.originalOrigin) <= result.plane.sizeM * 1000);
  const preview = result && buildCustomSectionFromDxf(result, "dxf-preview", label.trim() || inventory!.fileName, {
    sha256: loaded?.sha256, useCadOrigin: originSafe && useCadOrigin,
  });
  useEffect(() => () => {
    fileEpoch.current++;
    runtime.current?.terminate();
    runtime.current = undefined;
  }, []);
  useEffect(() => {
    if (!loaded || !confirmedUnit || fault) return;
    const timer = window.setTimeout(() => {
      const id = ++sequence.current;
      request.current = { id, key };
      runtime.current?.postMessage({ type: "reconstruct", id, options } satisfies DxfRequest);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [loaded, confirmedUnit, key, options, fault]);

  function resetRepair() {
    setApplyRepairs(false);
    setApproved(false);
  }
  function resetSelection() {
    setRegionIndex(undefined);
    setSelected(undefined);
    setView("inspect");
    resetRepair();
  }
  async function readFile(file: File) {
    const epoch = ++fileEpoch.current;
    setFileName(file.name);
    runtime.current?.terminate();
    runtime.current = undefined;
    request.current = undefined;
    setLoaded(undefined);
    setResolved(undefined);
    setFault(undefined);
    setPreferredUnit(undefined);
    setConfirmedUnit(undefined);
    setLayers([]);
    setExcluded([]);
    setLayerFilter("");
    setPage(0);
    setUseCadOrigin(false);
    resetSelection();
    if (file.size > dxfLimits.bytes) { setFault({ code: "file-too-large" }); setBusy(false); return; }
    setBusy(true);
    try {
      const bytes = await file.arrayBuffer();
      if (epoch !== fileEpoch.current) return;
      const worker = new Worker("/_akg/dxf-1/worker.js", { type: "module", name: "AKS DXF" });
      runtime.current = worker;
      worker.onerror = (event) => {
        event.preventDefault();
        if (epoch !== fileEpoch.current) return;
        setBusy(false);
        setFault({ code: "processing" });
      };
      worker.onmessage = ({ data }: MessageEvent<DxfMessage>) => {
        if (epoch !== fileEpoch.current) return;
        if (data.type === "error") { setBusy(false); setFault(data); return; }
        if (data.type === "inventory") {
          setBusy(false);
          setLoaded(data);
          setPreferredUnit(data.inventory.declaredUnit ?? undefined);
          setLabel(editingLabel ?? data.inventory.fileName.replace(/\.dxf$/i, "").slice(0, 180));
          setLayers([...new Set(data.inventory.entities.flatMap(({ status, layer }) => status === "supported" ? [layer] : []))]);
        } else if (request.current?.id === data.id) setResolved({ key: request.current.key, result: data.result });
      };
      worker.postMessage({ type: "inspect", bytes, fileName: file.name } satisfies DxfRequest, [bytes]);
    } catch {
      if (epoch === fileEpoch.current) { setBusy(false); setFault({ code: "processing" }); }
    }
  }
  function pickLayer(layer: string, checked: boolean) {
    setLayers((previous) => checked ? [...previous, layer] : previous.filter((entry) => entry !== layer));
    resetSelection();
  }
  function toggleEntity(id: string) {
    setExcluded((previous) => previous.includes(id) ? previous.filter((entry) => entry !== id) : [...previous, id]);
    resetSelection();
  }
  const save = (assign: boolean) => {
    if (!preview || !label.trim() || (result?.topology?.repairs.length && !approved)) return;
    commit({ ...preview, id: crypto.randomUUID() }, assign);
  };

  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 });
  const fileSize = inventory && (inventory.size < 1024 ? format.format(inventory.size) + " B"
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(inventory.size / 1024) + " KiB");
  const length = (value: number) => format.format(value * 1000) + " mm";
  const totals = useMemo(() => {
    const byType = new Map<string, number>();
    const byLayer = new Map<string, number>();
    for (const { type, layer } of inventory?.entities ?? []) {
      byType.set(type, (byType.get(type) ?? 0) + 1);
      byLayer.set(layer, (byLayer.get(layer) ?? 0) + 1);
    }
    return { byType, byLayer };
  }, [inventory]);
  const pageSize = 24;
  const entries = inventory?.entities.filter(({ layer }) => !layerFilter || layerFilter === layer) ?? [];
  const lastPage = Math.max(0, Math.ceil(entries.length / pageSize) - 1);
  const visible = entries.slice(page * pageSize, (page + 1) * pageSize);
  const repairs = result?.topology?.repairs ?? [];
  const gaps = result?.topology?.gaps ?? [];
  const pending = Boolean(confirmedUnit && !resolved?.result || confirmedUnit && resolved?.key !== key);
  const chosen = useMemo(() => {
    const chosenLayers = new Set(layers), excludedIds = new Set(excluded);
    return inventory?.entities.filter(({ layer, id, status }) => chosenLayers.has(layer) && !excludedIds.has(id)
      && status !== "annotation" && status !== "paper").length ?? 0;
  }, [inventory, layers, excluded]);
  const unsupported = inventory?.entities.filter(({ status }) => status === "unsupported" || status === "invalid").length ?? 0;
  return <section className="aks-section-detail aks-dxf-import" aria-labelledby="aks-dxf-title">
    <div className="aks-section-heading">
      <h3 id="aks-dxf-title">{c.title}</h3>
      <button type="button" className={button} onClick={cancel}>{c.closePreview}</button>
    </div>
    <div className="aks-section-actions">
      <button type="button" className={button} onClick={() => fileInput.current?.click()}>{c.file}</button>
      <span role="status" className="aks-section-note aks-dxf-file-name">{fileName}</span>
      <input hidden ref={fileInput} name="section-dxf-file" type="file" accept=".dxf" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void readFile(file);
      }} />
    </div>
    {busy && <p role="status">{c.process}</p>}
    {fault && <p role="alert" className="aks-dxf-alert">
      {fault.code === "processing" ? c.processingError : dxfMessages[fault.code][language]}{fault.line ? " · #" + fault.line : ""}
    </p>}
    {inventory && <>
      <p className="aks-section-note">{fileSize} · {inventory.version ?? "DXF"} · {inventory.encoding}</p>
      <h4>{c.inputs}</h4>
      <div className="aks-section-actions">
        <label>{c.sourceUnit}
          <select name="section-dxf-unit" value={preferredUnit ?? ""} onChange={(event) => {
            setPreferredUnit((event.target.value || undefined) as DxfUnit | undefined);
            setConfirmedUnit(undefined);
            resetSelection();
          }}>
            <option value="">{c.unknown}</option>{units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={!preferredUnit || preferredUnit === confirmedUnit}
          onClick={() => setConfirmedUnit(preferredUnit)}>{c.confirm}</button>
        <p className="aks-section-note" role="status">{c.declared} · {inventory.declaredUnit ?? c.unknown}
          {inventory.declaredUnitCode !== undefined && " · $INSUNITS=" + inventory.declaredUnitCode}
          {confirmedUnit && " · " + c.confirmed + " " + confirmedUnit}</p>
      </div>
      <div className="aks-section-fields">
        <fieldset className="aks-dxf-fieldset">
          <legend>{c.layers}</legend>
          <div className="aks-dxf-choices">{inventory.layers.map((layer) =>
            <label key={layer}><input type="checkbox" checked={layers.includes(layer)} onChange={(event) => pickLayer(layer, event.target.checked)} />
              <span>{layer} · {totals.byLayer.get(layer) ?? 0}</span></label>)}</div>
        </fieldset>
        <details className="aks-dxf-inventory">
          <summary>{c.entitiesByType}</summary>
          <dl className="aks-section-dimensions">
            {[...totals.byType].sort().map(([type, count]) => <div key={type}><dt>{type}</dt><dd>{count}</dd></div>)}
            {inventory.blockDefinitions > 0 && <div><dt>{c.blocks}</dt><dd>{inventory.blockDefinitions}</dd></div>}
          </dl>
        </details>
      </div>
      <p className="aks-section-note">{c.included} {chosen} · {c.excluded} {inventory.entities.length - chosen} · {c.unsupported} {unsupported}</p>
      <details className="aks-dxf-inventory">
        <summary>{c.entities}</summary>
        <label>{c.layerFilter}<select value={layerFilter} onChange={(event) => { setLayerFilter(event.target.value); setPage(0); }}>
          <option value="">{common.all}</option>{inventory.layers.map((layer) => <option key={layer}>{layer}</option>)}
        </select></label>
        <ul className="aks-dxf-entity-list">{visible.map(({ id, type, layer, status, handle }) => {
          const fixed = status === "annotation" || status === "paper";
          const state = status === "unsupported" ? c.unsupported : c[status];
          return <li key={id}>
            <button type="button" className={button} aria-pressed={selected === id} onClick={() => setSelected(id)}>
              {type} #{handle ?? id} · {layer} · {state}
            </button>
            <label><input type="checkbox" checked={fixed || excluded.includes(id)} disabled={fixed} onChange={() => toggleEntity(id)} />{c.excludeEntity}</label>
          </li>;
        })}</ul>
        {lastPage > 0 && <div className="aks-section-actions">
          <button type="button" className={button} aria-label={c.west} disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button>
          <span>{page + 1} / {lastPage + 1}</span>
          <button type="button" className={button} aria-label={c.east} disabled={page === lastPage} onClick={() => setPage(page + 1)}>›</button>
        </div>}
      </details>
      {pending && !fault && <p role="status">{c.process}</p>}
      {result && <>
        {!!result.diagnostics.length && <ul className="aks-dxf-diagnostics" aria-label={c.diagnostics}>
          {result.diagnostics.map(({ code, severity, count, entityIds }, index) =>
            <li key={code + "-" + index} data-severity={severity}>{dxfMessages[code][language]}
              {count !== undefined && " · " + count}
              {entityIds?.length ? <button type="button" className="aks-project-link" onClick={() => setSelected(entityIds[0])}>
                {c.entities} #{entityIds.slice(0, 4).join(", #")}{entityIds.length > 4 && "…"}
              </button> : null}
            </li>)}
        </ul>}
        {result.topology && result.topology.regions.length > 1 && <label>{c.region}
          <select name="section-dxf-region" value={regionIndex ?? ""} onChange={(event) => setRegionIndex(event.target.value === "" ? undefined : Number(event.target.value))}>
            <option value="">{c.chooseRegion}</option>
            {result.topology.regions.map(({ holes }, index) => <option key={index} value={index}>{index + 1} · {c.holes} {holes.length}</option>)}
          </select>
        </label>}
        <div className="aks-section-actions">
          {preview && <button type="button" className={button} aria-pressed={view === "validated"}
            onClick={() => setView(view === "validated" ? "inspect" : "validated")}>{c.validated}</button>}
          {selected && <button type="button" className={button} onClick={() => toggleEntity(selected)}>
            {c.excludeEntity} #{selected}</button>}
          <button type="button" className={button} onClick={() => { setExcluded([]); resetSelection(); }}>{c.restoreEntities}</button>
        </div>
        {result.segments.length > 0 && (view === "validated" && preview
          ? <div className="aks-section-results">
              <SectionPreview section={preview} unit={unit} evaluated={result.evaluation} />
              <SectionPropertyTable section={preview} unit={unit} compact evaluated={result.evaluation} />
            </div>
          : <DxfPreview result={result} selected={selected} inspect={setSelected} />)}
        {result.plane && <dl className="aks-section-dimensions">
          <div><dt>{c.deviation}</dt><dd>{length(result.plane.planarDeviationM)}</dd></div>
          <div><dt>{c.computational}</dt><dd>{result.plane.originWcsM.map((value) => format.format(value)).join(" · ")} m</dd></div>
          <div><dt>{c.cadOrigin}</dt><dd>{result.plane.originalOrigin.map((value) => format.format(value)).join(" · ")} m</dd></div>
          {result.geometry && <div><dt>{c.holes}</dt><dd>{result.geometry.holes.length}</dd></div>}
          {result.geometry?.maxChordDeviationM !== undefined && <div><dt>{c.chord}</dt><dd>{length(result.geometry.maxChordDeviationM)}</dd></div>}
        </dl>}
      </>}
      {confirmedUnit && <fieldset className="aks-dxf-fieldset">
        <legend>{c.repair}</legend>
        <div className="aks-section-actions">
          <label>{c.repairTolerance}<input value={gap} inputMode="decimal" onChange={(event) => { setGap(event.target.value); resetRepair(); }} /></label>
          {applyRepairs
            ? <button type="button" className={button} onClick={resetRepair}>{c.resetRepair}</button>
            : <button type="button" className={button} disabled={!gaps.length} onClick={() => { setApplyRepairs(true); setApproved(false); }}>{c.applyRepair}</button>}
        </div>
        {gaps.length > 0 && <p className="aks-section-note">{c.gap} · {gaps.length} · {c.repairPolicy}</p>}
        {gaps.length > 0 && <ol className="aks-dxf-gaps">
          {gaps.slice(0, 48).map(({ ends, distanceM, midpoint }, index) => <li key={index}>
            {length(distanceM)} · {ends.map((end) => end.map(length).join(" / ")).join(" → ")}
            {" · " + c.midpoint + " " + midpoint.map(length).join(" / ")}
          </li>)}
        </ol>}
        {repairs.length > 0 && <div className="aks-dxf-choices">
          <p className="aks-section-note">{c.maxShift} · {length(repairs.reduce((max, item) => Math.max(max, item.distanceM / 2), 0))}</p>
          <label><input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />{c.approveRepair}</label>
        </div>}
      </fieldset>}
      {preview && <>
        <div className="aks-dxf-choices">
          {originSafe ? <label><input type="checkbox" checked={useCadOrigin}
            onChange={(event) => setUseCadOrigin(event.target.checked)} />{c.useCadOrigin}</label>
            : <p className="aks-section-note">{c.originLimit}</p>}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); save(false); }} className="aks-section-actions">
          <label>{common.name}<input required maxLength={180} value={label} onChange={(event) => setLabel(event.target.value)} /></label>
          <button type="submit" className={button} disabled={!label.trim() || Boolean(repairs.length && !approved)}>
            {editingLabel ? common.updateShared : common.save}</button>
          {selectedMembers > 0 && <button type="button" className={button}
            disabled={!label.trim() || Boolean(repairs.length && !approved)} onClick={() => save(true)}>{common.saveAndAssign} ({selectedMembers})</button>}
        </form>
        <details className="aks-dxf-inventory">
          <summary>{common.properties}</summary>
          <SectionPropertyTable section={preview} unit={unit} evaluated={result?.evaluation} />
        </details>
      </>}
    </>}
  </section>;
}
