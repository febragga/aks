"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Drawer } from "vaul";
import { Activity, Columns2, Layers3, Link2, Maximize2, Minimize2, Rows2, Unlink2 } from "lucide-react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { discrepancyCategories, type ModelDiscrepancy } from "../../../lib/aks/structural/discrepancies";
import { clampSplitRatio, defaultPane, layerKeys, useDualView, type DualPreset, type LayerKey, type PaneRole, type PaneSlot,
  type PhysicalShading } from "../state/dual-view";
import { usePresentation, type RenderStats } from "../state/presentation-store";
import { ViewerPopover } from "./viewer-popover";

const copy = {
  "pt-BR": {
    views: ["Físico", "Analítico", "Sobreposição", "Vista dividida"], layers: "Camadas", linked: "Vincular câmeras",
    horizontal: "Lado a lado", vertical: "Empilhado", divider: "Proporção dos painéis", max: "Maximizar painel", restore: "Restaurar painéis",
    pane: "Painel", active: "Ativo", role: "Representação", opacity: "Opacidade", shading: "Sombreamento", xray: "Analítico em primeiro plano (raios X)",
    priority: "Prioridade de seleção", labels: "Rótulos", lod: ["Automático", "Todos", "Nenhum"], budget: "Limite de rótulos", scale: "Escala dos símbolos",
    clip: "Corte", shared: "Compartilhado", independent: "Por painel", enabled: "Ativar plano", invert: "Inverter lado", position: "Posição (m)", normal: "Normal CAD",
    physical: ["Por material", "Por seção", "Por tipo de elemento", "Monocromático", "Aramado", "Fantasma"],
    layerNames: ["Referências e CPlane", "IFC original", "Prismas derivados", "Nós", "Barras", "Eixos locais", "Offsets e vão livre", "Apoios", "Liberações", "Cargas", "Identificadores", "Seleção", "Prévias", "Discrepâncias"],
    discrepancy: "Discrepâncias", render: "Diagnóstico gráfico", select: "Selecionar", fit: "Enquadrar", isolate: "Isolar", restoreIsolation: "Mostrar contexto",
    filters: ["Todos", "Divergência demonstrada", "Ausência de vínculo ou dado", "Não avaliado", "Observação"], none: "Nenhuma ocorrência neste filtro.", more: "Mostrar mais",
    types: ["Físico sem vínculo analítico", "Analítico sem vínculo IFC", "Comparação de materiais", "Comparação de seções", "Orientação do eixo", "Offset de extremidade", "Vão livre indisponível", "Desvio de eixo", "Referência IFC indisponível"],
    metrics: ["CPU por quadro", "Chamadas de desenho", "Triângulos", "Geometrias", "Texturas"],
  },
  en: {
    views: ["Physical", "Analytical", "Overlay", "Split View"], layers: "Layers", linked: "Link cameras",
    horizontal: "Side by side", vertical: "Stacked", divider: "Pane ratio", max: "Maximize pane", restore: "Restore panes",
    pane: "Pane", active: "Active", role: "Representation", opacity: "Opacity", shading: "Shading", xray: "Analytical on top (X-ray)",
    priority: "Pick priority", labels: "Labels", lod: ["Auto", "All", "None"], budget: "Label budget", scale: "Symbol scale",
    clip: "Clipping", shared: "Shared", independent: "Per pane", enabled: "Enable plane", invert: "Invert side", position: "Position (m)", normal: "CAD normal",
    physical: ["By material", "By section", "By element type", "Monochrome", "Wireframe", "Ghosted"],
    layerNames: ["References and CPlane", "Original IFC", "Derived prisms", "Nodes", "Members", "Local axes", "Offsets and clear span", "Supports", "Releases", "Loads", "Identifiers", "Selection", "Previews", "Discrepancies"],
    discrepancy: "Discrepancies", render: "Rendering diagnostics", select: "Select", fit: "Fit", isolate: "Isolate", restoreIsolation: "Show context",
    filters: ["All", "Proven divergence", "Missing link or data", "Not evaluated", "Observation"], none: "No findings match this filter.", more: "Show more",
    types: ["Physical without analytical link", "Analytical without IFC link", "Material comparison", "Section comparison", "Axis orientation", "End offset", "Clear span unavailable", "Axis deviation", "IFC reference unavailable"],
    metrics: ["Frame CPU time", "Draw calls", "Triangles", "Geometries", "Textures"],
  },
  fr: {
    views: ["Physique", "Analytique", "Superposition", "Vue divisée"], layers: "Calques", linked: "Lier les caméras",
    horizontal: "Côte à côte", vertical: "Empilé", divider: "Proportion des vues", max: "Agrandir la vue", restore: "Rétablir les vues",
    pane: "Vue", active: "Active", role: "Représentation", opacity: "Opacité", shading: "Ombrage", xray: "Analytique au premier plan (rayons X)",
    priority: "Priorité de sélection", labels: "Étiquettes", lod: ["Auto", "Toutes", "Aucune"], budget: "Limite d’étiquettes", scale: "Échelle des symboles",
    clip: "Coupe", shared: "Partagée", independent: "Par vue", enabled: "Activer le plan", invert: "Inverser le côté", position: "Position (m)", normal: "Normale CAO",
    physical: ["Par matériau", "Par section", "Par type d’élément", "Monochrome", "Filaire", "Fantôme"],
    layerNames: ["Références et plan CAO", "IFC original", "Prismes dérivés", "Nœuds", "Barres", "Axes locaux", "Décalages et portée libre", "Appuis", "Relâchements", "Charges", "Identifiants", "Sélection", "Aperçus", "Écarts"],
    discrepancy: "Écarts", render: "Diagnostic du rendu", select: "Sélectionner", fit: "Cadrer", isolate: "Isoler", restoreIsolation: "Afficher le contexte",
    filters: ["Tous", "Écart démontré", "Lien ou donnée manquante", "Non évalué", "Observation"], none: "Aucune occurrence pour ce filtre.", more: "Afficher plus",
    types: ["Physique sans lien analytique", "Analytique sans lien IFC", "Comparaison des matériaux", "Comparaison des sections", "Orientation de l’axe", "Décalage d’extrémité", "Portée libre indisponible", "Écart d’axe", "Référence IFC indisponible"],
    metrics: ["Temps CPU par image", "Appels de rendu", "Triangles", "Géométries", "Textures"],
  },
};
const presets = ["physical", "analytical", "overlay", "split"] as const;
const modes = ["by-material", "by-section", "by-element-type", "monochrome", "wireframe", "ghosted"] as const;
const labelModes = ["auto", "all", "none"] as const;
const filters = ["all", "proven-divergence", "absence", "not-evaluated", "observation"] as const;

function LayerSettings({ slot }: { slot: PaneSlot }) {
  const { locale } = useI18n();
  const t = copy[locale];
  const pane = useDualView((state) => state.panes[slot]);
  const patchPane = useDualView((state) => state.patchPane);
  const layerName = (key: LayerKey) => t.layerNames[layerKeys.indexOf(key)];
  const clipping = pane.clipping;
  return <div className="aks-dual-fields">
    <div className="aks-dual-checks">{layerKeys.map((key) => <label key={key}>
      <input type="checkbox" checked={pane.layers[key]} onChange={(event) => patchPane(slot, { layers: { ...pane.layers, [key]: event.target.checked } })} />
      {layerName(key)}
    </label>)}</div>
    {(pane.role === "physical" || pane.role === "overlay") && <>
      <label>{t.shading}<select value={pane.shading} onChange={(event) => patchPane(slot, { shading: event.target.value as PhysicalShading })}>
        {modes.map((mode, i) => <option key={mode} value={mode}>{t.physical[i]}</option>)}
      </select></label>
      {([ ["prismOpacity", "prisms"], ["ifcOpacity", "ifc"] ] as const).map(([key, layer]) => <label key={key}>
        {t.opacity} · {layerName(layer)} ({Math.round(pane[key] * 100)}%)
        <input type="range" min={.05} max={1} step={.05} value={pane[key]} onChange={(event) => patchPane(slot, { [key]: event.target.valueAsNumber })} />
      </label>)}
    </>}
    {pane.role !== "physical" && <>
      <label>{t.opacity} · {t.views[1]} ({Math.round(pane.analyticalOpacity * 100)}%)
        <input type="range" min={.1} max={1} step={.05} value={pane.analyticalOpacity} onChange={(event) => patchPane(slot, { analyticalOpacity: event.target.valueAsNumber })} />
      </label>
      <label>{t.scale}<input type="number" min={.25} max={4} step={.25} value={pane.graphicsScale}
        onChange={(event) => patchPane(slot, { graphicsScale: Math.max(.25, Math.min(4, event.target.valueAsNumber || 1)) })} /></label>
      <label>{t.labels}<select aria-label={t.labels} value={pane.labels} onChange={(event) => patchPane(slot, { labels: event.target.value as typeof pane.labels })}>
        {labelModes.map((mode, i) => <option key={mode} value={mode}>{t.lod[i]}</option>)}
      </select></label>
      {pane.labels === "auto" && <label>{t.budget}<input type="number" min={10} max={200} value={pane.labelBudget}
        onChange={(event) => patchPane(slot, { labelBudget: Math.max(10, Math.min(200, event.target.valueAsNumber || 10)) })} /></label>}
    </>}
    {pane.role === "overlay" && <>
      <label><input type="checkbox" checked={pane.xray} onChange={(event) => patchPane(slot, { xray: event.target.checked })} />{t.xray}</label>
      <label>{t.priority}<select value={pane.pickPriority} onChange={(event) => patchPane(slot, { pickPriority: event.target.value as typeof pane.pickPriority })}>
        <option value="analytical">{t.views[1]}</option><option value="physical">{t.views[0]}</option>
      </select></label>
    </>}
    <label>{t.clip}<select aria-label={t.clip} value={clipping.mode} onChange={(event) => patchPane(slot, { clipping: { ...clipping, mode: event.target.value as typeof clipping.mode } })}>
      <option value="shared">{t.shared}</option><option value="independent">{t.independent}</option>
    </select></label>
    {clipping.mode === "independent" && <>
      <label><input type="checkbox" checked={clipping.enabled} onChange={(event) => patchPane(slot, { clipping: { ...clipping, enabled: event.target.checked } })} />{t.enabled}</label>
      <label>{t.position}<input type="number" step="any" value={clipping.position}
        onChange={(event) => patchPane(slot, { clipping: { ...clipping, position: event.target.valueAsNumber || 0 } })} /></label>
      <div className="aks-dual-normal">{clipping.normal.map((value, index) => <label key={index}>{t.normal} {"XYZ"[index]}
        <input type="number" step="any" value={value} onChange={(event) => {
          const normal = [...clipping.normal] as [number, number, number];
          normal[index] = event.target.valueAsNumber || 0;
          patchPane(slot, { clipping: { ...clipping, normal } });
        }} /></label>)}</div>
      <label><input type="checkbox" checked={clipping.inverted} onChange={(event) => patchPane(slot, { clipping: { ...clipping, inverted: event.target.checked } })} />{t.invert}</label>
    </>}
  </div>;
}

function RenderDiagnostics() {
  const { locale } = useI18n();
  const t = copy[locale];
  const [stats, setStats] = useState<RenderStats>();
  useEffect(() => {
    const sample = () => setStats(usePresentation.getState().access?.stats());
    sample();
    const interval = window.setInterval(sample, 500);
    return () => window.clearInterval(interval);
  }, []);
  const values = [stats?.cpuMs?.toFixed(2), stats?.draws, stats?.triangles, stats?.geometries, stats?.textures];
  return <dl className="aks-dual-metrics">{t.metrics.map((name, index) => <div key={name}><dt>{name}</dt><dd>{values[index] ?? "—"}{index === 0 && values[0] !== undefined ? " ms" : ""}</dd></div>)}</dl>;
}

export function DualViewToolbar({ preset, onPreset, physical, analytical, requestDiscrepancies, discrepancies, onDiscrepancy,
  mobile, inspector, inspectorLabel, closeLabel }: {
  preset: DualPreset;
  onPreset: (preset: DualPreset) => void;
  physical: string;
  analytical: string;
  mobile: boolean;
  inspector: ReactNode;
  inspectorLabel: string;
  closeLabel: string;
  requestDiscrepancies: (open: boolean) => void;
  discrepancies: readonly ModelDiscrepancy[];
  onDiscrepancy: (item: ModelDiscrepancy, action: "select" | "fit" | "isolate") => void;
}) {
  const { locale } = useI18n();
  const t = copy[locale];
  const active = usePresentation((state) => state.active);
  const slot = preset === "split" && active === 1 ? 1 : 0;
  const orientation = useDualView((state) => state.orientation);
  const linked = useDualView((state) => state.linked);
  const isolated = useDualView((state) => state.isolated);
  const [filter, setFilter] = useState<typeof filters[number]>("all");
  const [limit, setLimit] = useState(40);
  const filtered = filter === "all" ? discrepancies : discrepancies.filter((item) => item.status === filter);
  const names = [physical, analytical, ...t.views.slice(2)];
  const [sheet, setSheet] = useState<"layers" | "discrepancies" | "inspector" | null>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  function showSheet(tab: typeof sheet) {
    setSheet(tab);
    requestDiscrepancies(tab === "discrepancies");
  }
  const findings = <div className="aks-dual-fields">
    <label>{t.discrepancy}<select aria-label={t.discrepancy} value={filter}
      onChange={(event) => { setFilter(event.target.value as typeof filter); setLimit(40); }}>
      {filters.map((item, index) => <option key={item} value={item}>{t.filters[index]}</option>)}
    </select></label>
    {isolated && <button className="gg-btn gg-btn--ghost" type="button" onClick={() => useDualView.setState({ isolated: false })}>{t.restoreIsolation}</button>}
    {filtered.length === 0 && <p>{t.none}</p>}
    <ul className="aks-discrepancies">{filtered.slice(0, limit).map((item) => <li key={item.id}>
      <strong>{t.types[discrepancyCategories.indexOf(item.category)]}</strong>
      <small title={item.analyticalId}>{t.filters[filters.indexOf(item.status)]} · {item.analyticalLabel ?? item.provenance?.className} {item.provenance && `#${item.provenance.expressId}`}</small>
      {item.value !== undefined && <small>{item.value.toLocaleString(locale, { maximumSignificantDigits: 5 })} {item.unit} · ±{item.tolerance} {item.unit}</small>}
      {item.evidence.length > 0 && <small>{item.evidence.join(" · ")}</small>}
      <div><button type="button" onClick={() => onDiscrepancy(item, "select")}>{t.select}</button>
        <button type="button" onClick={() => onDiscrepancy(item, "fit")}>{t.fit}</button>
        <button type="button" onClick={() => onDiscrepancy(item, "isolate")}>{t.isolate}</button></div>
    </li>)}</ul>
    {filtered.length > limit && <button className="gg-btn gg-btn--ghost" type="button" onClick={() => setLimit(limit + 40)}>{t.more}</button>}
  </div>;
  return <>
    <div className="aks-view-switch" role="group" aria-label={t.role}>
      {presets.map((item, index) => <button className="gg-btn gg-btn--ghost" type="button" key={item}
        aria-pressed={preset === item} onClick={() => onPreset(item)}>{names[index]}</button>)}
    </div>
    {preset === "split" && <div className="aks-dual-direction" role="group" aria-label={t.divider}>
      <button className="gg-btn gg-btn--ghost" type="button" aria-label={t.horizontal} title={t.horizontal} aria-pressed={orientation === "horizontal"}
        onClick={() => useDualView.setState({ orientation: "horizontal" })}><Columns2 size={16} aria-hidden /></button>
      <button className="gg-btn gg-btn--ghost" type="button" aria-label={t.vertical} title={t.vertical} aria-pressed={orientation === "vertical"}
        onClick={() => useDualView.setState({ orientation: "vertical" })}><Rows2 size={16} aria-hidden /></button>
      <button className="gg-btn gg-btn--ghost" type="button" aria-label={t.linked} title={t.linked} aria-pressed={linked}
        onClick={() => useDualView.setState({ linked: !linked })}>{linked ? <Link2 size={16} aria-hidden /> : <Unlink2 size={16} aria-hidden />}</button>
    </div>}
    {mobile ? <Drawer.Root open={sheet !== null} onOpenChange={(open) => showSheet(open ? "layers" : null)}>
      <Drawer.Trigger className="gg-btn gg-btn--elevated gg-v05-trigger" ref={sheetTrigger}>
        <Layers3 size={16} aria-hidden /><span>{t.layers}</span>
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="gg-vaul-overlay" />
        <Drawer.Content className="gg-bottom-sheet aks-dual-sheet" aria-describedby={undefined}
          onCloseAutoFocus={(event) => { event.preventDefault(); sheetTrigger.current?.focus(); }}>
          <Drawer.Title className="visually-hidden">{t.role}</Drawer.Title>
          <div className="gg-vaul-handle-wrap"><Drawer.Handle className="gg-vaul-handle" /></div>
          <Tabs.Root value={sheet} onValueChange={(value) => showSheet(value as typeof sheet)} className="aks-dual-sheet-tabs">
            <div className="gg-bottom-sheet__bar">
              <Tabs.List className="gg-tabs" aria-label={t.role}>
                <Tabs.Tab value="layers" className="gg-tab">{t.layers}</Tabs.Tab>
                <Tabs.Tab value="discrepancies" className="gg-tab">{t.discrepancy}</Tabs.Tab>
                <Tabs.Tab value="inspector" className="gg-tab">{inspectorLabel}</Tabs.Tab>
              </Tabs.List>
              <Drawer.Close className="gg-btn gg-btn--ghost" aria-label={closeLabel}>×</Drawer.Close>
            </div>
            <Tabs.Panel value="layers" className="aks-dual-sheet-body" data-vaul-no-drag><LayerSettings slot={slot} /></Tabs.Panel>
            <Tabs.Panel value="discrepancies" className="aks-dual-sheet-body" data-vaul-no-drag>{findings}</Tabs.Panel>
            <Tabs.Panel value="inspector" className="aks-dual-sheet-body" data-vaul-no-drag>{inspector}</Tabs.Panel>
          </Tabs.Root>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root> : <>
      <ViewerPopover label={t.layers} title={`${t.layers} · ${t.pane} ${slot + 1}`} icon={<Layers3 size={16} aria-hidden />} popupClassName="aks-dual-popover">
        <LayerSettings slot={slot} />
      </ViewerPopover>
      <ViewerPopover label={t.discrepancy} popupClassName="aks-dual-popover" onOpenChange={requestDiscrepancies} badge={discrepancies.length || undefined}>
        {findings}
      </ViewerPopover>
    </>}
    <ViewerPopover label={t.render} icon={<Activity size={16} aria-hidden />}><RenderDiagnostics /></ViewerPopover>
  </>;
}

export function SplitPaneChrome({ compact, hasIfc }: { compact: boolean; hasIfc: boolean }) {
  const { locale } = useI18n();
  const t = copy[locale];
  const active = usePresentation((state) => state.active);
  const maximized = usePresentation((state) => state.maximized);
  const projections = usePresentation((state) => state.projections);
  const panes = useDualView((state) => state.panes);
  const orientation = useDualView((state) => state.orientation);
  const ratio = useDualView((state) => state.splitRatio);
  const vertical = orientation === "vertical";
  const setRatio = (value: number) => useDualView.setState({ splitRatio: clampSplitRatio(value) });
  const adjust = (event: KeyboardEvent) => {
    const back = vertical ? "ArrowUp" : "ArrowLeft", forward = vertical ? "ArrowDown" : "ArrowRight";
    const value = event.key === back ? ratio - .05 : event.key === forward ? ratio + .05
      : event.key === "Home" ? .25 : event.key === "End" ? .75 : event.key === "Enter" ? .5 : undefined;
    if (value === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    setRatio(value);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (rect) setRatio(vertical ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width);
  };
  return <div className="aks-pane-chrome" data-orientation={orientation} data-maximized={maximized !== null || undefined}>
    {([0, 1] as const).map((slot) => {
      const visible = maximized === null || maximized === slot;
      const offset = maximized !== null ? 0 : slot === 0 ? 0 : ratio * 100;
      const extent = maximized !== null ? 100 : (slot === 0 ? ratio : 1 - ratio) * 100;
      return <div className="aks-pane-outline" key={slot} hidden={!visible} data-active={active === slot || undefined}
        style={vertical ? { top: `${offset}%`, height: `${extent}%` } : { left: `${offset}%`, width: `${extent}%` }}>
        <div className="aks-pane-bar">
          {(compact ? [0, 1] as const : [slot]).map((target) => <button type="button" key={target} aria-pressed={active === target}
            onDoubleClick={!compact ? usePresentation.getState().toggleMaximize : undefined}
            onClick={() => usePresentation.getState().setActive(target)}>{t.pane} {target + 1}{!compact && active === target ? ` · ${t.active}` : ""}</button>)}
          <select aria-label={`${t.role} · ${t.pane} ${slot + 1}`} value={panes[slot].role} onChange={(event) => {
            usePresentation.getState().setActive(slot);
            const pane = defaultPane(event.target.value as PaneRole);
            useDualView.getState().patchPane(slot, { ...pane, layers: { ...pane.layers, prisms: !hasIfc && pane.layers.prisms } });
          }}>{presets.slice(0, 3).map((role, index) => <option key={role} value={role}>{t.views[index]}</option>)}</select>
          <span>{projections[slot] === "perspective" ? "PERSP" : "ORTHO"}</span>
          {!compact && <button type="button" aria-label={maximized === null ? t.max : t.restore} title={maximized === null ? t.max : t.restore}
            onClick={() => { usePresentation.getState().setActive(slot); usePresentation.getState().toggleMaximize(); }}>
            {maximized === null ? <Maximize2 size={14} aria-hidden /> : <Minimize2 size={14} aria-hidden />}</button>}
        </div>
      </div>;
    })}
    {maximized === null && !compact && <div className="aks-pane-divider" role="separator" tabIndex={0} aria-label={t.divider}
      aria-orientation={vertical ? "horizontal" : "vertical"} aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(ratio * 100)}
      style={vertical ? { top: `${ratio * 100}%` } : { left: `${ratio * 100}%` }} onKeyDown={adjust}
      onPointerDown={(event) => { if (event.button === 0) { event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus(); } }}
      onPointerMove={drag} onDoubleClick={() => setRatio(.5)} />}
  </div>;
}
