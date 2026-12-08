"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { CommandError, StructuralCommand } from "../../../lib/aks/structural/commands";
import { newStructuralProject, type SectionFamily, type StructuralSection } from "../../../lib/aks/structural/model";
import { parseNumericInput } from "../../../lib/aks/structural/numeric-input";
import type { StructuralQuery } from "../../../lib/aks/structural/query";
import { sectionCatalog } from "../../../lib/aks/structural/sections/catalog";
import { evaluateSection, hasSectionGeometry } from "../../../lib/aks/structural/sections/engine";
import { profiles, sectionFamilies } from "../../../lib/aks/structural/sections/geometry";
import { isSectionDocument, serializeStructuralProject } from "../../../lib/aks/structural/serialization";
import { getDxfCopy } from "../dxf-copy";
import { categoryLabels, dimensionLabels, familyLabels, getSectionCopy, issueLabels } from "../section-copy";
import { structuralCopy } from "../structural-copy";
import { SectionPreview, SectionPropertyTable, sectionLengthScale, type SectionUnit } from "./section-preview";
import { SectionDxfImport } from "./section-dxf-import";
import { downloadFile } from "./download-file";

const storageKey = "aks.sections.personal.1";
const maxPersonalBytes = 2 * 1024 * 1024;
const variants = ["0", "45", "90", "180"];
const button = "gg-btn gg-btn--secondary";

type Draft = { id?: string; revision: number; label: string; family: SectionFamily; dimensions: Record<string, string> };
type Shelf = "project" | "catalog" | "personal";

function getDimensions(family: SectionFamily, unit: SectionUnit, values: Readonly<Record<string, number>> = profiles[family]) {
  return Object.fromEntries(Object.keys(profiles[family]).map((key) => [key, String((values[key] ?? 0) * sectionLengthScale[unit])]));
}

function personalEntries(): StructuralSection[] {
  try {
    const stored = localStorage.getItem(storageKey) ?? "[]";
    if (stored.length > maxPersonalBytes || new TextEncoder().encode(stored).length > maxPersonalBytes) return [];
    const raw: unknown = JSON.parse(stored);
    if (!Array.isArray(raw)) return [];
    return raw.slice(-100).filter((item): item is StructuralSection => isSectionDocument(item)
      && (item.category === "parametric" || item.category === "custom") && !item.provenance.references?.length
      && hasSectionGeometry(evaluateSection(item)));
  } catch {
    return [];
  }
}

export function SectionLibrary({ initialId, sections, query, memberIds, execute, close, selectMembers, isolate }: {
  initialId?: string;
  sections: readonly StructuralSection[];
  query: StructuralQuery;
  memberIds: readonly string[];
  execute: (commands: readonly StructuralCommand[]) => CommandError | undefined;
  close: () => void;
  selectMembers: (ids: readonly string[]) => void;
  isolate: (id: string) => void;
}) {
  const { locale } = useI18n();
  const { copy: c, language } = getSectionCopy(locale);
  const { copy: dxf } = getDxfCopy(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const [shelf, setShelf] = useState<Shelf>("project");
  const [selected, setSelected] = useState(initialId ?? "");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [family, setFamily] = useState("");
  const [unit, setUnit] = useState<SectionUnit>("mm");
  const [personal, setPersonal] = useState(personalEntries);
  const [comparison, setComparison] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [importDraft, setImportDraft] = useState<{ section?: StructuralSection }>();
  const [rename, setRename] = useState<string | null>(null);
  const [localError, setLocalError] = useState(false);
  const [rotation, setRotation] = useState(() => String(Number(((query.getMember(memberIds[0])?.sectionRotationRad ?? 0) * 180 / Math.PI).toPrecision(7))));
  const [angleError, setAngleError] = useState(false);
  const [commandError, setCommandError] = useState<CommandError>();
  const [replacement, setReplacement] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  const source = shelf === "catalog" ? sectionCatalog : shelf === "personal" ? personal : sections;
  const items = source.filter((item) =>
    (!family || item.definition?.family === family) && (!category || item.category === category)
    && (item.label + " " + (item.catalog?.source ?? "") + " " + (item.profileType ?? "")).toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale)));
  const active = source.find(({ id }) => id === selected);
  const users = active && shelf === "project" ? query.getSectionMembers(active.id) : [];
  const parsed = useMemo(() => {
    if (!draft) return;
    const dimensionsM: Record<string, number> = {};
    for (const [key, value] of Object.entries(draft.dimensions)) {
      const result = parseNumericInput(value, unit);
      if (!result.ok || result.kind !== "distance") return { field: key };
      dimensionsM[key] = result.valueM;
    }
    const definition = { family: draft.family, dimensionsM };
    const section: StructuralSection = { id: draft.id ?? "draft", label: draft.label, category: "parametric",
      profileType: draft.family, provenance: { origin: "parametric" }, definition };
    return { section, evaluation: evaluateSection(section) };
  }, [draft, unit]);
  const evaluation = parsed?.evaluation ?? (active && evaluateSection(active));
  const preview = draft ? parsed?.section : active;
  const valid = evaluation && hasSectionGeometry(evaluation);
  const other = [...sections, ...sectionCatalog].find(({ id }) => id === comparison && id !== preview?.id);
  const angle = parseNumericInput(/[a-z°]/i.test(rotation.trim().replace(/[eE][+-]?\d+/, "")) ? rotation : rotation + " deg");
  const canRotate = memberIds.length > 0 && memberIds.every((id) => query.getMemberSection(id));
  const reflected = memberIds.length === 1 && Boolean(query.getMember(memberIds[0])?.sectionReflected);
  const run = (commands: readonly StructuralCommand[]) => {
    const error = execute(commands);
    setCommandError(error);
    return !error;
  };
  const startDraft = (item?: StructuralSection, editing = false) => {
    const profile = item?.definition?.family ?? "rectangle";
    setDraft({ id: editing ? item?.id : undefined, revision: item?.revision ?? 0, family: profile,
      label: item && !editing ? item.label + " · " + c.variant : item?.label ?? familyLabels[profile][language],
      dimensions: getDimensions(profile, unit, item?.definition?.dimensionsM) });
    setRename(null);
    setImportDraft(undefined);
    setCommandError(undefined);
  };
  function commitDraft(assign: boolean) {
    if (!draft || !parsed?.section || !draft.label.trim() || !valid) return;
    const id = draft.id ?? crypto.randomUUID();
    const command: StructuralCommand = draft.id
      ? { type: "update-section", id, label: draft.label, expectedRevision: draft.revision, definition: parsed.section.definition }
      : { type: "create-section", section: { ...parsed.section, id } };
    const commands: StructuralCommand[] = [command];
    if (assign) commands.push({ type: "assign-section", memberIds, sectionId: id });
    if (run(commands)) { setDraft(null); setShelf("project"); setSelected(id); }
  }
  function addLibraryItem(item: StructuralSection, assign: boolean) {
    const existing = item.catalog && sections.find(({ catalog }) => catalog?.id === item.catalog?.id);
    const id = existing?.id ?? crypto.randomUUID();
    const commands: StructuralCommand[] = existing ? [] : [{ type: "create-section", section: { ...item, id } }];
    if (assign) commands.push({ type: "assign-section", memberIds, sectionId: id });
    if (!commands.length || run(commands)) { setShelf("project"); setSelected(id); }
  }
  function remember(item: StructuralSection) {
    const entry = { ...item, id: crypto.randomUUID(), revision: 1,
      provenance: { ...item.provenance, references: undefined } };
    storePersonal([...personal.filter(({ label }) => label !== item.label), entry].slice(-100));
  }
  function storePersonal(next: StructuralSection[]) {
    try {
      const serialized = JSON.stringify(next);
      if (new TextEncoder().encode(serialized).length > maxPersonalBytes) { setLocalError(true); return false; }
      localStorage.setItem(storageKey, serialized);
      setPersonal(next);
      setLocalError(false);
      return true;
    } catch { setLocalError(true); return false; }
  }
  function exportSection(section: StructuralSection) {
    const portable = newStructuralProject(section.label);
    const content = serializeStructuralProject({ ...portable, models: [{ ...portable.models[0],
      sections: [{ ...section, provenance: { ...section.provenance, references: undefined } }],
    }] });
    const name = section.label.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 90) || "section";
    downloadFile(new Blob([content], { type: "application/json" }), name + ".aks.json", dialog.current ?? undefined);
  }
  function commitImport(section: StructuralSection, assign: boolean) {
    const earlier = importDraft?.section;
    const id = earlier?.id ?? section.id;
    const command: StructuralCommand = earlier
      ? { type: "update-section", id, label: section.label, expectedRevision: earlier.revision ?? 0,
          customGeometry: { geometry: section.geometry!, insertionM: section.insertionM, customImport: section.customImport } }
      : { type: "create-section", section };
    const operations: StructuralCommand[] = [command];
    if (assign) operations.push({ type: "assign-section", memberIds, sectionId: id });
    if (!run(operations)) return false;
    setImportDraft(undefined);
    setShelf("project");
    setSelected(id);
    return true;
  }
  function changeUnit(to: SectionUnit) {
    if (draft) {
      const dimensions = Object.fromEntries(Object.entries(draft.dimensions).map(([key, raw]) => {
        const value = parseNumericInput(raw, unit);
        return [key, value.ok && value.kind === "distance" ? String(value.valueM * sectionLengthScale[to]) : raw];
      }));
      setDraft({ ...draft, dimensions });
    }
    setUnit(to);
  }

  return <dialog ref={dialog} className="gg-dialog aks-section-dialog" onClose={close} aria-labelledby="aks-section-library-title">
    <div className="gg-dialog__surface">
      <header className="gg-dialog__header">
        <h2 id="aks-section-library-title" className="gg-dialog__title">{c.library}</h2>
        <button type="button" className={button} onClick={() => dialog.current?.close()}>{c.close}</button>
      </header>
      <div className="gg-dialog__body aks-section-workspace">
        <aside className="aks-section-list" aria-label={c.library}>
          <button type="button" className={button} onClick={() => startDraft()}>{c.new}</button>
          <button type="button" className={button} onClick={() => {
            setImportDraft({}); setDraft(null); setRename(null); setCommandError(undefined);
          }}>{dxf.title}</button>
          <label>{c.source}<select name="section-shelf" value={shelf} onChange={(event) => {
            setShelf(event.target.value as Shelf); setCategory(""); setFamily(""); setSearch(""); setSelected(""); setDraft(null); setImportDraft(undefined); setRename(null); setCommandError(undefined);
          }}><option value="project">{c.project}</option><option value="catalog">{c.catalog}</option><option value="personal">{c.personal}</option></select></label>
          <label>{c.search}<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <div className="aks-section-fields">
            <label>{c.family}<select value={family} onChange={(event) => setFamily(event.target.value)}>
              <option value="">{c.all}</option>{sectionFamilies.map((item) => <option key={item} value={item}>{familyLabels[item][language]}</option>)}
            </select></label>
            {shelf === "project" && <label>{c.source}<select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{c.all}</option>{Object.entries(categoryLabels).map(([key, item]) => <option key={key} value={key}>{item[language]}</option>)}
            </select></label>}
          </div>
          {items.length ? <ul>{items.map((item) => <li key={item.id}><button type="button" className="gg-btn gg-btn--ghost"
            aria-pressed={!draft && selected === item.id} onClick={() => {
              setSelected(item.id); setDraft(null); setImportDraft(undefined); setRename(null); setReplacement(""); setCommandError(undefined);
            }}>
            <span>{item.label}</span><small>{shelf === "project" ? query.getSectionMembers(item.id).length : item.catalog?.source ?? categoryLabels[item.category][language]}</small>
          </button></li>)}</ul> : <p className="aks-section-note">{c.projectsEmpty}</p>}
        </aside>
        {importDraft ? <div className="aks-section-detail">
          {importDraft.section && <p className="aks-section-note">{c.assigned} {users.length}. {c.shared}</p>}
          <SectionDxfImport key={importDraft.section?.id ?? "new"} unit={unit} selectedMembers={memberIds.length}
            editingLabel={importDraft.section?.label} commit={commitImport}
            cancel={() => { setImportDraft(undefined); setCommandError(undefined); }} />
          {commandError && <p role="alert">{structuralCopy[locale].errors[commandError]}</p>}
        </div> : <div className="aks-section-detail">
          <div className="aks-section-heading">
            <h3>{draft ? draft.id ? c.edit : c.new : active?.label ?? c.properties}</h3>
            <label>{c.units}<select value={unit} onChange={(event) => changeUnit(event.target.value as SectionUnit)}>
              <option value="mm">mm</option><option value="cm">cm</option><option value="m">m</option>
            </select></label>
          </div>
          {draft && <form className="aks-section-form" onSubmit={(event) => { event.preventDefault(); commitDraft(false); }}>
            <div className="aks-section-fields">
              <label>{c.name}<input required value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} /></label>
              <label>{c.family}<select name="section-family" value={draft.family} onChange={(event) => {
                const family = event.target.value as SectionFamily;
                setDraft({ ...draft, family, dimensions: getDimensions(family, unit) });
              }}>{sectionFamilies.map((item) => <option key={item} value={item}>{familyLabels[item][language]}</option>)}</select></label>
            </div>
            <div className="aks-section-fields">
              {Object.entries(draft.dimensions).map(([key, value]) => <label key={key}>{dimensionLabels[key]?.[language] ?? key} ({unit})
                <input inputMode="decimal" value={value} aria-invalid={(parsed?.field ?? (evaluation && "field" in evaluation ? evaluation.field : undefined)) === key}
                  onChange={(event) => setDraft({ ...draft, dimensions: { ...draft.dimensions, [key]: event.target.value } })} />
              </label>)}
            </div>
            {draft.id && users.length > 0 && <p className="aks-section-note">{c.assigned} {users.length}. {c.shared}</p>}
            <div className="aks-section-actions">
              <button type="submit" className={button} disabled={!valid || !draft.label.trim()}>{draft.id ? c.updateShared : c.save}</button>
              {!draft.id && memberIds.length > 0 && <button type="button" className={button} disabled={!valid || !draft.label.trim()}
                onClick={() => commitDraft(true)}>{c.saveAndAssign}</button>}
              <button type="button" className={button} onClick={() => setDraft(null)}>{c.cancel}</button>
            </div>
          </form>}
          {parsed?.field && <p className="aks-section-note" role="status">{issueLabels["invalid-dimensions"][language]} {dimensionLabels[parsed.field]?.[language]}</p>}
          {evaluation && "issue" in evaluation && <p className="aks-section-note" role="status">{issueLabels[evaluation.issue][language]}</p>}
          {!draft && active && <>
            <p className="aks-section-note">{categoryLabels[active.category][language]}
              {active.category === "ifc" && active.profileType ? " · " + active.profileType
                : active.definition ? " · " + familyLabels[active.definition.family][language] : ""}
              {active.provenance.references?.length ? " · " + active.provenance.references.map(({ expressId }) => "#" + expressId).join(", ") : ""}</p>
            {active.catalog && <p className="aks-section-note">
              {active.catalog.url.startsWith("https://") ? <a href={active.catalog.url} target="_blank" rel="noreferrer">{active.catalog.source}</a> : active.catalog.source}
              {" · " + active.catalog.edition + " · "}
              {active.catalog.source === "fib StructuralCodes" && active.catalog.license === "Apache-2.0"
                ? <a href="/licenses/structuralcodes-LICENSE.txt" target="_blank" rel="noreferrer">{active.catalog.license}</a>
                : active.catalog.license}</p>}
            {shelf === "project" && <p className="aks-section-note">{c.assigned} {users.length}</p>}
            {active.customImport && <p className="aks-section-note">
              {active.customImport.fileName} · {active.customImport.version ?? "DXF"} · {active.customImport.confirmedUnit}
              {" · " + dxf.repair + " " + active.customImport.repairs.length}
            </p>}
            {rename !== null && <form className="aks-section-actions" onSubmit={(event) => {
              event.preventDefault();
              if (!rename.trim()) return;
              const updated = shelf === "personal" ? storePersonal(personal.map((item) => item.id === active.id ? { ...item, label: rename.trim() } : item))
                : run([{ type: "update-section", id: active.id, label: rename, expectedRevision: active.revision ?? 0 }]);
              if (updated) setRename(null);
            }}><label>{c.name}<input value={rename} onChange={(event) => setRename(event.target.value)} required /></label>
              <button className={button} type="submit">{c.save}</button>
              <button className={button} type="button" onClick={() => setRename(null)}>{c.cancel}</button></form>}
            <div className="aks-section-actions">
              {shelf !== "project" ? <>
                <button type="button" className={button} onClick={() => addLibraryItem(active, false)}>{c.add}</button>
                <button type="button" className={button} disabled={!memberIds.length} onClick={() => addLibraryItem(active, true)}>{c.assign}</button>
                {shelf === "personal" && <>
                  <button type="button" className={button} onClick={() => setRename(active.label)}>{dxf.renamePersonal}</button>
                  <button type="button" className={button} onClick={() => {
                    const id = crypto.randomUUID();
                    if (storePersonal([...personal, { ...active, id, label: active.label + " · " + c.variant }].slice(-100))) setSelected(id);
                  }}>{c.duplicate}</button>
                  <button type="button" className={button} onClick={() => {
                    if (storePersonal(personal.filter(({ id }) => id !== active.id))) setSelected("");
                  }}>{dxf.deletePersonal}</button>
                </>}
              </> : <>
                <button type="button" className={button} disabled={!memberIds.length || !valid}
                  onClick={() => run([{ type: "assign-section", memberIds, sectionId: active.id }])}>{c.assign}</button>
                <button type="button" className={button} onClick={() => setRename(active.label)}>{c.rename}</button>
                {active.category === "parametric" && active.definition &&
                  <button type="button" className={button} onClick={() => startDraft(active, true)}>{c.edit}</button>}
                {active.category === "custom" && <button type="button" className={button} onClick={() => {
                  setImportDraft({ section: active }); setCommandError(undefined);
                }}>{dxf.replaceGeometry}</button>}
                <button type="button" className={button} onClick={() => {
                  const newId = crypto.randomUUID();
                  if (run([{ type: "duplicate-section", id: active.id, newId, label: active.label + " · " + c.variant }])) setSelected(newId);
                }}>{c.duplicate}</button>
                {users.length > 0 && <>
                  <button type="button" className={button} onClick={() => selectMembers(users.map(({ id }) => id))}>{c.selectMembers}</button>
                  <button type="button" className={button} onClick={() => { isolate(active.id); dialog.current?.close(); }}>{c.onlySection}</button>
                </>}
                {(active.category === "parametric" || active.category === "custom") && valid &&
                  <button type="button" className={button} onClick={() => remember(active)}>{c.remember}</button>}
              </>}
              {active.category !== "parametric" && active.definition &&
                <button type="button" className={button} onClick={() => startDraft(active)}>{c.derive}</button>}
              {active.category === "custom" && valid && <button type="button" className={button} onClick={() => exportSection(active)}>
                {dxf.exportSection}</button>}
            </div>
            {shelf === "project" && <div className="aks-section-actions">
              {users.length > 0 && <label>{c.used}<select value={replacement} onChange={(event) => setReplacement(event.target.value)}>
                <option value="">{c.noComparison}</option>{sections.filter((item) => item.id !== active.id && hasSectionGeometry(evaluateSection(item)))
                  .map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select></label>}
              <button type="button" className={button} disabled={users.length > 0 && !replacement} onClick={() => {
                if (run([{ type: "delete-section", id: active.id, replacementId: replacement || undefined }])) setSelected("");
              }}>{c.remove}</button>
            </div>}
          </>}
          {preview && <div className="aks-section-results">
            <div>
              <SectionPreview section={preview} unit={unit} reflected={!draft && reflected}
                rotation={angle.ok && angle.kind === "angle" && !draft ? angle.radians : 0} />
              <dl className="aks-section-dimensions">
                {Object.entries(preview.definition?.dimensionsM ?? preview.dimensionsM ?? {}).map(([key, value]) => <div key={key}>
                  <dt>{dimensionLabels[key]?.[language] ?? key}</dt><dd>{new Intl.NumberFormat(locale, { maximumSignificantDigits: 7 }).format(value * sectionLengthScale[unit])} {unit}</dd>
                </div>)}
              </dl>
            </div>
            <div>
              <label>{c.compare}<select value={comparison} onChange={(event) => setComparison(event.target.value)}>
                <option value="">{c.noComparison}</option>{[...sections, ...sectionCatalog].filter(({ id }) => id !== preview.id)
                  .map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select></label>
              <SectionPropertyTable section={preview} unit={unit} compare={other} />
            </div>
          </div>}
          <section className="aks-section-assignment" aria-label={c.orientation}>
            <h3>{c.orientation}</h3>
            <p>{c.selected} {memberIds.length}{!memberIds.length && " · " + c.chooseMembers}</p>
            <div className="aks-section-actions">
              <label>{c.rotation}<input value={rotation} inputMode="decimal" aria-invalid={angleError}
                onChange={(event) => { setRotation(event.target.value); setAngleError(false); }} /></label>
              {variants.map((value) => <button className={button} type="button" key={value} aria-pressed={rotation === value}
                onClick={() => { setRotation(value); setAngleError(false); }}>{value}°</button>)}
              <button className={button} type="button" disabled={!canRotate} onClick={() => {
                if (!angle.ok || angle.kind !== "angle") { setAngleError(true); return; }
                run([{ type: "rotate-section", memberIds, radians: angle.radians }]);
              }}>{c.rotate}</button>
              <button className={button} type="button" disabled={!memberIds.length}
                onClick={() => run([{ type: "assign-section", memberIds }])}>{c.unassign}</button>
            </div>
            {angleError && <p role="status">{c.angleError}</p>}
          </section>
          {commandError && <p role="alert">{structuralCopy[locale].errors[commandError]}</p>}
          {localError && <p role="status">{c.localError}</p>}
        </div>}
      </div>
    </div>
  </dialog>;
}
