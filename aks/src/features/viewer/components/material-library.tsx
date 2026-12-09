"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CommandError, StructuralCommand } from "../../../lib/aks/structural/commands";
import type { StructuralMaterial } from "../../../lib/aks/structural/model";
import type { StructuralQuery } from "../../../lib/aks/structural/query";
import { materialCatalog } from "../../../lib/aks/structural/materials/catalog";
import { declaredMaterialValues } from "../../../lib/aks/structural/materials/engine";
import { copyMaterial, deserializeMaterialLibrary, isImportedMaterial, materialCanBeAuthored, personalMaterialStorageKey,
  searchMaterials, serializeMaterialLibrary } from "../../../lib/aks/structural/materials/library";
import { constitutiveModels, materialCategories, materialPropertyUnits, type MaterialCategory, type MaterialPropertyKey,
  type MaterialPropertySource, type MaterialValueBasis } from "../../../lib/aks/structural/materials/types";
import { convertMaterialValue, materialUnits } from "../../../lib/aks/structural/materials/units";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { materialCategoryLabels, materialCopy, materialLanguage, materialSymbols, reservedMaterialModels } from "../material-copy";
import { structuralCopy } from "../structural-copy";
import { downloadFile } from "./download-file";
import { defaultMaterialUnits, MaterialProperties, materialKeys } from "./material-properties";

const shelves = ["project", "standard", "ifc", "personal"] as const;
type Shelf = typeof shelves[number];
const button = "gg-btn gg-btn--secondary";
const propertyGroups = {
  elasticFields: ["ePa", "poisson", "gPa", "bulkPa"],
  physicalFields: ["densityKgM3", "unitWeightNPerM3", "thermalExpansionPerK"],
  strength: ["compressionPa", "tensionPa", "yieldPa", "ultimatePa"],
} as const;
type Field = { text: string; unit: string };
type Draft = { material: StructuralMaterial; target: "new" | "project" | "personal"; fields: Partial<Record<MaterialPropertyKey, Field>>;
  sources: Partial<Record<MaterialPropertyKey, MaterialPropertySource>>; resolved: readonly MaterialPropertyKey[] };

function readPersonal(): readonly StructuralMaterial[] {
  try {
    const stored = localStorage.getItem(personalMaterialStorageKey);
    return stored ? deserializeMaterialLibrary(stored) : [];
  } catch { return []; }
}

function parseDraft(draft: Draft) {
  const values = { ...declaredMaterialValues(draft.material) };
  const sources = { ...draft.material.propertySources, ...draft.sources };
  for (const key of materialKeys) {
    const field = draft.fields[key];
    if (!field) continue;
    const text = field.text.trim().replace(",", ".");
    if (text && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return { invalid: key } as const;
    const value = text ? convertMaterialValue(key, Number(text), field.unit, materialPropertyUnits[key]) : undefined;
    if (value === null) return { invalid: key } as const;
    values[key] = value;
    if (value === undefined) delete sources[key];
    else sources[key] = { ...draft.sources[key], method: "entered", original: { value: Number(text), unit: field.unit } };
  }
  const material: StructuralMaterial = {
    ...draft.material, elastic: { ePa: values.ePa, poisson: values.poisson, gPa: values.gPa, bulkPa: values.bulkPa },
    strength: { compressionPa: values.compressionPa, tensionPa: values.tensionPa, yieldPa: values.yieldPa, ultimatePa: values.ultimatePa },
    densityKgM3: values.densityKgM3, unitWeightNPerM3: values.unitWeightNPerM3, thermalExpansionPerK: values.thermalExpansionPerK,
    propertySources: sources, importConflicts: draft.material.importConflicts?.filter((key) => !draft.resolved.includes(key)),
    ...(Object.keys(draft.fields).length > 0 && { catalog: undefined }),
  };
  return { material } as const;
}

function localizedModel(model: string | undefined, locale: string) {
  const c = materialCopy(locale);
  if (!model || model === "unspecified") return c("unspecified");
  if (model === "linear-isotropic") return c("linear");
  const label = Object.hasOwn(reservedMaterialModels, model)
    ? reservedMaterialModels[model as keyof typeof reservedMaterialModels][materialLanguage(locale)] : model;
  return label + " · " + c("unsupported");
}

export function MaterialLibrary({ initialId, materials, imported, query, memberIds, execute, close, selectMembers, isolate }: {
  initialId?: string; materials: readonly StructuralMaterial[]; imported: readonly StructuralMaterial[]; query: StructuralQuery;
  memberIds: readonly string[]; execute: (commands: readonly StructuralCommand[]) => CommandError | undefined; close: () => void;
  selectMembers: (ids: readonly string[]) => void; isolate: (id: string) => void;
}) {
  const { locale } = useI18n();
  const c = materialCopy(locale), language = materialLanguage(locale);
  const copy = structuralCopy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [shelf, setShelf] = useState<Shelf>(imported.some(({ id }) => id === initialId) ? "ifc" : "project");
  const [selected, setSelected] = useState(initialId ?? "");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [units, setUnits] = useState(defaultMaterialUnits);
  const [personal, setPersonal] = useState(readPersonal);
  const [draft, setDraft] = useState<Draft>();
  const [comparison, setComparison] = useState("");
  const [replacement, setReplacement] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const draftId = draft?.material.id;
  useEffect(() => { if (draftId) nameInput.current?.focus(); }, [draftId]);

  const source = shelf === "project" ? materials.filter((item) => !isImportedMaterial(item))
    : shelf === "standard" ? materialCatalog : shelf === "ifc" ? imported : personal;
  const items = searchMaterials(source, search, (category || undefined) as MaterialCategory | undefined);
  const active = items.find(({ id }) => id === selected) ?? items[0];
  const local = active && query.getMaterial(active.id);
  const users = local ? query.getMaterialMembers(local.id) : [];
  const comparable = [...new Map([...materials, ...imported, ...materialCatalog, ...personal].map((item) => [item.id, item])).values()]
    .filter(({ id }) => id !== active?.id);
  const other = comparable.find(({ id }) => id === comparison);
  const parsed = draft ? parseDraft(draft) : undefined;
  const preview = draft ? parsed?.material : active;
  const restorable = memberIds.length > 0 && memberIds.every((id) => {
    const original = query.getModification(id)?.original.materialAssignment;
    return original && original.materialId !== query.getMember(id)?.materialId;
  });
  const run = (...commands: StructuralCommand[]) => {
    const failure = execute(commands);
    setError(failure ? copy.errors[failure] : "");
    return !failure;
  };
  function choose(id: string, nextShelf = shelf) {
    setSelected(id); setShelf(nextShelf); setSearch(""); setCategory(""); setDraft(undefined); setError(""); setReplacement("");
  }
  function start(item?: StructuralMaterial, target: Draft["target"] = "new", duplicate = false, idealize = false) {
    const material = item ? duplicate ? copyMaterial(item, crypto.randomUUID(), item.label + " · " + c("copy")) : item
      : { id: crypto.randomUUID(), label: "", provenance: { origin: "user" } as const, category: "generic", constitutiveModel: "unspecified" };
    setDraft({ material: idealize ? { ...material, constitutiveModel: "linear-isotropic", idealizationSource: "user-confirmed" } : material,
      target, fields: {}, sources: {}, resolved: [] });
    setError(""); setStatus("");
  }
  function store(next: readonly StructuralMaterial[]) {
    try {
      localStorage.setItem(personalMaterialStorageKey, serializeMaterialLibrary(next));
      setPersonal(next); setError(""); setStatus(c("updatedLibrary"));
      return true;
    } catch { setError(c("storageError")); return false; }
  }
  async function importFile(selectedFile?: File) {
    if (!selectedFile) return;
    try {
      if (selectedFile.size > 1024 * 1024) throw new Error();
      const entries = deserializeMaterialLibrary(await selectedFile.text()).map((item) => copyMaterial(item, crypto.randomUUID()));
      if (store([...personal, ...entries])) { choose(entries[0]?.id ?? "", "personal"); setStatus(c("updatedLibrary")); }
    } catch { setError(c("storageError")); }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !preview || !materialCanBeAuthored(preview)
      || (preview.appearance && !/^#[0-9a-f]{6}$/i.test(preview.appearance.colorHex))) {
      setError(c("invalidInput")); return;
    }
    const material = { ...preview, label: preview.label.trim() };
    if (!material.label) { setError(c("invalidInput")); return; }
    if (draft.target === "personal") {
      if (!store([...personal.filter(({ id }) => id !== material.id), material])) return;
      choose(material.id, "personal");
    } else {
      const command: StructuralCommand = draft.target === "project"
        ? { type: "update-material", id: material.id, expectedRevision: draft.material.revision ?? 0, material }
        : { type: "create-material", material };
      const assign = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "assign";
      if (!run(command, ...(assign ? [{ type: "assign-material", memberIds, materialId: material.id } as const] : []))) return;
      choose(material.id, "project");
    }
    setStatus(c("saved"));
  }
  function add(item: StructuralMaterial, assign: boolean) {
    const material = copyMaterial(item, crypto.randomUUID());
    if (run({ type: "create-material", material }, ...(assign ? [{ type: "assign-material", memberIds, materialId: material.id } as const] : []))) {
      choose(material.id, "project"); setStatus(c("saved"));
    }
  }
  function exportItems(entries: readonly StructuralMaterial[], name: string) {
    try {
      const content = serializeMaterialLibrary(entries);
      downloadFile(new Blob([content], { type: "application/json" }), name + ".aks-materials.json", dialog.current ?? undefined);
    } catch { setError(c("storageError")); }
  }
  const updateMaterial = (value: Partial<StructuralMaterial>) => setDraft((current) => current && ({ ...current, material: { ...current.material, ...value } }));
  const updateSource = (key: MaterialPropertyKey, update: Partial<MaterialPropertySource>) => setDraft((current) => current && ({
    ...current, sources: { ...current.sources, [key]: { method: "entered", ...current.material.propertySources?.[key], ...current.sources[key], ...update } },
  }));
  const updateField = (key: MaterialPropertyKey, field: Field) => setDraft((current) => current && ({
    ...current, resolved: [...new Set([...current.resolved, key])], fields: { ...current.fields, [key]: field },
  }));
  const number = new Intl.NumberFormat(locale);
  const categoryLabel = (value?: string) => value && Object.hasOwn(materialCategoryLabels, value)
    ? materialCategoryLabels[value as MaterialCategory][language] : value || materialCategoryLabels.generic[language];

  return <dialog ref={dialog} className="gg-dialog aks-section-dialog aks-material-dialog" aria-labelledby="aks-material-title" onClose={close}>
    <header className="aks-material-heading"><h2 id="aks-material-title">{c("library")}</h2>
      <button type="button" className={button} onClick={() => dialog.current?.close()}>{c("close")}</button></header>
    <div className="aks-section-workspace">
      <aside className="aks-material-shelf">
        <button className={button} type="button" onClick={() => start()}>{c("create")}</button>
        <label>{c("shelf")}<select aria-label={c("shelf")} value={shelf} onChange={(event) => choose("", event.target.value as Shelf)}>
          {shelves.map((key) => <option key={key} value={key}>{c(key)}</option>)}</select></label>
        <label>{c("search")}<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>{c("category")}<select aria-label={c("category")} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">{c("all")}</option>{materialCategories.map((key) =>
            <option key={key} value={key}>{categoryLabel(key)}</option>)}</select></label>
        <ul className="aks-material-list">{items.map((item) =>
          <li key={item.id}><button type="button" className={button} aria-pressed={item.id === active?.id && !draft} onClick={() => {
            setSelected(item.id); setDraft(undefined); setError(""); setReplacement("");
          }}>{item.label}</button></li>)}</ul>
        {!items.length && <p>{c("empty")}</p>}
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(event) => {
          void importFile(event.currentTarget.files?.[0]); event.currentTarget.value = "";
        }} />
        <button className={button} type="button" onClick={() => file.current?.click()}>{c("import")}</button>
        {shelf === "personal" && personal.length > 0 && <button className={button} type="button"
          onClick={() => exportItems(personal, "library")}>{c("exportLibrary")}</button>}
      </aside>
      <section className="aks-material-content" aria-label={c("property")}>
        <div className="aks-material-feedback"><p role="status">{status}</p>{error && <p role="alert">{error}</p>}</div>
        {draft ? <form onSubmit={save} className="aks-material-editor">
          <label>{c("name")}<input ref={nameInput} value={draft.material.label} required onChange={(event) => updateMaterial({ label: event.target.value })} /></label>
          <label>{c("category")}<select value={draft.material.category ?? "generic"} onChange={(event) => updateMaterial({ category: event.target.value })}>
            {!materialCategories.includes(draft.material.category as MaterialCategory) && draft.material.category &&
              <option value={draft.material.category}>{draft.material.category}</option>}
            {materialCategories.map((key) => <option key={key} value={key}>{categoryLabel(key)}</option>)}</select></label>
          <label>{c("structuralClass")}<input value={draft.material.structuralClass ?? ""}
            onChange={(event) => updateMaterial({ structuralClass: event.target.value || undefined })} /></label>
          <label>{c("model")}<select aria-label={c("model")} value={draft.material.constitutiveModel ?? "unspecified"}
            onChange={(event) => updateMaterial({ constitutiveModel: event.target.value, idealizationSource:
              event.target.value === "linear-isotropic" && draft.material.provenance.method === "copy-from-ifc-material" ? "user-confirmed" : undefined })}>
            {draft.material.constitutiveModel && !(constitutiveModels as readonly string[]).includes(draft.material.constitutiveModel) &&
              <option value={draft.material.constitutiveModel}>{localizedModel(draft.material.constitutiveModel, locale)}</option>}
            {constitutiveModels.map((key) => <option key={key} value={key}>{localizedModel(key, locale)}</option>)}</select></label>
          {(Object.keys(propertyGroups) as (keyof typeof propertyGroups)[]).map((group) => <fieldset className="aks-material-fieldset" key={group}>
            <legend>{c(group)}</legend>{propertyGroups[group].map((key) => {
            const original = declaredMaterialValues(draft.material)[key];
            const unit = units[key];
            const inUnit = original === undefined ? null : convertMaterialValue(key, original, materialPropertyUnits[key], unit);
            const field = draft.fields[key];
            const converted = field && field.unit !== unit ? convertMaterialValue(key, Number(field.text.replace(",", ".")), field.unit, unit) : null;
            const value = field ? field.text && converted !== null ? String(converted) : field.text : inUnit === null ? "" : String(inUnit);
            const propertySource = draft.sources[key] ?? draft.material.propertySources?.[key];
            return <div key={key} className="aks-material-input">
              <label>{materialSymbols[key]}<input value={value} inputMode="decimal" aria-invalid={parsed?.invalid === key || undefined}
                onChange={(event) => updateField(key, { text: event.target.value, unit })} /></label>
              <label>{c("unit")} · {materialSymbols[key]}<select aria-label={c("unit") + " · " + materialSymbols[key]}
                value={unit} onChange={(event) => setUnits({ ...units, [key]: event.target.value })}>
                {materialUnits(key).map((u) => <option key={u} value={u}>{u}</option>)}</select></label>
              {(key === "gPa" || key === "bulkPa" || key === "unitWeightNPerM3" || draft.material.importConflicts?.includes(key)) && (value || draft.material.importConflicts?.includes(key)) &&
                <button type="button" className={button} title={c("reset")} onClick={() => updateField(key, { text: "", unit })}>{c("reset")}</button>}
              <details><summary>{c("source")} · {materialSymbols[key]}</summary>
                <label>{c("source")}<input value={propertySource?.source ?? ""} onChange={(event) => updateSource(key, { source: event.target.value })} /></label>
                <label>{c("standardName")}<input value={propertySource?.standard ?? ""} onChange={(event) => updateSource(key, { standard: event.target.value })} /></label>
                <label>{c("edition")}<input value={propertySource?.edition ?? ""} onChange={(event) => updateSource(key, { edition: event.target.value })} /></label>
                <label>{c("conditions")}<input value={propertySource?.conditions ?? ""} onChange={(event) => updateSource(key, { conditions: event.target.value })} /></label>
                <label>{c("basis")}<select value={propertySource?.basis ?? "unspecified"}
                  onChange={(event) => updateSource(key, { basis: event.target.value as MaterialValueBasis })}>
                  {(["unspecified", "mean", "characteristic", "nominal", "design"] as const).map((basis) =>
                    <option key={basis} value={basis}>{c(basis === "unspecified" ? "unspecifiedBasis" : basis)}</option>)}</select></label>
              </details>
            </div>;
          })}</fieldset>)}
          <label>{c("color")}<input placeholder="#285c90" value={draft.material.appearance?.colorHex ?? ""}
            onChange={(event) => updateMaterial({ appearance: event.target.value ? { colorHex: event.target.value } : undefined })} /></label>
          <label>{c("notes")}<textarea value={draft.material.notes ?? ""} onChange={(event) => updateMaterial({ notes: event.target.value })} /></label>
          {draft.target === "project" && users.length > 0 && <p>{c("shared")} · {number.format(users.length)}</p>}
          <div className="aks-material-actions"><button type="submit" className={button}>{c("save")}</button>
            {draft.target === "new" && memberIds.length > 0 && <button type="submit" className={button} value="assign">{c("addAssign")}</button>}
            <button type="button" className={button} onClick={() => { setDraft(undefined); setError(""); }}>{c("cancel")}</button></div>
        </form> : active ? <>
          <div className="aks-material-overview"><h3>{active.label}</h3><p>{categoryLabel(active.category)}
            {active.structuralClass && " · " + active.structuralClass} · {localizedModel(active.constitutiveModel, locale)}</p>
            {active.catalog && <p>{active.catalog.standard} · {active.catalog.edition}</p>}
            {active.idealizationSource && <p>{c(active.idealizationSource === "user-confirmed" ? "confirmedIsotropy" : "inferredIsotropy")}</p>}
            {active.suggestedCategory && active.suggestedCategory !== active.category &&
              <p>{c("suggestedCategory")} · {categoryLabel(active.suggestedCategory)}</p>}
            {active.revision !== undefined && <p>{c("revision")} {number.format(active.revision)}</p>}
            {active.appearance && <p className="aks-material-swatch"><span style={{ backgroundColor: active.appearance.colorHex }} aria-hidden="true" />
              {c("color")} · {active.appearance.colorHex}</p>}
            {active.notes && <p>{active.notes}</p>}</div>
          <div className="aks-material-actions">
            <label>{c("compare")}<select aria-label={c("compare")} value={other?.id ?? ""} onChange={(event) => setComparison(event.target.value)}>
              <option value="">—</option>{comparable.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <label>{c("unit")} · E<select value={units.ePa} onChange={(event) => {
              const u = event.target.value;
              setUnits((prev) => ({ ...prev, ...Object.fromEntries(materialKeys.filter((key) => materialPropertyUnits[key] === "Pa").map((key) => [key, u])) }));
            }}>{materialUnits("ePa").map((u) => <option key={u} value={u}>{u}</option>)}</select></label>
          </div>
        </> : <p>{c("choose")}</p>}
        {preview && <MaterialProperties material={preview} comparison={draft ? undefined : other} units={units} locale={locale} />}
        {!draft && active && <>
          <p>{c("members")} · {number.format(memberIds.length)}{local && " · " + c("usage") + " " + number.format(users.length)}</p>
          <div className="aks-material-actions">
            {local ? <button type="button" className={button} disabled={!memberIds.length}
              onClick={() => run({ type: "assign-material", memberIds, materialId: active.id })}>{c("assign")}</button> :
              <><button type="button" className={button} onClick={() => add(active, false)}>{c("add")}</button>
                <button type="button" className={button} disabled={!memberIds.length} onClick={() => add(active, true)}>{c("addAssign")}</button></>}
            {(shelf === "project" || shelf === "personal") && <button type="button" className={button}
              onClick={() => start(active, shelf)}>{c("edit")}</button>}
            <button type="button" className={button} onClick={() => start(active, shelf === "personal" ? "personal" : "new", true)}>{c("copy")}</button>
            {shelf === "ifc" && !active.composition && active.constitutiveModel !== "linear-isotropic" && active.elastic &&
              Object.values(active.elastic).filter((value) => value !== undefined).length >= 2 &&
              <button type="button" className={button} onClick={() => start(active, "new", true, true)}>{c("confirmIsotropy")}</button>}
            {shelf !== "personal" && <button type="button" className={button}
              onClick={() => store([...personal, copyMaterial(active, crypto.randomUUID())])}>{c("remember")}</button>}
            <button type="button" className={button} onClick={() => exportItems([active], active.label.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 90))}>{c("export")}</button>
            {local && <><button type="button" className={button} disabled={!users.length} onClick={() => selectMembers(users.map(({ id }) => id))}>{c("select")}</button>
              <button type="button" className={button} disabled={!users.length} onClick={() => { isolate(local.id); dialog.current?.close(); }}>{c("isolate")}</button></>}
            {shelf === "project" && other && <button type="button" className={button} title={c("shared")}
              onClick={() => run({ type: "replace-material-definition", id: active.id, expectedRevision: active.revision ?? 0, material: other })}>{c("replace")}</button>}
            {shelf === "project" && users.length > 0 && <label>{c("replacement")}<select value={replacement} onChange={(event) => setReplacement(event.target.value)}>
              <option value="">—</option>{materials.filter(({ id }) => id !== active.id).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>}
            {(shelf === "project" || shelf === "personal") && <button type="button" className={button} disabled={users.length > 0 && !replacement}
              onClick={() => {
                if (shelf === "personal") store(personal.filter(({ id }) => id !== active.id));
                else if (run({ type: "delete-material", id: active.id, replacementId: replacement || undefined })) choose("");
              }}>{c("delete")}</button>}
          </div>
        </>}
        {!draft && memberIds.length > 0 && <div className="aks-material-actions">
          <button type="button" className={button} onClick={() => run({ type: "assign-material", memberIds })}>{c("unassign")}</button>
          {restorable && <button type="button" className={button} onClick={() => run({ type: "restore-imported-material", memberIds })}>{c("restore")}</button>}
        </div>}
      </section>
    </div>
  </dialog>;
}
