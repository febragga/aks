"use client";

import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  CircleDot,
  Copy,
  FlipHorizontal2,
  GitFork,
  Grid3x3,
  Layers,
  Merge,
  Minus,
  MousePointer2,
  Move,
  Redo2,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Waypoints,
} from "lucide-react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { ArraySpec, MergeTargetPolicy, SplitMode, StructuralCommand } from "../../../lib/aks/structural/commands";
import { suggestCommands, type ModelerToolId } from "../../../lib/aks/structural/command-bar";
import { previewGeneratedStructure, type GeneratorSpec } from "../../../lib/aks/structural/generators";
import { toSI } from "../../../lib/aks/structural/geometry";
import type { CPlanePreset } from "../../../lib/aks/structural/model";
import type { ConnectivityPolicy, StructuralSnapMode } from "../../../lib/aks/structural/snap";
import type { StructuralWorkspaceController } from "../state/structural-workspace";
import { structuralCopy } from "../structural-copy";

type ToolItem = { readonly id: ModelerToolId; readonly icon: typeof MousePointer2; readonly shortcut?: string };

const TOOL_GROUPS: readonly (readonly ToolItem[])[] = [
  [
    { id: "select", icon: MousePointer2, shortcut: "V" },
    { id: "add-node", icon: CircleDot, shortcut: "N" },
    { id: "add-member", icon: Minus, shortcut: "B" },
    { id: "polyline", icon: Waypoints, shortcut: "P" },
  ],
  [
    { id: "move", icon: Move, shortcut: "G" },
    { id: "copy", icon: Copy, shortcut: "C" },
    { id: "rotate", icon: RotateCw },
    { id: "mirror", icon: FlipHorizontal2 },
    { id: "array", icon: Grid3x3 },
  ],
  [
    { id: "split", icon: Scissors, shortcut: "S" },
    { id: "merge", icon: Merge, shortcut: "J" },
    { id: "delete", icon: Trash2, shortcut: "Del" },
  ],
  [
    { id: "cplane", icon: Layers },
    { id: "generator", icon: Sparkles },
  ],
];

export function ModelerToolbar({
  structure,
  onError,
}: {
  structure: StructuralWorkspaceController;
  onError: (message: string | null) => void;
}) {
  const { locale } = useI18n();
  const c = structuralCopy[locale];
  const m = c.modeler;

  return (
    <div className="aks-modeler-toolbar" role="toolbar" aria-label={m.toolbar} data-aks-modeler="toolbar">
      {TOOL_GROUPS.map((group, groupIndex) => (
        <div key={groupIndex} className="aks-modeler-tool-group" role="group">
          {group.map(({ id, icon: Icon, shortcut }) => {
            const active = structure.interaction.tool === id;
            const label = m.tools[id];
            return (
              <button
                key={id}
                type="button"
                className={`aks-tool-btn${active ? " aks-tool-btn--active" : ""}`}
                aria-pressed={active}
                aria-label={label}
                title={shortcut ? `${label} (${shortcut})` : label}
                data-aks-tool={id}
                onClick={() => {
                  onError(null);
                  structure.setTool(id);
                }}
              >
                <Icon size={14} strokeWidth={1.85} aria-hidden="true" />
                <span className="aks-tool-btn__label">{label}</span>
              </button>
            );
          })}
        </div>
      ))}
      <div className="aks-modeler-tool-group aks-modeler-tool-group--history" role="group">
        <button
          type="button"
          className="aks-tool-btn aks-tool-btn--icon-compact"
          disabled={!structure.canUndo}
          aria-label={m.tools.undo}
          title={`${m.tools.undo} (Ctrl+Z)`}
          data-aks-action="undo"
          onClick={() => {
            onError(null);
            structure.undo();
          }}
        >
          <Undo2 size={14} strokeWidth={1.85} aria-hidden="true" />
          <span className="aks-tool-btn__label">{m.tools.undo}</span>
        </button>
        <button
          type="button"
          className="aks-tool-btn aks-tool-btn--icon-compact"
          disabled={!structure.canRedo}
          aria-label={m.tools.redo}
          title={`${m.tools.redo} (Ctrl+Y)`}
          data-aks-action="redo"
          onClick={() => {
            onError(null);
            structure.redo();
          }}
        >
          <Redo2 size={14} strokeWidth={1.85} aria-hidden="true" />
          <span className="aks-tool-btn__label">{m.tools.redo}</span>
        </button>
      </div>
    </div>
  );
}

export function ModelerCommandBar({
  structure,
  onError,
  onLoading,
}: {
  structure: StructuralWorkspaceController;
  onError: (message: string | null) => void;
  onLoading?: (action: import("../../../lib/aks/structural/command-bar").LoadingCommandId) => void;
}) {
  const { locale } = useI18n();
  const c = structuralCopy[locale];
  const m = c.modeler;
  const [input, setInput] = useState("");
  const [histIndex, setHistIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(
    () => (input.trim() && !/^[+-@\d]/.test(input.trim()) ? suggestCommands(input, locale, 5) : []),
    [input, locale]
  );

  const promptText = m.prompts[structure.interaction.statusMessageKey] ?? m.prompts["prompt.idle"];

  function run(value: string) {
    const err = structure.submitCommandBarInput(value, onLoading);
    if (err) onError(c.errors[err] ?? err);
    else onError(null);
    setInput("");
    setHistIndex(-1);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    run(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setInput("");
      structure.cancelTool();
      onError(null);
    } else if (event.key === "ArrowUp" && structure.commandHistory.length) {
      event.preventDefault();
      const next = Math.min(histIndex + 1, structure.commandHistory.length - 1);
      setHistIndex(next);
      setInput(structure.commandHistory[next] ?? "");
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (histIndex <= 0) {
        setHistIndex(-1);
        setInput("");
      } else {
        const next = histIndex - 1;
        setHistIndex(next);
        setInput(structure.commandHistory[next] ?? "");
      }
    }
  }

  return (
    <div className="aks-command-bar" data-aks-modeler="command-bar">
      <form className="aks-command-bar__form" onSubmit={onSubmit}>
        <label className="aks-command-bar__prompt" htmlFor="aks-cmd-input">
          <GitFork size={13} aria-hidden="true" />
          <span>{promptText}</span>
        </label>
        <div className="aks-command-bar__input-wrap">
          <input
            ref={inputRef}
            id="aks-cmd-input"
            type="text"
            className="aks-command-bar__input gg-mono"
            placeholder={m.commandPlaceholder}
            aria-label={m.commandBar}
            value={input}
            autoComplete="off"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="gg-btn gg-btn--secondary gg-btn--sm">
            {m.execute}
          </button>
          {structure.interaction.tool !== "select" && (
            <button
              type="button"
              className="gg-btn gg-btn--ghost gg-btn--sm"
              onClick={() => {
                structure.cancelTool();
                onError(null);
              }}
            >
              {m.cancel}
            </button>
          )}
        </div>
      </form>
      {suggestions.length > 0 && (
        <ul className="aks-command-suggestions" role="listbox" aria-label={m.commandBar}>
          {suggestions.map((def) => (
            <li key={def.id}>
              <button
                type="button"
                onClick={() => {
                  run(def.canonical);
                  inputRef.current?.focus();
                }}
              >
                <strong className="gg-mono">{def.canonical}</strong>
                <span>{def.labels[locale]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ModelerContextPanel({
  structure,
  onCommand,
  onError,
}: {
  structure: StructuralWorkspaceController;
  onCommand: (cmd: StructuralCommand) => boolean;
  onError: (message: string | null) => void;
}) {
  const { locale } = useI18n();
  const c = structuralCopy[locale];
  const m = c.modeler;
  const opt = m.options;
  const tool = structure.interaction.tool;

  // Local form state for contextual tools
  const [rotAngle, setRotAngle] = useState("90");
  const [rotAxis, setRotAxis] = useState<"z" | "x" | "y" | "n">("z");
  const [mirrorPlane, setMirrorPlane] = useState<"yz" | "xz" | "xy">("yz");
  const [arrayMode, setArrayMode] = useState<ArraySpec["kind"]>("linear");
  const [countX, setCountX] = useState("3");
  const [countY, setCountY] = useState("2");
  const [countZ, setCountZ] = useState("2");
  const [stepX, setStepX] = useState("4");
  const [stepY, setStepY] = useState("4");
  const [stepZ, setStepZ] = useState("3");
  const [polarAngle, setPolarAngle] = useState("45");
  const [includeOriginal, setIncludeOriginal] = useState(true);
  const [splitKind, setSplitKind] = useState<SplitMode["kind"]>("midpoint");
  const [splitVal, setSplitVal] = useState("2");
  const [mergeKind, setMergeKind] = useState<MergeTargetPolicy["kind"]>("first");
  const [removeDups, setRemoveDups] = useState(true);
  const [cascadeDelete, setCascadeDelete] = useState(false);
  const [cplaneOffset, setCPlaneOffset] = useState("3");

  const genSpec = structure.interaction.generatorSpec;
  const genPreview = useMemo(
    () => (tool === "generator" && genSpec ? previewGeneratedStructure(genSpec) : null),
    [genSpec, tool]
  );

  if (tool === "select" || tool === "add-node" || tool === "add-member" || tool === "move" || tool === "copy") {
    return null;
  }

  return (
    <div className="aks-tool-context" data-aks-modeler="context-panel" role="region" aria-label={m.tools[tool]}>
      {tool === "polyline" && (
        <div className="aks-tool-context__row">
          <span className="gg-mono">{structure.interaction.anchorPoints.length} pts</span>
          <button
            type="button"
            className="gg-btn gg-btn--secondary gg-btn--sm"
            disabled={structure.interaction.anchorPoints.length < 2}
            onClick={() => {
              const err = structure.finishPolyline(false);
              onError(err ? c.errors[err] : null);
            }}
          >
            {m.finish}
          </button>
          <button
            type="button"
            className="gg-btn gg-btn--secondary gg-btn--sm"
            disabled={structure.interaction.anchorPoints.length < 3}
            onClick={() => {
              const err = structure.finishPolyline(true);
              onError(err ? c.errors[err] : null);
            }}
          >
            {m.closeLoop}
          </button>
          <button
            type="button"
            className="gg-btn gg-btn--ghost gg-btn--sm"
            disabled={structure.interaction.anchorPoints.length === 0}
            onClick={() => structure.undoPolylineSegment()}
          >
            {m.undoSegment}
          </button>
        </div>
      )}

      {tool === "rotate" && (
        <div className="aks-tool-context__row">
          <label>
            {opt.angleDeg}
            <input
              type="number"
              step="any"
              value={rotAngle}
              onChange={(e) => {
                setRotAngle(e.target.value);
                const val = Number(e.target.value);
                if (Number.isFinite(val)) {
                  structure.setInteraction((prev) => ({ ...prev, rotateAngleDeg: val }));
                }
              }}
            />
          </label>
          <label>
            {opt.axis}
            <select value={rotAxis} onChange={(e) => setRotAxis(e.target.value as typeof rotAxis)}>
              <option value="z">Global Z</option>
              <option value="x">Global X</option>
              <option value="y">Global Y</option>
              <option value="n">CPlane N</option>
            </select>
          </label>
          <button
            type="button"
            className="gg-btn gg-btn--primary gg-btn--sm"
            disabled={!structure.selectionIds.length}
            onClick={() => {
              const axis =
                rotAxis === "x"
                  ? ([1, 0, 0] as const)
                  : rotAxis === "y"
                    ? ([0, 1, 0] as const)
                    : rotAxis === "n"
                      ? structure.cplane.normal
                      : ([0, 0, 1] as const);
              const ok = onCommand({
                type: "rotate-entities",
                entityIds: structure.selectionIds,
                center: structure.cplane.origin,
                axis,
                angleRad: (Number(rotAngle) * Math.PI) / 180,
              });
              if (ok) structure.setTool("select");
            }}
          >
            {m.apply}
          </button>
        </div>
      )}

      {tool === "mirror" && (
        <div className="aks-tool-context__row">
          <label>
            {opt.mirrorPlane}
            <select value={mirrorPlane} onChange={(e) => setMirrorPlane(e.target.value as typeof mirrorPlane)}>
              <option value="yz">YZ (X = 0)</option>
              <option value="xz">XZ (Y = 0)</option>
              <option value="xy">XY (Z = 0)</option>
            </select>
          </label>
          <label className="aks-inline-check">
            <input
              type="checkbox"
              checked={structure.interaction.mirrorKeepOriginal}
              onChange={(e) =>
                structure.setInteraction((prev) => ({ ...prev, mirrorKeepOriginal: e.target.checked }))
              }
            />
            {opt.keepOriginal}
          </label>
          <button
            type="button"
            className="gg-btn gg-btn--primary gg-btn--sm"
            disabled={!structure.selectionIds.length}
            onClick={() => {
              const normal =
                mirrorPlane === "yz"
                  ? ([1, 0, 0] as const)
                  : mirrorPlane === "xz"
                    ? ([0, 1, 0] as const)
                    : ([0, 0, 1] as const);
              const ok = onCommand({
                type: "mirror-entities",
                entityIds: structure.selectionIds,
                planeOrigin: structure.cplane.origin,
                planeNormal: normal,
                keepOriginal: structure.interaction.mirrorKeepOriginal,
              });
              if (ok) structure.setTool("select");
            }}
          >
            {m.apply}
          </button>
        </div>
      )}

      {tool === "array" && (
        <div className="aks-tool-context__row">
          <label>
            {opt.arrayMode}
            <select value={arrayMode} onChange={(e) => setArrayMode(e.target.value as ArraySpec["kind"])}>
              <option value="linear">{opt.linear}</option>
              <option value="rectangular">{opt.rectangular}</option>
              <option value="spatial">{opt.spatial}</option>
              <option value="polar">{opt.polar}</option>
            </select>
          </label>
          <label>
            {arrayMode === "linear" || arrayMode === "polar" ? opt.count : opt.countX}
            <input type="number" min={1} max={100} value={countX} onChange={(e) => setCountX(e.target.value)} />
          </label>
          {(arrayMode === "rectangular" || arrayMode === "spatial") && (
            <label>
              {opt.countY}
              <input type="number" min={1} max={100} value={countY} onChange={(e) => setCountY(e.target.value)} />
            </label>
          )}
          {arrayMode === "spatial" && (
            <label>
              {opt.countZ}
              <input type="number" min={1} max={50} value={countZ} onChange={(e) => setCountZ(e.target.value)} />
            </label>
          )}
          {arrayMode !== "polar" ? (
            <>
              <label>
                {opt.stepX}
                <input type="number" step="any" value={stepX} onChange={(e) => setStepX(e.target.value)} />
              </label>
              {(arrayMode === "rectangular" || arrayMode === "spatial") && (
                <label>
                  {opt.stepY}
                  <input type="number" step="any" value={stepY} onChange={(e) => setStepY(e.target.value)} />
                </label>
              )}
              {arrayMode === "spatial" && (
                <label>
                  {opt.stepZ}
                  <input type="number" step="any" value={stepZ} onChange={(e) => setStepZ(e.target.value)} />
                </label>
              )}
            </>
          ) : (
            <label>
              {opt.angleDeg}
              <input type="number" step="any" value={polarAngle} onChange={(e) => setPolarAngle(e.target.value)} />
            </label>
          )}
          <label className="aks-inline-check">
            <input type="checkbox" checked={includeOriginal} onChange={(e) => setIncludeOriginal(e.target.checked)} />
            {opt.includeOriginal}
          </label>
          <button
            type="button"
            className="gg-btn gg-btn--primary gg-btn--sm"
            disabled={!structure.selectionIds.length}
            onClick={() => {
              let spec: ArraySpec;
              if (arrayMode === "linear") {
                spec = { kind: "linear", count: Number(countX), delta: [Number(stepX), 0, 0], includeOriginal };
              } else if (arrayMode === "rectangular") {
                spec = {
                  kind: "rectangular",
                  countX: Number(countX),
                  countY: Number(countY),
                  stepX: [Number(stepX), 0, 0],
                  stepY: [0, Number(stepY), 0],
                  includeOriginal,
                };
              } else if (arrayMode === "spatial") {
                spec = {
                  kind: "spatial",
                  countX: Number(countX),
                  countY: Number(countY),
                  countZ: Number(countZ),
                  stepX: [Number(stepX), 0, 0],
                  stepY: [0, Number(stepY), 0],
                  stepZ: [0, 0, Number(stepZ)],
                  includeOriginal,
                };
              } else {
                spec = {
                  kind: "polar",
                  center: structure.cplane.origin,
                  axis: structure.cplane.normal,
                  count: Number(countX),
                  angleRad: (Number(polarAngle) * Math.PI) / 180,
                  includeOriginal,
                };
              }
              const ok = onCommand({ type: "array-entities", entityIds: structure.selectionIds, spec });
              if (ok) structure.setTool("select");
            }}
          >
            {m.apply}
          </button>
        </div>
      )}

      {tool === "split" && (
        <div className="aks-tool-context__row">
          <label>
            {opt.splitMode}
            <select value={splitKind} onChange={(e) => setSplitKind(e.target.value as SplitMode["kind"])}>
              <option value="midpoint">{opt.midpoint}</option>
              <option value="equal-segments">{opt.equalSegments}</option>
              <option value="distance">{opt.distance}</option>
              <option value="parameter">{opt.parameter}</option>
            </select>
          </label>
          {splitKind !== "midpoint" && (
            <label>
              {splitKind === "equal-segments" ? opt.segments : splitKind === "distance" ? opt.distance : opt.parameter}
              <input
                type="number"
                step="any"
                value={splitVal}
                onChange={(e) => {
                  setSplitVal(e.target.value);
                  if (splitKind === "equal-segments") {
                    const n = Math.max(2, Math.round(Number(e.target.value)));
                    if (Number.isFinite(n)) structure.setInteraction((prev) => ({ ...prev, splitSegments: n }));
                  }
                }}
              />
            </label>
          )}
          <button
            type="button"
            className="gg-btn gg-btn--primary gg-btn--sm"
            disabled={!structure.selection}
            onClick={() => {
              if (!structure.selection) return;
              const mode: SplitMode =
                splitKind === "midpoint"
                  ? { kind: "midpoint" }
                  : splitKind === "equal-segments"
                    ? { kind: "equal-segments", segments: Math.round(Number(splitVal)) }
                    : splitKind === "distance"
                      ? { kind: "distance", distanceM: Number(splitVal) }
                      : { kind: "parameter", t: Number(splitVal) };
              const ok = onCommand({ type: "split-member", memberId: structure.selection, mode });
              if (ok) structure.setTool("select");
            }}
          >
            {m.apply}
          </button>
        </div>
      )}

      {tool === "merge" && (
        <div className="aks-tool-context__row">
          <label>
            {opt.mergePolicy}
            <select value={mergeKind} onChange={(e) => setMergeKind(e.target.value as MergeTargetPolicy["kind"])}>
              <option value="first">{opt.mergeFirst}</option>
              <option value="last">{opt.mergeLast}</option>
              <option value="centroid">{opt.mergeCentroid}</option>
            </select>
          </label>
          <label className="aks-inline-check">
            <input type="checkbox" checked={removeDups} onChange={(e) => setRemoveDups(e.target.checked)} />
            {opt.removeDuplicates}
          </label>
          <button
            type="button"
            className="gg-btn gg-btn--primary gg-btn--sm"
            disabled={structure.selectionIds.length < 2}
            onClick={() => {
              const policy: MergeTargetPolicy =
                mergeKind === "last"
                  ? { kind: "last" }
                  : mergeKind === "centroid"
                    ? { kind: "centroid" }
                    : { kind: "first" };
              const ok = onCommand({
                type: "merge-nodes",
                nodeIds: structure.selectionIds,
                policy,
                removeDuplicateMembers: removeDups,
              });
              if (ok) structure.setTool("select");
            }}
          >
            {m.apply}
          </button>
        </div>
      )}

      {tool === "delete" && (
        <div className="aks-tool-context__row">
          <label className="aks-inline-check">
            <input type="checkbox" checked={cascadeDelete} onChange={(e) => setCascadeDelete(e.target.checked)} />
            {cascadeDelete ? opt.cascadeMembers : opt.abortDependencies}
          </label>
          <button
            type="button"
            className="gg-btn gg-btn--primary gg-btn--sm"
            disabled={!structure.selectionIds.length}
            onClick={() => {
              const ok = onCommand({
                type: "delete-entities",
                entityIds: structure.selectionIds,
                dependencyPolicy: cascadeDelete ? "cascade-members" : "abort",
              });
              if (ok) structure.setTool("select");
            }}
          >
            {m.confirm} ({structure.selectionIds.length})
          </button>
        </div>
      )}

      {tool === "cplane" && (
        <div className="aks-tool-context__row">
          {(["world-xy", "world-xz", "world-yz"] as Exclude<CPlanePreset, "custom">[]).map((preset) => (
            <button
              key={preset}
              type="button"
              className={`gg-btn gg-btn--sm ${structure.cplane.preset === preset ? "gg-btn--primary" : "gg-btn--secondary"}`}
              onClick={() => structure.setCPlanePreset(preset)}
            >
              {preset.toUpperCase()}
            </button>
          ))}
          <label>
            {m.cplane.offsetZ}
            <input type="number" step="any" value={cplaneOffset} onChange={(e) => setCPlaneOffset(e.target.value)} />
          </label>
          <button
            type="button"
            className="gg-btn gg-btn--secondary gg-btn--sm"
            onClick={() => structure.offsetActiveCPlane(Number(cplaneOffset))}
          >
            {m.apply}
          </button>
          <button
            type="button"
            className="gg-btn gg-btn--secondary gg-btn--sm"
            disabled={!structure.selection}
            onClick={() => structure.alignCPlaneToSelection()}
          >
            {m.cplane.alignSelected}
          </button>
          <label>
            {m.cplane.gridSpacing}
            <input
              type="number"
              min={0.1}
              step={0.5}
              value={structure.grid.majorSpacingM}
              onChange={(e) => {
                const major = Math.max(0.1, Number(e.target.value) || 1);
                structure.setGrid({
                  ...structure.grid,
                  majorSpacingM: major,
                  minorSpacingM: major / Math.max(1, structure.grid.subdivisions),
                });
              }}
            />
          </label>
        </div>
      )}

      {tool === "generator" && genSpec && (
        <div className="aks-tool-context__stack">
          <div className="aks-tool-context__row">
            <label>
              {opt.generatorKind}
              <select
                value={genSpec.kind}
                onChange={(e) => {
                  const kind = e.target.value as GeneratorSpec["kind"];
                  if (kind === "portal-frame") {
                    structure.updateGeneratorSpec({
                      kind,
                      origin: structure.cplane.origin,
                      spansX: 2,
                      spanLengthM: 5,
                      stories: 2,
                      storyHeightM: 3.2,
                    });
                  } else if (kind === "spatial-frame") {
                    structure.updateGeneratorSpec({
                      kind,
                      origin: structure.cplane.origin,
                      baysX: 2,
                      bayLengthXM: 5,
                      baysY: 2,
                      bayLengthYM: 4,
                      stories: 2,
                      storyHeightM: 3.2,
                    });
                  } else {
                    structure.updateGeneratorSpec({
                      kind,
                      origin: structure.cplane.origin,
                      spanM: 12,
                      heightM: 2,
                      panels: 6,
                    });
                  }
                }}
              >
                <option value="portal-frame">{opt.portalFrame}</option>
                <option value="spatial-frame">{opt.spatialFrame}</option>
                <option value="truss-simple">{opt.trussSimple}</option>
                <option value="truss-warren">{opt.trussWarren}</option>
              </select>
            </label>

            {genSpec.kind === "portal-frame" && (
              <>
                <label>
                  {opt.spansX}
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={genSpec.spansX}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, spansX: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.spanLength}
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={genSpec.spanLengthM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, spanLengthM: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.stories}
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={genSpec.stories}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, stories: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.storyHeight}
                  <input
                    type="number"
                    min={0.5}
                    step={0.2}
                    value={genSpec.storyHeightM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, storyHeightM: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                  />
                </label>
              </>
            )}

            {genSpec.kind === "spatial-frame" && (
              <>
                <label>
                  {opt.spansX}
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={genSpec.baysX}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, baysX: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.baysY}
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={genSpec.baysY}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, baysY: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.stories}
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={genSpec.stories}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, stories: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.spanLength}
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={genSpec.bayLengthXM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, bayLengthXM: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.bayLengthY}
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={genSpec.bayLengthYM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, bayLengthYM: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.storyHeight}
                  <input
                    type="number"
                    min={0.5}
                    step={0.2}
                    value={genSpec.storyHeightM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, storyHeightM: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                  />
                </label>
              </>
            )}

            {(genSpec.kind === "truss-simple" || genSpec.kind === "truss-warren") && (
              <>
                <label>
                  {opt.spanLength}
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    value={genSpec.spanM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, spanM: Math.max(1, Number(e.target.value) || 2) })
                    }
                  />
                </label>
                <label>
                  {opt.storyHeight}
                  <input
                    type="number"
                    min={0.5}
                    step={0.25}
                    value={genSpec.heightM}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, heightM: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                  />
                </label>
                <label>
                  {opt.panels}
                  <input
                    type="number"
                    min={2}
                    max={40}
                    value={genSpec.panels}
                    onChange={(e) =>
                      structure.updateGeneratorSpec({ ...genSpec, panels: Math.max(2, Number(e.target.value) || 2) })
                    }
                  />
                </label>
              </>
            )}

            <button
              type="button"
              className="gg-btn gg-btn--primary gg-btn--sm"
              onClick={() => {
                const err = structure.commitGenerator();
                onError(err ? c.errors[err] : null);
              }}
            >
              {m.confirm}
            </button>
          </div>
          {genPreview && (
            <p className="aks-tool-context__note gg-mono">
              {opt.previewCount}: {genPreview.nodes.length} {c.categories.nodes.toLowerCase()} · {genPreview.members.length}{" "}
              {c.categories.members.toLowerCase()} — {opt.generatorNotice}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const OSNAP_MODES: readonly StructuralSnapMode[] = [
  "node",
  "endpoint",
  "midpoint",
  "intersection",
  "perpendicular",
  "nearest",
  "grid",
  "origin",
];

export function ModelerStatusBar({
  structure,
  onFit,
}: {
  structure: StructuralWorkspaceController;
  onFit: () => void;
}) {
  const { locale, format } = useI18n();
  const c = structuralCopy[locale];
  const s = c.modeler.statusBar;
  const unit = structure.project?.displayLength ?? "m";
  const factor = toSI("length", 1, unit);
  const pt = structure.interaction.hoverPoint?.point;
  const nodeCount = structure.data?.points.length ?? 0;
  const memberCount = structure.data?.lines.length ?? 0;

  const toggleSnapMode = (mode: StructuralSnapMode) => {
    const has = structure.snap.modes.includes(mode);
    const next = has ? structure.snap.modes.filter((item) => item !== mode) : [...structure.snap.modes, mode];
    structure.setSnap({ ...structure.snap, modes: next });
  };

  return (
    <div className="aks-status-bar aks-analytical-dock" role="region" aria-label={s.label} data-aks-modeler="status-bar">
      <div className="aks-status-bar__toggles">
        <button
          type="button"
          className={`aks-status-pill${structure.grid.visible ? " aks-status-pill--on" : ""}`}
          aria-pressed={structure.grid.visible}
          onClick={() => structure.setGrid({ ...structure.grid, visible: !structure.grid.visible })}
        >
          {s.grid}
        </button>
        <button
          type="button"
          className={`aks-status-pill${structure.grid.snapEnabled ? " aks-status-pill--on" : ""}`}
          aria-pressed={structure.grid.snapEnabled}
          onClick={() => structure.setGrid({ ...structure.grid, snapEnabled: !structure.grid.snapEnabled })}
        >
          {s.snap}
        </button>
        <details className="aks-status-popover">
          <summary className={`aks-status-pill${structure.snap.enabled ? " aks-status-pill--on" : ""}`}>
            {s.osnap}
          </summary>
          <div className="aks-status-popover__body">
            <label className="aks-inline-check">
              <input
                type="checkbox"
                checked={structure.snap.enabled}
                onChange={(e) => structure.setSnap({ ...structure.snap, enabled: e.target.checked })}
              />
              {s.osnap}
            </label>
            <div className="aks-osnap-grid">
              {OSNAP_MODES.map((mode) => (
                <label key={mode} className="aks-inline-check">
                  <input
                    type="checkbox"
                    checked={structure.snap.modes.includes(mode)}
                    onChange={() => toggleSnapMode(mode)}
                  />
                  {mode}
                </label>
              ))}
            </div>
            <label className="aks-connectivity-field">
              {s.connectivity}
              <select
                value={structure.snap.connectivityPolicy}
                onChange={(e) =>
                  structure.setSnap({ ...structure.snap, connectivityPolicy: e.target.value as ConnectivityPolicy })
                }
              >
                <option value="connect-existing">{s.connectExisting}</option>
                <option value="independent-node">{s.independentNode}</option>
                <option value="split-and-connect">{s.splitAndConnect}</option>
              </select>
            </label>
          </div>
        </details>
        <button
          type="button"
          className={`aks-status-pill${structure.snap.ortho ? " aks-status-pill--on" : ""}`}
          aria-pressed={structure.snap.ortho}
          onClick={() => structure.setSnap({ ...structure.snap, ortho: !structure.snap.ortho })}
        >
          {s.ortho}
        </button>
        <button
          type="button"
          className={`aks-status-pill${structure.snap.polar ? " aks-status-pill--on" : ""}`}
          aria-pressed={structure.snap.polar}
          onClick={() => structure.setSnap({ ...structure.snap, polar: !structure.snap.polar })}
        >
          {s.polar} {structure.snap.polarIncrementDeg}°
        </button>
        <button
          type="button"
          className="aks-status-pill"
          onClick={() => structure.setTool("cplane")}
        >
          {s.cplane}: {structure.cplane.label}
        </button>
      </div>

      <div className="aks-status-bar__readout gg-mono gg-tabular">
        {pt && (
          <span className="aks-status-coords">
            XYZ {format.number(pt[0] / factor, { maximumFractionDigits: 3 })};{" "}
            {format.number(pt[1] / factor, { maximumFractionDigits: 3 })};{" "}
            {format.number(pt[2] / factor, { maximumFractionDigits: 3 })} {unit}
            {structure.interaction.hoverPoint?.snap ? ` [${structure.interaction.hoverPoint.snap.mode}]` : ""}
          </span>
        )}
        <button type="button" className="gg-btn gg-btn--elevated gg-btn--sm" onClick={onFit}>
          {c.fit}
        </button>
        <span>
          {nodeCount} {(nodeCount === 1 ? c.node : c.categories.nodes).toLowerCase()} · {memberCount}{" "}
          {(memberCount === 1 ? c.member : c.categories.members).toLowerCase()}
          {structure.selectionIds.length > 0 ? ` · ${structure.selectionIds.length} ${s.selected}` : ""}
        </span>
      </div>
    </div>
  );
}
