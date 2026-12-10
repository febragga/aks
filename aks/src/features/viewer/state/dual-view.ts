import { create } from "zustand";

export type PaneSlot = 0 | 1;
export type PaneRole = "physical" | "analytical" | "overlay";
export type DualPreset = PaneRole | "split";
export type PhysicalShading = "by-material" | "by-section" | "by-element-type" | "monochrome" | "wireframe" | "ghosted";
export type LabelMode = "auto" | "all" | "none";
const roles = ["physical", "analytical", "overlay"] as const;
const presets = [...roles, "split"] as const;
const shadingModes = ["by-material", "by-section", "by-element-type", "monochrome", "wireframe", "ghosted"] as const;
const labelModes = ["auto", "all", "none"] as const;
export const layerKeys = ["reference", "ifc", "prisms", "nodes", "members", "axes", "offsets", "supports", "releases", "loads", "labels", "selection", "previews", "discrepancies"] as const;
export type LayerKey = typeof layerKeys[number];
export const layerIndex = Object.fromEntries(layerKeys.map((key, index) => [key, index + 1])) as Record<LayerKey, number>;
export const reservedLayers = { validation: 20, results: 21, fem: 22, mep: 23 } as const;

export interface PaneClipping {
  mode: "shared" | "independent";
  enabled: boolean;
  normal: readonly [number, number, number];
  position: number;
  inverted: boolean;
}

export interface DualPane {
  role: PaneRole;
  layers: Record<LayerKey, boolean>;
  shading: PhysicalShading;
  prismOpacity: number;
  ifcOpacity: number;
  analyticalOpacity: number;
  xray: boolean;
  pickPriority: "analytical" | "physical";
  labels: LabelMode;
  labelBudget: number;
  graphicsScale: number;
  clipping: PaneClipping;
}

const physical = new Set<LayerKey>(["ifc", "prisms"]);
const common = new Set<LayerKey>(["reference", "selection", "discrepancies"]);
export function defaultPane(role: PaneRole): DualPane {
  return {
    role, layers: Object.fromEntries(layerKeys.map((key) => [key, common.has(key) || role === "overlay" || (role === "physical") === physical.has(key)])) as DualPane["layers"],
    shading: "by-material", prismOpacity: role === "overlay" ? .28 : 1, ifcOpacity: role === "overlay" ? .20 : 1,
    analyticalOpacity: 1, xray: role === "overlay", pickPriority: "analytical", labels: "auto", labelBudget: 40, graphicsScale: 1,
    clipping: { mode: "shared", enabled: false, normal: [1, 0, 0], position: 0, inverted: false },
  };
}

export function clampSplitRatio(ratio: number) {
  return Number.isFinite(ratio) ? Math.max(.25, Math.min(.75, ratio)) : .5;
}

interface DualWorkspace {
  preset: DualPreset;
  panes: readonly [DualPane, DualPane];
  orientation: "horizontal" | "vertical";
  splitRatio: number;
  linked: boolean;
  isolated: boolean;
  setPreset: (preset: DualPreset) => void;
  patchPane: (slot: PaneSlot, patch: Partial<DualPane>) => void;
}

type VisualPreferences = Pick<DualWorkspace, "preset" | "panes" | "orientation" | "splitRatio" | "linked">;
interface PreferencesV1 {
  schema: "aks-dual-view-preferences";
  version: 1;
  preset: DualPreset;
  splitOrientation: VisualPreferences["orientation"];
  splitRatio: number;
  cameraSync: "linked" | "independent";
  panes: VisualPreferences["panes"];
}

function defaultPanes(preset: DualPreset, hasIfc = false): VisualPreferences["panes"] {
  const first = defaultPane(preset === "split" ? "physical" : preset);
  if (hasIfc && (preset === "split" || preset === "overlay")) first.layers.prisms = false;
  return [first, defaultPane("analytical")];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function choice<T extends string>(value: unknown, choices: readonly T[], fallback: T) {
  return typeof value === "string" && choices.some((entry) => entry === value) ? value as T : fallback;
}

function flag(value: unknown, fallback: boolean) { return typeof value === "boolean" ? value : fallback; }

function numberIn(value: unknown, fallback: number, min = -Infinity, max = Infinity) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function decodePane(value: unknown, fallback: DualPane, allowRole: boolean) {
  const pane = record(value);
  const role = allowRole ? choice(pane.role, roles, fallback.role) : fallback.role;
  const defaults = role === fallback.role ? fallback : defaultPane(role);
  const layers = { ...defaults.layers };
  const sourceLayers = record(pane.layers);
  for (const layer of layerKeys) layers[layer] = flag(sourceLayers[layer], layers[layer]);
  const clip = record(pane.clipping);
  const normal = Array.isArray(clip.normal) && clip.normal.length === 3 && clip.normal.every(Number.isFinite)
    ? [clip.normal[0], clip.normal[1], clip.normal[2]] as const : defaults.clipping.normal;
  return {
    role, layers,
    shading: choice(pane.shading, shadingModes, defaults.shading),
    prismOpacity: numberIn(pane.prismOpacity, defaults.prismOpacity, .05, 1),
    ifcOpacity: numberIn(pane.ifcOpacity, defaults.ifcOpacity, .05, 1),
    analyticalOpacity: numberIn(pane.analyticalOpacity, defaults.analyticalOpacity, .1, 1),
    xray: flag(pane.xray, defaults.xray),
    pickPriority: choice(pane.pickPriority, ["analytical", "physical"], defaults.pickPriority),
    labels: choice(pane.labels, labelModes, defaults.labels),
    labelBudget: Math.round(numberIn(pane.labelBudget, defaults.labelBudget, 10, 200)),
    graphicsScale: numberIn(pane.graphicsScale, defaults.graphicsScale, .25, 4),
    clipping: {
      mode: choice(clip.mode, ["shared", "independent"], defaults.clipping.mode),
      enabled: flag(clip.enabled, defaults.clipping.enabled), inverted: flag(clip.inverted, defaults.clipping.inverted),
      position: numberIn(clip.position, defaults.clipping.position), normal,
    },
  } satisfies DualPane;
}

export function encodeVisualPreferences(state: VisualPreferences) {
  return JSON.stringify({
    schema: "aks-dual-view-preferences", version: 1, preset: state.preset, splitOrientation: state.orientation,
    splitRatio: state.splitRatio, cameraSync: state.linked ? "linked" : "independent", panes: state.panes,
  } satisfies PreferencesV1);
}

export function decodeVisualPreferences(json: string | null, hasIfc: boolean): VisualPreferences {
  let data: Record<string, unknown> = {};
  try {
    const parsed = record(JSON.parse(json ?? "null"));
    if (parsed.schema === "aks-dual-view-preferences" && parsed.version === 1) data = parsed;
  } catch { /* Corrupt or outdated preferences use defaults. */ }
  const preset = choice(data.preset, presets, hasIfc ? "physical" : "analytical");
  const defaults = defaultPanes(preset, hasIfc);
  const panes = Array.isArray(data.panes) ? data.panes : [];
  return { preset, orientation: choice(data.splitOrientation, ["horizontal", "vertical"], "horizontal"),
    splitRatio: clampSplitRatio(numberIn(data.splitRatio, .5)), linked: data.cameraSync !== "independent",
    panes: [decodePane(panes[0], defaults[0], preset === "split"), decodePane(panes[1], defaults[1], preset === "split")] };
}

export function createDualWorkspace() {
  return create<DualWorkspace>((set) => ({
    preset: "physical", panes: [defaultPane("physical"), defaultPane("analytical")], orientation: "horizontal",
    splitRatio: .5, linked: true, isolated: false,
    setPreset: (preset) => set((state) => preset === state.preset ? state : ({
      preset, panes: defaultPanes(preset),
    })),
    patchPane: (slot, patch) => set(({ panes }) => {
      const next: [DualPane, DualPane] = [...panes];
      next[slot] = { ...panes[slot], ...patch };
      return { panes: next };
    }),
  }));
}

export const useDualView = createDualWorkspace();

let preferenceScope: string | undefined;
let lastPreferences: string | undefined;

function savePreferences() {
  if (preferenceScope === undefined) return;
  const json = encodeVisualPreferences(useDualView.getState());
  if (json === lastPreferences) return;
  try { window.localStorage.setItem(preferenceScope, json); } catch { /* Private mode or storage quota. */ }
  lastPreferences = json;
}

export function openDualView(projectId: string, hasIfc: boolean) {
  savePreferences();
  preferenceScope = "aks:v035:dual-view-prefs:v1:" + projectId;
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(preferenceScope); } catch { /* Keep session defaults. */ }
  const visual = decodeVisualPreferences(saved, hasIfc);
  lastPreferences = encodeVisualPreferences(visual);
  useDualView.setState({ ...visual, isolated: false });
  return visual.preset;
}

export function connectDualViewPreferences() {
  let pending: number | undefined;
  const unsubscribe = useDualView.subscribe(() => {
    window.clearTimeout(pending);
    pending = window.setTimeout(savePreferences, 250);
  });
  window.addEventListener("pagehide", savePreferences);
  return () => {
    unsubscribe();
    window.clearTimeout(pending);
    savePreferences();
    preferenceScope = undefined;
    lastPreferences = undefined;
    window.removeEventListener("pagehide", savePreferences);
  };
}

export function isMixedView(preset: DualPreset) {
  return preset === "split" || preset === "overlay";
}

export function paneForSlot(slot: number) {
  const { preset, panes } = useDualView.getState();
  return panes[preset === "split" && slot === 1 ? 1 : 0];
}
