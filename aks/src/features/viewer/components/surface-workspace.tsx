"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { StructuralCommand } from "../../../lib/aks/structural/commands";
import type { ConstructionPlane } from "../../../lib/aks/structural/cplane";
import { defaultCPlane } from "../../../lib/aks/structural/cplane";
import { add, rotateVectorAroundAxis, toSI } from "../../../lib/aks/structural/geometry";
import { userProvenance, type DofConditions, type Frame, type PlanarStructuralSurface, type Point2, type StructuralModel,
  type StructuralProject, type SurfaceBehavior, type SurfaceBoundaryCondition, type SurfaceConnection, type SurfaceDomain,
  type SurfaceKind, type SurfaceReference, type SurfaceSection, type Vector } from "../../../lib/aks/structural/model";
import { parseNumericInput } from "../../../lib/aks/structural/numeric-input";
import { closedMemberBoundary } from "../../../lib/aks/structural/surfaces/authoring";
import { indexSurfaceCandidates, type SurfaceCandidate } from "../../../lib/aks/structural/surfaces/candidates";
import { evaluateSurfaceCapabilities, evaluateSurfaceConnection, surfaceModelIndex } from "../../../lib/aks/structural/surfaces/engine";
import { evaluateSurfaceGeometry, makeSurfaceFrame, orientSurfaceLoop, projectSurfaceLoops, surfaceDomainPoints, surfaceToLocal, throughOpenings } from "../../../lib/aks/structural/surfaces/geometry";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { surfaceCopy } from "../surface-copy";

type Unit = StructuralProject["displayLength"];
type Command = (command: StructuralCommand) => boolean;
type Copy = ReturnType<typeof surfaceCopy>;
export type RegisterSurfacePicker = (handler: ((point: Vector) => void) | null) => void;
const fields = ["tx", "ty", "tz", "rx", "ry", "rz"] as const;
const emptyFrame: Frame = { origin: defaultCPlane.origin, x: defaultCPlane.u, y: defaultCPlane.v, z: defaultCPlane.normal, basis: "declared" };
const surfaceKinds: readonly SurfaceKind[] = ["slab", "wall", "foundation-slab", "roof-slab", "ramp", "generic"];
const behaviors: readonly SurfaceBehavior[] = ["plate", "membrane", "shell", "unspecified"];
const referenceKinds = ["top", "middle", "bottom", "custom"] as const;
const boundsKinds = ["point-support", "line-support", "edge-restraint", "free-edge"] as const;
const boundsLabels = ["pointSupport", "lineSupport", "edgeRestraint", "freeEdge"] as const;
const button = "gg-btn gg-btn--secondary gg-btn--sm";
const presets = {
  solid: ["slab", "plate"], cantilever: ["slab", "plate"], flat: ["slab", "plate"], inclined: ["ramp", "plate"],
  structuralWall: ["wall", "shell"], genericPlate: ["generic", "plate"],
} as const;

function coordinates(text: string, unit: Unit) {
  const rows = text.trim().split(/\r?\n/).filter((line) => line.trim());
  const points: Point2[] = [];
  for (const line of rows) {
    const result = parseNumericInput(line, unit);
    if (!result.ok || result.kind !== "point" || result.dimensions !== 2 || result.relative) return [];
    points.push([result.valuesM[0], result.valuesM[1]]);
  }
  return points;
}

function coordinateText(loop: readonly Point2[], unit: Unit) {
  return loop.map((p) => p.map((value) => Number((value / toSI("length", 1, unit)).toPrecision(14))).join("; ")).join("\n");
}

function scalar(text: string, unit: Unit) {
  const result = parseNumericInput(text, unit);
  return result.ok && result.kind === "distance" ? result.valueM : undefined;
}

function toDomain(points: readonly Point2[]): SurfaceDomain | undefined {
  if (points.length === 1) return { kind: "point", point: points[0] };
  if (points.length === 2) return { kind: "line", start: points[0], end: points[1] };
}

function Preview({ value, label }: { value: PlanarStructuralSurface; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    const { outer } = value;
    if (outer.length < 3) return;
    const extent = outer.reduce((box, [x, y]) => [Math.min(box[0], x), Math.min(box[1], y),
      Math.max(box[2], x), Math.max(box[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
    const w = extent[2] - extent[0], h = extent[3] - extent[1];
    const scale = Math.min((width - 24) / w, (height - 24) / h);
    if (!Number.isFinite(scale) || scale === 0) return;
    ctx.fillStyle = "#397caa38";
    ctx.strokeStyle = "#4388b9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const loop of [outer, ...throughOpenings(value).map(({ loop }) => loop)]) {
      loop.forEach(([x, y], i) => {
        const u = width / 2 + (x - extent[0] - w / 2) * scale;
        const v = height / 2 - (y - extent[1] - h / 2) * scale;
        if (i === 0) ctx.moveTo(u, v); else ctx.lineTo(u, v);
      });
      ctx.closePath();
    }
    ctx.fill("evenodd");
    ctx.stroke();
  }, [value]);
  return <canvas ref={canvas} className="aks-surface-preview" width={320} height={165} role="img" aria-label={label} />;
}

export function SurfaceLibrary({ model, unit, onCommand }: { model: StructuralModel; unit: Unit; onCommand: Command }) {
  const { locale } = useI18n();
  const t = surfaceCopy(locale);
  const [id, setId] = useState("");
  const section = model.surfaceSections?.find((item) => item.id === id);
  return <details className="aks-surface-controls">
    <summary>{t("sectionLibrary")}</summary>
    <label>{t("assign")}<select value={section?.id ?? ""} onChange={(event) => setId(event.target.value)}>
      <option value="">{t("newSection")}</option>
      {model.surfaceSections?.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    <SectionEditor key={JSON.stringify([section, unit])} section={section} unit={unit} model={model} t={t} onCommand={onCommand} onSelect={setId} />
  </details>;
}

function SectionEditor({ model, section, unit, t, onCommand, onSelect }: {
  model: StructuralModel; section?: SurfaceSection; unit: Unit; t: Copy; onCommand: Command; onSelect: (id: string) => void;
}) {
  const [name, setName] = useState(section?.label ?? "");
  const [thickness, setThickness] = useState(section ? String(section.thicknessM / toSI("length", 1, unit)) : "");
  const [materialId, setMaterial] = useState(section?.materialId ?? "");
  const [invalid, setInvalid] = useState(false);
  function save(duplicate: boolean) {
    const thicknessM = scalar(thickness, unit);
    if (!name.trim() || thicknessM === undefined || thicknessM <= 0) { setInvalid(true); return; }
    const mat = model.materials.find(({ id }) => id === materialId);
    const id = section && !duplicate ? section.id : crypto.randomUUID();
    const next: SurfaceSection = { ...section, id, label: name.trim(), family: "homogeneous-constant", thicknessM, materialId: mat?.id,
      provenance: section && !duplicate ? section.provenance : userProvenance,
      constitutiveModel: mat?.constitutiveModel === "linear-isotropic" ? "linear-elastic-isotropic" : "unspecified" };
    const ok = onCommand({ type: section && !duplicate ? "update-surface-section" : "create-surface-section", section: next });
    setInvalid(!ok);
    if (ok) onSelect(id);
  }
  return <form className="aks-surface-form" onSubmit={(event) => { event.preventDefault(); save(false); }}>
    <label>{t("name")}<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
    <label>{t("thickness")} ({unit})<input required inputMode="decimal" value={thickness} onChange={(event) => setThickness(event.target.value)} /></label>
    <label>{t("material")}<select value={materialId} onChange={(event) => setMaterial(event.target.value)}>
      <option value="">{t("noMaterial")}</option>
      {model.materials.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    {invalid && <p role="alert">{t("invalid")}</p>}
    <div className="aks-surface-actions">
      <button className={button} type="submit">{section ? t("save") : t("newSection")}</button>
      {section && <button className={button} type="button" onClick={() => save(true)}>{t("duplicate")}</button>}
      {section && <button className={button} type="button" onClick={() => { if (onCommand({ type: "delete-surface-section", id: section.id })) onSelect(""); }}>{t("remove")}</button>}
    </div>
  </form>;
}

export function SurfaceModeler({ model, surface, cplane, selection, tolerance, unit, onCommand, registerPicker, picking }: {
  model: StructuralModel; surface?: PlanarStructuralSurface; cplane?: ConstructionPlane; selection: readonly string[];
  tolerance: number; unit: Unit; onCommand: Command;
  registerPicker?: RegisterSurfacePicker; picking?: boolean;
}) {
  const { locale } = useI18n();
  const t = surfaceCopy(locale);
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className="aks-surface-controls">
    <button type="button" className={button} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
      {surface ? t("inspect") : t("add")}
    </button>
    {open && <div id={id}>
      <SurfaceForm key={JSON.stringify([surface, unit])} model={model} surface={surface} cplane={cplane} tolerance={tolerance}
        unit={unit} selection={selection} t={t} onCommand={onCommand} close={() => setOpen(false)} registerPicker={registerPicker} picking={picking} />
    </div>}
  </div>;
}

function SurfaceForm({ model, surface, cplane, selection, tolerance, unit, t, onCommand, close, registerPicker, picking }: {
  model: StructuralModel; surface?: PlanarStructuralSurface; cplane?: ConstructionPlane; selection: readonly string[];
  tolerance: number; unit: Unit; t: Copy; onCommand: Command; close: () => void;
  registerPicker?: RegisterSurfacePicker; picking?: boolean;
}) {
  const [mode, setMode] = useState<"rectangular" | "polygon" | "nodes" | "members">(surface ? "polygon" : "rectangular");
  const [label, setLabel] = useState(surface?.label ?? "");
  const [preset, setPreset] = useState<keyof typeof presets>("solid");
  const [physicalKind, setKind] = useState<SurfaceKind>(surface?.physicalKind ?? "slab");
  const [behavior, setBehavior] = useState<SurfaceBehavior>(surface?.behavior ?? "plate");
  const [reference, setReference] = useState<SurfaceReference["kind"]>(surface?.reference.kind ?? "middle");
  const [customOffset, setCustomOffset] = useState(surface?.reference.kind === "custom"
    ? String(surface.reference.offsetM / toSI("length", 1, unit)) : "0");
  const [sectionId, setSectionId] = useState(surface?.sectionId ?? "");
  const [boundaryText, setBoundaryText] = useState(surface ? coordinateText(surface.outer, unit) : "");
  const [error, setError] = useState<"invalid" | "dependency">();
  const frame = surface?.frame ?? (cplane && makeSurfaceFrame(cplane.origin, cplane.u, cplane.normal)) ?? emptyFrame;
  let outer: readonly Point2[] = coordinates(boundaryText, unit);
  let drawnFrame = frame;
  if (mode === "rectangular" && outer.length === 2) {
    const [[u, v], [x, y]] = outer;
    outer = [[u, v], [x, v], [x, y], [u, y]];
  } else if (mode === "rectangular") outer = [];
  if (mode === "nodes" || mode === "members") {
    const nodes = new Map(model.nodes.map((node) => [node.id, node]));
    const source = mode === "members" ? closedMemberBoundary(model, selection)
      : selection.flatMap((id) => nodes.get(id)?.position ? [nodes.get(id)!.position] : []);
    const projected = source && projectSurfaceLoops(source, [], tolerance, frame);
    outer = projected?.outer ?? [];
    drawnFrame = projected?.frame ?? frame;
  }
  const offset = scalar(customOffset, unit);
  const draft: PlanarStructuralSurface = {
    ...surface, id: surface?.id ?? "surface-preview", label, provenance: surface?.provenance ?? userProvenance, type: "planar",
    physicalKind, behavior, frame: drawnFrame, outer: orientSurfaceLoop(outer, true), sectionId: sectionId || undefined,
    reference: reference === "custom" ? { kind: "custom", offsetM: offset ?? NaN } : { kind: reference },
    openings: surface?.openings ?? [], boundaries: surface?.boundaries ?? [], connections: surface?.connections ?? [],
    confirmation: surface?.confirmation ?? "confirmed",
  };
  const evaluated = evaluateSurfaceGeometry(draft, tolerance);
  useEffect(() => () => registerPicker?.(null), [registerPicker]);
  function startPicking() {
    if (picking) { registerPicker?.(null); return; }
    setBoundaryText("");
    let count = 0;
    registerPicker?.((position) => {
      const [x, y] = surfaceToLocal(frame, position);
      const row = coordinateText([[x, y]], unit);
      setBoundaryText((previous) => previous ? previous + "\n" + row : row);
      if (++count === 2 && mode === "rectangular") registerPicker(null);
    });
  }
  function submit(confirm: boolean, duplicate = false) {
    if (!label.trim() || evaluated.issues.length || (confirm && behavior === "unspecified")
      || (draft.reference.kind === "custom" && !Number.isFinite(draft.reference.offsetM))) { setError("invalid"); return; }
    const id = surface && !duplicate ? surface.id : crypto.randomUUID();
    const value: PlanarStructuralSurface = { ...draft, id, confirmation: confirm ? "confirmed" : "proposed",
      ...(duplicate && { provenance: userProvenance, metadata: undefined, connections: [], boundaries: [],
        openings: draft.openings.map((opening) => ({ ...opening, id: crypto.randomUUID(), provenance: userProvenance })) }) };
    if (onCommand({ type: surface && !duplicate ? "update-surface" : "create-surface", surface: value })) close();
    else setError("dependency");
  }
  const proposed = surface?.confirmation === "proposed";
  return <form className="aks-surface-form" onSubmit={(event) => { event.preventDefault(); submit(!proposed); }}>
    <label>{t("name")}<input required value={label} onChange={(event) => setLabel(event.target.value)} /></label>
    {!surface && <label>{t("preset")}<select value={preset} onChange={(event) => {
      const next = event.target.value as typeof preset;
      setPreset(next);
      setKind(presets[next][0]);
      setBehavior(presets[next][1]);
    }}>
      {(Object.keys(presets) as (keyof typeof presets)[]).map((key) => <option key={key} value={key}>{t(key)}</option>)}
    </select></label>}
    {!surface && <label>{t("shape")}<select value={mode} onChange={(event) => { registerPicker?.(null); setMode(event.target.value as typeof mode); }}>
      {(["rectangular", "polygon", "nodes", "members"] as const).map((key) => <option key={key} value={key}>{t(key)}</option>)}
    </select></label>}
    {(mode === "rectangular" || mode === "polygon") && <label>{t("localPoints")} ({unit})
      <textarea rows={4} required value={boundaryText} onChange={(event) => setBoundaryText(event.target.value)} placeholder={"0; 0\n6; 4"} />
    </label>}
    {!surface && registerPicker && (mode === "rectangular" || mode === "polygon") && <>
      <button className={button} type="button" aria-pressed={picking ?? false} onClick={startPicking}>{t(picking ? "finish" : "pick")}</button>
      {picking && <p role="status">{t("pickPrompt")}</p>}
    </>}
    {(mode === "nodes" || mode === "members") && <output>{selection.length} · {t(mode)}</output>}
    {outer.length >= 3 && <Preview value={draft} label={t("preview")} />}
    <label>{t("surfaceType")}<select value={physicalKind} onChange={(event) => setKind(event.target.value as SurfaceKind)}>
      {surfaceKinds.map((key) => <option key={key} value={key}>{t(key)}</option>)}
    </select></label>
    <label>{t("behavior")}<select value={behavior} onChange={(event) => setBehavior(event.target.value as SurfaceBehavior)}>
      {behaviors.map((key) => <option key={key} value={key}>{t(key)}</option>)}
    </select></label>
    <label>{t("plane")}<select value={reference} onChange={(event) => setReference(event.target.value as typeof reference)}>
      {referenceKinds.map((key) => <option key={key} value={key}>{t(key)}</option>)}
    </select></label>
    {reference === "custom" && <label>{t("customOffset")} ({unit})<input required value={customOffset} inputMode="decimal"
      onChange={(event) => setCustomOffset(event.target.value)} /></label>}
    <label>{t("assign")}<select name="surfaceSection" aria-label={t("assign")} value={sectionId} onChange={(event) => setSectionId(event.target.value)}>
      <option value="">{t("noSection")}</option>
      {model.surfaceSections?.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    {error && <p role="alert">{t(error)}</p>}
    <div className="aks-surface-actions">
      <button className={button} type="submit">{proposed ? t("draft") : t("save")}</button>
      {proposed && <button className={button} type="button" onClick={() => submit(true)}>{t("confirm")}</button>}
      {surface && <button className={button} type="button" onClick={() => submit(!proposed, true)}>{t("duplicate")}</button>}
      <button className={button} type="button" onClick={close}>{t("cancel")}</button>
    </div>
  </form>;
}

export function SurfaceInspector({ model, surface, tolerance, unit, onCommand, onFit }: {
  model: StructuralModel; surface: PlanarStructuralSurface; tolerance: number; unit: Unit; onCommand: Command; onFit: (id: string) => void;
}) {
  const { locale, format } = useI18n();
  const t = surfaceCopy(locale);
  const [angle, setAngle] = useState("0");
  const [flip, setFlip] = useState(false);
  const [translation, setTranslation] = useState("0; 0; 0");
  const [physicalRotation, setPhysicalRotation] = useState("0");
  const [transformError, setTransformError] = useState(false);
  const evaluation = evaluateSurfaceCapabilities(surface, model, tolerance);
  const { geometry: { properties }, section } = evaluation;
  const number = (value: number) => format.number(value, { maximumFractionDigits: 6 });
  const vector = (values: Vector) => values.map(number).join(" · ");
  const measure = (value: number | undefined, unit: string) => value === undefined ? t("missing") : number(value) + " " + unit;
  const update = (value: Partial<PlanarStructuralSurface>) => onCommand({ type: "update-surface", surface: { ...surface, ...value } });
  return <div className="aks-surface-controls">
    <p className="aks-project-meta">{t(surface.physicalKind)} · {t(surface.behavior)} · {t(surface.confirmation === "proposed" ? "proposed" : "confirmed")}</p>
    <dl className="aks-project-facts">
      <dt>{t("plane")}</dt><dd>{t(surface.reference.kind)}{surface.reference.kind === "custom" && ` · ${number(surface.reference.offsetM)} m`}</dd>
      <dt>{t("area")}</dt><dd>{measure(properties?.grossAreaM2, "m²")} / {measure(properties?.netAreaM2, "m²")}</dd>
      <dt>{t("exterior")}</dt><dd>{measure(properties?.exteriorPerimeterM, "m")}</dd>
      {!!properties?.interiorPerimetersM.length && <><dt>{t("interior")}</dt><dd>{properties.interiorPerimetersM.map((value) => measure(value, "m")).join(" · ")}</dd></>}
      <dt>{t("origin")}</dt><dd>{vector(surface.frame.origin)} m / {vector(surface.frame.z)}</dd>
      {properties && <><dt>{t("centroid")}</dt><dd>{vector(properties.centroid)} m</dd>
        <dt>{t("dimensions")}</dt><dd>{properties.dimensionsM.map(number).join(" × ")} m</dd>
        <dt>{t("inclination")}</dt><dd>{number(properties.inclinationRad * 180 / Math.PI)}°</dd></>}
      <dt>{t("thickness")}</dt><dd>{measure(model.surfaceSections?.find(({ id }) => id === surface.sectionId)?.thicknessM, "m")}</dd>
      <dt>{t("material")}</dt><dd>{section.material?.label ?? t("noMaterial")}</dd>
      <dt>{t("volume")}</dt><dd>{measure(section.volumeM3, "m³")}</dd>
      <dt>{t("mass")}</dt><dd>{measure(section.massKg, "kg")}</dd>
      <dt>{t("massArea")}</dt><dd>{measure(section.massPerAreaKgM2, "kg/m²")}</dd>
      {surface.behavior !== "membrane" && <><dt>{t("stiffness")}</dt><dd>{measure(section.bendingRigidityNm, "N·m")}</dd></>}
    </dl>
    <button type="button" className={button} onClick={() => onFit(surface.id)}>{t("fit")}</button>
    <SurfaceModeler model={model} surface={surface} tolerance={tolerance} unit={unit} selection={[]} onCommand={onCommand} />
    <details><summary>{t("axes")}</summary>
      <p className="aks-project-meta">X {vector(surface.frame.x)} · Y {vector(surface.frame.y)} · Z {vector(surface.frame.z)}</p>
      <form className="aks-surface-form" onSubmit={(event) => {
        event.preventDefault();
        const a = Number(angle.replace(",", "."));
        if (Number.isFinite(a)) onCommand({ type: "reframe-surface", id: surface.id,
          direction: rotateVectorAroundAxis(surface.frame.x, surface.frame.z, a * Math.PI / 180), flipNormal: flip });
      }}>
        <label>{t("angle")}<input value={angle} inputMode="decimal" onChange={(event) => setAngle(event.target.value)} /></label>
        <label className="aks-surface-check"><input type="checkbox" checked={flip} onChange={(event) => setFlip(event.target.checked)} />{t("flip")}</label>
        <button className={button}>{t("save")}</button>
      </form>
    </details>
    <details><summary>{t("transformation")}</summary>
      <form className="aks-surface-form" onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseNumericInput(translation, unit);
        const a = Number(physicalRotation.replace(",", ".")) * Math.PI / 180;
        if (!parsed.ok || parsed.kind !== "point" || parsed.dimensions !== 3 || !Number.isFinite(a)) { setTransformError(true); return; }
        const frame = makeSurfaceFrame(add(surface.frame.origin, parsed.valuesM),
          rotateVectorAroundAxis(surface.frame.x, surface.frame.z, a), surface.frame.z);
        setTransformError(!frame || !update({ frame }));
      }}>
        <label>{t("globalTranslation")} ({unit})<input value={translation} onChange={(event) => setTranslation(event.target.value)} /></label>
        <label>{t("rotate")}<input inputMode="decimal" value={physicalRotation} onChange={(event) => setPhysicalRotation(event.target.value)} /></label>
        {transformError && <p role="alert">{t("dependency")}</p>}
        <button className={button}>{t("save")}</button>
      </form>
    </details>
    <details><summary>{t("openings")} ({surface.openings.length})</summary>
      {surface.openings.map((opening) => <OpeningEditor key={JSON.stringify([opening, unit])} t={t} unit={unit} text={coordinateText(opening.loop, unit)}
        onSave={(loop, duplicate) => update({ openings: duplicate ? [...surface.openings, { ...opening, id: crypto.randomUUID(),
          provenance: userProvenance, loop }] : surface.openings.map((item) => item.id === opening.id ? { ...opening, loop } : item) })}
        onRemove={() => update({ openings: surface.openings.filter(({ id }) => id !== opening.id) })} />)}
      <OpeningEditor t={t} unit={unit} onSave={(loop) => update({ openings: [...surface.openings, {
        id: crypto.randomUUID(), label: t("openings") + " " + (surface.openings.length + 1),
        kind: "through", confirmation: "confirmed", provenance: userProvenance, loop,
      }] })} />
    </details>
    <SurfaceInterfaces model={model} surface={surface} tolerance={tolerance} unit={unit} t={t} update={update} />
    <button type="button" className={button} onClick={() => onCommand({ type: "delete-surface", id: surface.id })}>
      {t(surface.confirmation === "proposed" ? "reject" : "remove")}
    </button>
  </div>;
}

function OpeningEditor({ text = "", t, unit, onSave, onRemove }: {
  text?: string; t: Copy; unit: Unit; onSave: (loop: readonly Point2[], duplicate: boolean) => boolean; onRemove?: () => void;
}) {
  const [value, setValue] = useState(text);
  const [angle, setAngle] = useState("0");
  const [translation, setTranslation] = useState("0; 0");
  const [error, setError] = useState(false);
  function apply(duplicate: boolean) {
    let points = coordinates(value, unit);
    if (points.length === 2) {
      const [[a, b], [x, y]] = points;
      points = [[a, b], [x, b], [x, y], [a, y]];
    }
    const delta = coordinates(translation, unit)[0];
    const a = Number(angle.replace(",", ".")) * Math.PI / 180;
    if (points.length < 3 || !delta || !Number.isFinite(a)) { setError(true); return; }
    const center = points[0];
    const c = Math.cos(a), s = Math.sin(a);
    const loop = orientSurfaceLoop(points.map(([x, y]) => [
      center[0] + c * (x - center[0]) - s * (y - center[1]) + delta[0],
      center[1] + s * (x - center[0]) + c * (y - center[1]) + delta[1],
    ]), false);
    const saved = onSave(loop, duplicate);
    setError(!saved);
    if (saved && !onRemove) setValue("");
  }
  return <form className="aks-surface-form" onSubmit={(event) => { event.preventDefault(); apply(false); }}>
    <label>{t("localPoints")} ({unit})<textarea required rows={3} value={value} onChange={(event) => setValue(event.target.value)} /></label>
    {onRemove && <>
      <label>{t("translation")} ({unit})<input value={translation} onChange={(event) => setTranslation(event.target.value)} /></label>
      <label>{t("rotate")}<input inputMode="decimal" value={angle} onChange={(event) => setAngle(event.target.value)} /></label>
    </>}
    {error && <p role="alert">{t("invalid")}</p>}
    <div className="aks-surface-actions">
      <button className={button}>{t(onRemove ? "save" : "addOpening")}</button>
      {onRemove && <button className={button} type="button" onClick={() => apply(true)}>{t("duplicate")}</button>}
      {onRemove && <button className={button} type="button" onClick={onRemove}>{t("remove")}</button>}
    </div>
  </form>;
}

function SurfaceInterfaces({ model, surface, tolerance, unit, t, update }: {
  model: StructuralModel; surface: PlanarStructuralSurface; tolerance: number; unit: Unit; t: Copy;
  update: (value: Partial<PlanarStructuralSurface>) => boolean;
}) {
  const [targetId, setTargetId] = useState("");
  const [anchor, setAnchor] = useState("");
  const [targetAnchor, setTargetAnchor] = useState("");
  const [offset, setOffset] = useState("0; 0; 0");
  const [interval, setInterval] = useState("0; 1");
  const [continuity, setContinuity] = useState<SurfaceConnection["continuity"]>("rigid");
  const [boundaryAnchor, setBoundaryAnchor] = useState("");
  const [boundaryKind, setBoundaryKind] = useState<SurfaceBoundaryCondition["kind"]>("point-support");
  const [dofs, setDofs] = useState<DofConditions>({ tz: { type: "fixed" } });
  const [error, setError] = useState<"connections" | "boundaries">();
  const [searched, setSearched] = useState(false);
  const [candidates, setCandidates] = useState<readonly SurfaceCandidate[]>([]);
  const index = surfaceModelIndex(model);
  const targetKind = index.nodes.has(targetId) ? "node" : index.members.has(targetId) ? "member" : "surface";
  function addConnection() {
    const domain = toDomain(coordinates(anchor, unit));
    const targetDomain = targetKind === "surface" ? toDomain(coordinates(targetAnchor, unit)) : undefined;
    const memberInterval = targetKind === "member" ? coordinates(interval, "m")[0] : undefined;
    const parsed = parseNumericInput(offset, unit);
    if (!domain || !targetId || !parsed.ok || parsed.kind !== "point" || parsed.dimensions !== 3 || parsed.relative
      || (targetKind === "member" && !memberInterval) || (targetKind === "surface" && !targetDomain)) { setError("connections"); return; }
    const connection: SurfaceConnection = { id: crypto.randomUUID(), label: targetId, target: { kind: targetKind, id: targetId },
      domain, targetDomain, memberInterval, eccentricityM: parsed.valuesM, continuity, provenance: userProvenance,
      frame: "global", confirmation: continuity === "rigid" ? "confirmed" : "proposed" };
    const issue = evaluateSurfaceConnection(surface, connection, index, tolerance);
    const ok = (!issue || issue === "continuity" && continuity === "contact") && update({ connections: [...surface.connections, connection] });
    setError(ok ? undefined : "connections");
  }
  function addBoundary() {
    const domain = toDomain(coordinates(boundaryAnchor, unit));
    if (!domain) { setError("boundaries"); return; }
    const boundary: SurfaceBoundaryCondition = { id: crypto.randomUUID(), label: t(boundsLabels[boundsKinds.indexOf(boundaryKind)]),
      kind: boundaryKind, domain, conditions: boundaryKind === "free-edge" ? {} : dofs, frame: "surface-local", provenance: userProvenance };
    const ok = update({ boundaries: [...surface.boundaries, boundary] });
    setError(ok ? undefined : "boundaries");
  }
  return <>
    <details><summary>{t("connections")} ({surface.connections.length})</summary>
      {surface.connections.map((item) => <div className="aks-surface-actions" key={item.id}>
        <span>{index.nodes.get(item.target.id)?.label ?? index.members.get(item.target.id)?.label ?? index.surfaces.get(item.target.id)?.label}</span>
        <button className={button} type="button" onClick={() => update({ connections: surface.connections.filter(({ id }) => id !== item.id) })}>{t("remove")}</button>
      </div>)}
      <button type="button" className={button} onClick={() => {
        setCandidates(indexSurfaceCandidates(model, tolerance)(surface));
        setSearched(true);
      }}>{t("candidates")}</button>
      {searched && <output>{t("candidates")} · {candidates.length}</output>}
      {candidates.slice(0, 30).map((candidate, i) => <div key={candidate.target.id + ":" + i} className="aks-surface-actions">
        <span>{(index.nodes.get(candidate.target.id) ?? index.members.get(candidate.target.id) ?? index.surfaces.get(candidate.target.id))?.label}
          {" · "}{t(candidate.classification)}</span>
        {candidate.classification === "potential" && candidate.domain && <button type="button" className={button} onClick={() => {
          setTargetId(candidate.target.id);
          setAnchor(coordinateText(surfaceDomainPoints(candidate.domain!), unit));
          setTargetAnchor(candidate.targetDomain ? coordinateText(surfaceDomainPoints(candidate.targetDomain), unit) : "");
          setInterval(candidate.memberInterval?.join("; ") ?? "0; 1");
          setOffset("0; 0; 0");
        }}>{t("review")}</button>}
      </div>)}
      <form className="aks-surface-form" onSubmit={(event) => { event.preventDefault(); addConnection(); }}>
        <label>{t("connectionTarget")}<select required value={targetId} onChange={(event) => setTargetId(event.target.value)}>
          <option value="">{t("missing")}</option>
          {model.nodes.map((item) => <option key={item.id} value={item.id}>{t("node")} · {item.label}</option>)}
          {model.members.map((item) => <option key={item.id} value={item.id}>{t("member")} · {item.label}</option>)}
          {model.surfaces.filter((item) => item.type === "planar" && item.id !== surface.id)
            .map((item) => <option key={item.id} value={item.id}>{t("generic")} · {item.label}</option>)}
        </select></label>
        <label>{t("anchor")} ({unit})<textarea required rows={2} value={anchor} onChange={(event) => setAnchor(event.target.value)} /></label>
        {targetId && targetKind === "surface" && <label>{t("targetDomain")} ({unit})
          <textarea required rows={2} value={targetAnchor} onChange={(event) => setTargetAnchor(event.target.value)} /></label>}
        {targetKind === "member" && <label>{t("interval")}<input value={interval} onChange={(event) => setInterval(event.target.value)} /></label>}
        <label>{t("offsetVector")} ({unit})<input required value={offset} onChange={(event) => setOffset(event.target.value)} /></label>
        <label>{t("behavior")}<select value={continuity} onChange={(event) => setContinuity(event.target.value as SurfaceConnection["continuity"])}>
          <option value="rigid">{t("rigid")}</option><option value="contact">{t("contact")}</option>
        </select></label>
        {error === "connections" && <p role="alert">{t("invalid")}</p>}
        <button type="submit" className={button}>{t("addConnection")}</button>
      </form>
    </details>
    <details><summary>{t("boundaries")} ({surface.boundaries.length})</summary>
      {surface.boundaries.map((item) => <div className="aks-surface-actions" key={item.id}>
        <span>{item.label}</span>
        <button type="button" className={button} onClick={() => update({ boundaries: surface.boundaries.filter(({ id }) => id !== item.id) })}>{t("remove")}</button>
      </div>)}
      <form className="aks-surface-form" onSubmit={(event) => { event.preventDefault(); addBoundary(); }}>
        <label>{t("boundaries")}<select value={boundaryKind} onChange={(event) => setBoundaryKind(event.target.value as SurfaceBoundaryCondition["kind"])}>
          {boundsKinds.map((kind, i) => <option key={kind} value={kind}>{t(boundsLabels[i])}</option>)}
        </select></label>
        <label>{t("anchor")} ({unit})<textarea required rows={2} value={boundaryAnchor} onChange={(event) => setBoundaryAnchor(event.target.value)} /></label>
        {boundaryKind !== "free-edge" && <fieldset><legend>{t("dofs")}</legend>
          {fields.filter((key) => surface.behavior === "plate" ? key === "tz" || key === "rx" || key === "ry"
            : surface.behavior === "membrane" ? key === "tx" || key === "ty" : true)
            .map((key) => <label key={key} className="aks-surface-check"><input type="checkbox" checked={dofs[key]?.type === "fixed"}
              onChange={(event) => setDofs({ ...dofs, [key]: { type: event.target.checked ? "fixed" : "free" } })} />{key.toUpperCase()}</label>)}
        </fieldset>}
        {error === "boundaries" && <p role="alert">{t("invalid")}</p>}
        <button type="submit" className={button}>{t("addBoundary")}</button>
      </form>
    </details>
  </>;
}
