"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Box3, Vector3 } from "three";
import {
  executeStructuralCommand,
  getNextEntityLabel,
  runStructuralTransaction,
  type CommandError,
  type CommandExecutionResult,
  type PolylinePointInput,
  type StructuralCommand,
} from "../../../lib/aks/structural/commands";
import { isLoadingCommand, matchCommandInput, type LoadingCommandId, type ModelerToolId } from "../../../lib/aks/structural/command-bar";
import {
  alignCPlaneToMember,
  alignCPlaneToNode,
  createCPlaneFromThreePoints,
  createPresetCPlane,
  defaultCPlane,
  defaultGridSettings,
  offsetCPlane,
  type ConstructionPlane,
} from "../../../lib/aks/structural/cplane";
import type { GeneratorSpec } from "../../../lib/aks/structural/generators";
import { add, cleanZero, normalized, scale, subtract } from "../../../lib/aks/structural/geometry";
import {
  canRedo,
  canUndo,
  createStructuralHistory,
  peekRedo,
  peekUndo,
  pushHistoryRecord,
  redoStructuralProject,
  undoStructuralProject,
  type StructuralHistoryState,
} from "../../../lib/aks/structural/history";
import {
  buildInteractionPreview,
  cancelInteraction,
  createInitialInteractionState,
  startToolInteraction,
  undoLastPolylinePoint,
  type InteractionState,
} from "../../../lib/aks/structural/interaction";
import type {
  CPlanePreset,
  StructuralDiagnostic,
  StructuralGridSettings,
  StructuralProject,
  Vector,
} from "../../../lib/aks/structural/model";
import { parseNumericInput, resolveParsedPoint } from "../../../lib/aks/structural/numeric-input";
import { structuralQuery } from "../../../lib/aks/structural/query";
import {
  entityMatchesFilter,
  invertStructuralSelection,
  selectByGroup,
  selectConnectedComponentForEntity,
  selectIncidentMembersForNodes,
  type SelectionFilter,
} from "../../../lib/aks/structural/selection";
import {
  defaultSnapSettings,
  resolveStructuralPoint,
  type ResolvedPoint,
  type ScreenProjection,
  type StructuralSnapSettings,
} from "../../../lib/aks/structural/snap";
import { IncrementalStructuralIndex } from "../../../lib/aks/structural/spatial-index";
import { structuralScene, viewPosition, type StructuralViewOptions } from "../scene/structural-scene";
import { openDualView } from "./dual-view";

const defaultOptions: StructuralViewOptions = {
  nodes: true,
  members: true,
  labels: false,
  axes: false,
  references: true,
  diagnostics: true,
};

export function useStructuralWorkspace() {
  const [project, setProject] = useState<StructuralProject | null>(null);
  const [sourceId, setSourceId] = useState<string>();
  const [origin, setOrigin] = useState<Vector>([0, 0, 0]);
  const [initialBounds, setInitialBounds] = useState<Box3>();
  const [modelId, setModelId] = useState<string>();
  const [selectionIds, setSelectionIds] = useState<string[]>([]);
  const [selectionFilter, setSelectionFilter] = useState<SelectionFilter>("all");
  const [hovered, setHovered] = useState<string | null>(null);
  const [diagnosticId, setDiagnosticId] = useState<string | null>(null);
  const [view, setView] = useState<"analytical" | "physical">("physical");
  const [options, setOptions] = useState(defaultOptions);
  const [activeSection, setActiveSection] = useState<{ modelId?: string; sectionId: string } | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<{ modelId?: string; materialId: string } | null>(null);
  const [history, setHistory] = useState<StructuralHistoryState>(() => createStructuralHistory(100));
  const [cplane, setCPlaneState] = useState<ConstructionPlane>(defaultCPlane);
  const [grid, setGridState] = useState<StructuralGridSettings>(defaultGridSettings);
  const [snap, setSnap] = useState<StructuralSnapSettings>(defaultSnapSettings);
  const [interaction, setInteraction] = useState<InteractionState>(() => createInitialInteractionState());
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [lastDiagnostics, setLastDiagnostics] = useState<readonly StructuralDiagnostic[]>([]);

  const indexRef = useRef<{ modelId: string; index: IncrementalStructuralIndex } | null>(null);

  const model = project?.models.find(({ id }) => id === modelId);
  const activeSectionId = activeSection && activeSection.modelId === modelId &&
    model?.sections.some(({ id }) => id === activeSection.sectionId) ? activeSection.sectionId : undefined;
  const activeMaterialId = activeMaterial && activeMaterial.modelId === modelId &&
    model?.materials.some(({ id }) => id === activeMaterial.materialId) ? activeMaterial.materialId : undefined;
  const tolerance = project?.toleranceM;
  const query = useMemo(() => (model ? structuralQuery(model, tolerance) : undefined), [model, tolerance]);
  const diagnostics = useMemo(() => query?.getDiagnostics() ?? [], [query]);
  const data = useMemo(() => (model && query && tolerance !== undefined ? structuralScene(model, query, origin, tolerance) : undefined), [model, query, origin, tolerance]);

  const selection = selectionIds.length > 0 ? selectionIds[selectionIds.length - 1] : null;

  const setSelection = useCallback((id: string | null) => {
    setSelectionIds(id ? [id] : []);
  }, []);

  const selectEntities = useCallback(
    (ids: readonly string[], mode: "replace" | "toggle" | "add" = "replace") => {
      const filtered = model ? ids.filter((id) => entityMatchesFilter(model, id, selectionFilter)) : [...ids];
      setSelectionIds((prev) => {
        if (mode === "replace") return [...new Set(filtered)];
        if (mode === "add") return [...new Set([...prev, ...filtered])];
        const set = new Set(prev);
        for (const id of filtered) {
          if (set.has(id)) set.delete(id);
          else set.add(id);
        }
        return [...set];
      });
      setDiagnosticId(null);
    },
    [model, selectionFilter]
  );

  const ensureIndex = useCallback(() => {
    if (!model) return undefined;
    if (!indexRef.current || indexRef.current.modelId !== model.id) {
      indexRef.current = { modelId: model.id, index: new IncrementalStructuralIndex(model, tolerance) };
    }
    return indexRef.current.index;
  }, [model, tolerance]);

  const persistModeling = useCallback(
    (nextCPlane: ConstructionPlane, nextGrid: StructuralGridSettings) => {
      setProject((current) =>
        current
          ? {
              ...current,
              modeling: {
                cplane: nextCPlane,
                grid: nextGrid,
                polarIncrementDeg: snap.polarIncrementDeg,
              },
            }
          : current
      );
    },
    [snap.polarIncrementDeg]
  );

  const setCPlane = useCallback(
    (next: ConstructionPlane) => {
      setCPlaneState(next);
      persistModeling(next, grid);
    },
    [grid, persistModeling]
  );

  const setGrid = useCallback(
    (next: StructuralGridSettings) => {
      setGridState(next);
      persistModeling(cplane, next);
    },
    [cplane, persistModeling]
  );

  const open = useCallback(
    (next: StructuralProject, physical: boolean, sourceOrigin?: Vector, boundSourceId?: string) => {
      const preferred = next.models.find((m) => m.members.length || m.nodes.length) ?? next.models[0];
      const firstPoint = preferred?.nodes[0]?.position;
      const nextOrigin =
        sourceOrigin ?? (firstPoint && Math.hypot(...firstPoint) > 1000 ? viewPosition(firstPoint, [0, 0, 0]) : [0, 0, 0]);
      const bounds = new Box3();
      const point = new Vector3();
      for (const node of preferred?.nodes ?? []) bounds.expandByPoint(point.set(...viewPosition(node.position, nextOrigin)));
      setInitialBounds(bounds);
      setProject(next);
      setSourceId(boundSourceId);
      setOrigin(nextOrigin);
      setModelId(preferred?.id);
      setActiveSection(null);
      setActiveMaterial(null);
      setOptions(defaultOptions);
      const preset = openDualView(next.id, physical);
      setView(preset === "physical" || preset === "split" && physical ? "physical" : "analytical");
      setSelectionIds([]);
      setHovered(null);
      setDiagnosticId(null);
      setHistory(createStructuralHistory(100));
      setInteraction(createInitialInteractionState());
      setLastDiagnostics([]);
      setCPlaneState(next.modeling?.cplane ?? defaultCPlane);
      setGridState(next.modeling?.grid ?? defaultGridSettings);
      if (next.modeling?.polarIncrementDeg) {
        setSnap((prev) => ({ ...prev, polarIncrementDeg: next.modeling!.polarIncrementDeg! }));
      }
      indexRef.current = preferred
        ? { modelId: preferred.id, index: new IncrementalStructuralIndex(preferred, next.toleranceM) }
        : null;
    },
    []
  );

  const chooseModel = useCallback(
    (id: string) => {
      setModelId(id);
      setActiveSection(null);
      setActiveMaterial(null);
      setOptions((current) => ({ ...current, sectionFilter: undefined, materialFilter: undefined }));
      setSelectionIds([]);
      setHovered(null);
      setDiagnosticId(null);
      setHistory(createStructuralHistory(100));
      setInteraction(createInitialInteractionState());
      const nextModel = project?.models.find((m) => m.id === id);
      indexRef.current = nextModel
        ? { modelId: nextModel.id, index: new IncrementalStructuralIndex(nextModel, project?.toleranceM) }
        : null;
    },
    [project]
  );

  const commitExecution = useCallback(
    (result: CommandExecutionResult, nextSelection?: string[]): CommandExecutionResult => {
      if (!result.ok) {
        setLastDiagnostics(result.diagnostics);
        return result;
      }
      if (indexRef.current && indexRef.current.modelId === result.changeSet.modelId) {
        indexRef.current.index.applyChangeSet(result.changeSet);
      }
      setProject(result.project);
      setHistory((prev) => pushHistoryRecord(prev, result.record));
      setLastDiagnostics(result.diagnostics);
      setDiagnosticId(null);
      if (nextSelection !== undefined) {
        setSelectionIds(nextSelection);
      }
      return result;
    },
    []
  );

  const withAuthoringDefaults = useCallback((input: StructuralCommand): StructuralCommand => {
    if ((activeSectionId || activeMaterialId) && (input.type === "create-member" || input.type === "create-polyline" || input.type === "generate-structure")) {
      return { ...input, sectionId: input.sectionId ?? activeSectionId, materialId: input.materialId ?? activeMaterialId };
    }
    return input;
  }, [activeSectionId, activeMaterialId]);

  const execute = useCallback(
    (input: StructuralCommand): CommandExecutionResult => {
      if (!project || !model) return { ok: false, error: "unknown-model", diagnostics: [] };
      const result = executeStructuralCommand(project, model.id, withAuthoringDefaults(input));
      if (!result.ok) {
        setLastDiagnostics(result.diagnostics);
        return result;
      }
      let nextSelection: string[] | undefined;
      if (input.type === "delete-section" || input.type === "delete-surface") {
        nextSelection = selectionIds.filter((id) => id !== input.id);
      } else if (input.type === "create-section" || input.type === "update-section" || input.type === "duplicate-section"
        || input.type === "create-surface-section" || input.type === "update-surface-section" || input.type === "delete-surface-section") {
        nextSelection = undefined;
      } else if (input.type === "delete-node" || input.type === "delete-member" || input.type === "delete-entities") {
        nextSelection = [];
      } else if (result.createdIds.length > 0) {
        nextSelection = [result.createdIds[result.createdIds.length - 1]];
      } else if ("id" in input && typeof input.id === "string") {
        nextSelection = [input.id];
      }
      return commitExecution(result, nextSelection);
    },
    [commitExecution, model, project, selectionIds, withAuthoringDefaults]
  );

  const executeTransaction = useCallback(
    (commands: readonly StructuralCommand[], summaryKey = "cmd.transaction"): CommandExecutionResult => {
      if (!project || !model) return { ok: false, error: "unknown-model", diagnostics: [] };
      const result = runStructuralTransaction(project, model.id, commands.map(withAuthoringDefaults), summaryKey);
      if (!result.ok) {
        setLastDiagnostics(result.diagnostics);
        return result;
      }
      const nextSelection = result.createdIds.length && !commands.some(({ type }) => type === "create-section")
        ? [result.createdIds[result.createdIds.length - 1]] : undefined;
      return commitExecution(result, nextSelection);
    },
    [commitExecution, model, project, withAuthoringDefaults]
  );

  /** Backward-compatible V0.2 command helper */
  const command = useCallback(
    (input: StructuralCommand): CommandError | undefined => {
      const result = execute(input);
      return result.ok ? undefined : result.error;
    },
    [execute]
  );

  const undo = useCallback(() => {
    if (!project || !canUndo(history)) return false;
    const res = undoStructuralProject(project, history);
    setProject(res.project);
    setHistory(res.history);
    setSelectionIds([]);
    setDiagnosticId(null);
    const updatedModel = res.project.models.find((m) => m.id === modelId);
    if (updatedModel) {
      indexRef.current = { modelId: updatedModel.id, index: new IncrementalStructuralIndex(updatedModel, res.project.toleranceM) };
    }
    return true;
  }, [history, modelId, project]);

  const redo = useCallback(() => {
    if (!project || !canRedo(history)) return false;
    const res = redoStructuralProject(project, history);
    setProject(res.project);
    setHistory(res.history);
    setSelectionIds([]);
    setDiagnosticId(null);
    const updatedModel = res.project.models.find((m) => m.id === modelId);
    if (updatedModel) {
      indexRef.current = { modelId: updatedModel.id, index: new IncrementalStructuralIndex(updatedModel, res.project.toleranceM) };
    }
    return true;
  }, [history, modelId, project]);

  const setTool = useCallback(
    (tool: ModelerToolId) => {
      setInteraction((prev) => startToolInteraction(prev, tool, selectionIds.length > 0));
    },
    [selectionIds.length]
  );

  const cancelTool = useCallback(() => {
    setInteraction((prev) => cancelInteraction(prev));
  }, []);

  const resolvePoint = useCallback(
    (rawPoint: Vector, screen?: ScreenProjection, distanceM?: number): ResolvedPoint => {
      if (!model) {
        return {
          point: rawPoint,
          rawPoint,
          snap: null,
          constraintApplied: "none",
          connectivityHint: { policy: snap.connectivityPolicy },
        };
      }
      const anchor = interaction.anchorPoints[interaction.anchorPoints.length - 1]?.position;
      const lockedDirection =
        distanceM !== undefined && anchor
          ? {
              unit:
                interaction.lockedDirection?.unit ??
                normalized(subtract(rawPoint, anchor)) ??
                cplane.u,
              distanceM,
            }
          : interaction.lockedDirection;
      return resolveStructuralPoint({
        model,
        rawPoint,
        cplane,
        grid,
        settings: snap,
        index: ensureIndex(),
        anchor,
        screen,
        lockedDirection,
        toleranceM: tolerance,
      });
    },
    [cplane, ensureIndex, grid, interaction.anchorPoints, interaction.lockedDirection, model, snap, tolerance]
  );

  const handleViewportPointerMove = useCallback(
    (rawPoint: Vector | null, screen?: ScreenProjection) => {
      if (!rawPoint) {
        setInteraction((prev) => (prev.hoverPoint ? { ...prev, hoverPoint: null } : prev));
        return;
      }
      const resolved = resolvePoint(rawPoint, screen);
      setInteraction((prev) => ({ ...prev, hoverPoint: resolved }));
    },
    [resolvePoint]
  );

  const resolveOrCreatePointCommand = useCallback(
    (resolved: ResolvedPoint): { nodeId?: string; splitMemberId?: string; point: Vector } => {
      const hint = resolved.connectivityHint;
      if (hint.policy === "connect-existing" && hint.existingNodeId) {
        return { nodeId: hint.existingNodeId, point: resolved.point };
      }
      if (hint.policy === "split-and-connect" && hint.splitMemberId) {
        return { splitMemberId: hint.splitMemberId, point: resolved.point };
      }
      return { point: resolved.point };
    },
    []
  );

  const commitPointInput = useCallback(
    (resolved: ResolvedPoint): CommandError | undefined => {
      if (!model) return "unknown-model";
      const tool = interaction.tool;

      if (tool === "add-node") {
        const id = crypto.randomUUID() as string;
        const label = getNextEntityLabel("N", model.nodes);
        const res = execute({ type: "create-node", id, label, position: resolved.point });
        if (!res.ok) return res.error;
        if (!interaction.repeatMode) {
          setInteraction(createInitialInteractionState());
        }
        return undefined;
      }

      if (tool === "add-member") {
        const picked = resolveOrCreatePointCommand(resolved);
        if (interaction.anchorPoints.length === 0) {
          setInteraction((prev) => ({
            ...prev,
            phase: "AwaitingSecondPoint",
            anchorPoints: [{ position: picked.point, existingNodeId: picked.nodeId, splitMemberId: picked.splitMemberId }],
            statusMessageKey: "prompt.addMemberEnd",
          }));
          return undefined;
        }
        const first = interaction.anchorPoints[0];
        const commands: StructuralCommand[] = [];
        let startNodeId = first.existingNodeId;
        if (!startNodeId) {
          if (first.splitMemberId) {
            const splitRes = execute({
              type: "split-member",
              memberId: first.splitMemberId,
              mode: { kind: "point", point: first.position },
            });
            if (!splitRes.ok) return splitRes.error;
            startNodeId = splitRes.createdIds[0];
          } else {
            startNodeId = crypto.randomUUID() as string;
            commands.push({
              type: "create-node",
              id: startNodeId,
              label: getNextEntityLabel("N", model.nodes),
              position: first.position,
            });
          }
        }
        let endNodeId = picked.nodeId;
        if (!endNodeId) {
          if (picked.splitMemberId) {
            const splitRes = execute({
              type: "split-member",
              memberId: picked.splitMemberId,
              mode: { kind: "point", point: picked.point },
            });
            if (!splitRes.ok) return splitRes.error;
            endNodeId = splitRes.createdIds[0];
          } else {
            endNodeId = crypto.randomUUID() as string;
            const existingPlus = commands.length;
            commands.push({
              type: "create-node",
              id: endNodeId,
              label: getNextEntityLabel("N", [
                ...model.nodes,
                ...Array.from({ length: existingPlus }, (_, i) => ({
                  id: `tmp-${i}`,
                  label: `N${String(model.nodes.length + i + 1).padStart(3, "0")}`,
                  provenance: { origin: "user" as const },
                })),
              ]),
              position: picked.point,
            });
          }
        }
        const memberId = crypto.randomUUID() as string;
        commands.push({
          type: "create-member",
          id: memberId,
          label: getNextEntityLabel("M", model.members),
          startNodeId,
          endNodeId,
        });
        const res = executeTransaction(commands, "cmd.createMember");
        if (!res.ok) return res.error;
        setInteraction((prev) => ({
          ...prev,
          phase: prev.repeatMode ? "AwaitingFirstPoint" : "Completed",
          tool: prev.repeatMode ? "add-member" : "select",
          anchorPoints: [],
          statusMessageKey: prev.repeatMode ? "prompt.addMemberStart" : "prompt.idle",
        }));
        return undefined;
      }

      if (tool === "polyline") {
        const picked = resolveOrCreatePointCommand(resolved);
        const nextEntry: PolylinePointInput = {
          position: picked.point,
          existingNodeId: picked.nodeId,
          splitMemberId: picked.splitMemberId,
        };
        setInteraction((prev) => ({
          ...prev,
          phase: "AwaitingSecondPoint",
          anchorPoints: [...prev.anchorPoints, nextEntry],
          statusMessageKey: "prompt.polylineNext",
        }));
        return undefined;
      }

      if (tool === "move" || tool === "copy") {
        if (!selectionIds.length) return "empty-selection";
        if (interaction.anchorPoints.length === 0) {
          setInteraction((prev) => ({
            ...prev,
            phase: "AwaitingSecondPoint",
            anchorPoints: [{ position: resolved.point }],
            statusMessageKey: "prompt.targetPoint",
          }));
          return undefined;
        }
        const delta = cleanZero(subtract(resolved.point, interaction.anchorPoints[0].position));
        const res = execute({
          type: tool === "move" ? "move-entities" : "copy-entities",
          entityIds: selectionIds,
          delta,
        });
        if (!res.ok) return res.error;
        setInteraction(createInitialInteractionState());
        return undefined;
      }

      if (tool === "rotate") {
        if (!selectionIds.length) return "empty-selection";
        const angleRad = (interaction.rotateAngleDeg * Math.PI) / 180;
        const res = execute({
          type: "rotate-entities",
          entityIds: selectionIds,
          center: resolved.point,
          axis: cplane.normal,
          angleRad,
        });
        if (!res.ok) return res.error;
        setInteraction(createInitialInteractionState());
        return undefined;
      }

      if (tool === "mirror") {
        if (!selectionIds.length) return "empty-selection";
        if (interaction.anchorPoints.length === 0) {
          setInteraction((prev) => ({
            ...prev,
            phase: "AwaitingSecondPoint",
            anchorPoints: [{ position: resolved.point }],
            statusMessageKey: "prompt.mirrorSecond",
          }));
          return undefined;
        }
        const p0 = interaction.anchorPoints[0].position;
        const dir = normalized(subtract(resolved.point, p0));
        if (!dir) return "invalid-plane";
        const planeNormal = normalized([
          cplane.normal[1] * dir[2] - cplane.normal[2] * dir[1],
          cplane.normal[2] * dir[0] - cplane.normal[0] * dir[2],
          cplane.normal[0] * dir[1] - cplane.normal[1] * dir[0],
        ]);
        if (!planeNormal) return "invalid-plane";
        const res = execute({
          type: "mirror-entities",
          entityIds: selectionIds,
          planeOrigin: p0,
          planeNormal,
          keepOriginal: interaction.mirrorKeepOriginal,
        });
        if (!res.ok) return res.error;
        setInteraction(createInitialInteractionState());
        return undefined;
      }

      if (tool === "cplane") {
        const nextAnchors = [...interaction.anchorPoints, { position: resolved.point }];
        if (nextAnchors.length < 3) {
          setInteraction((prev) => ({
            ...prev,
            phase: nextAnchors.length === 1 ? "AwaitingSecondPoint" : "AwaitingReferencePoint",
            anchorPoints: nextAnchors,
          }));
          return undefined;
        }
        const created = createCPlaneFromThreePoints(
          nextAnchors[0].position,
          nextAnchors[1].position,
          nextAnchors[2].position
        );
        if (!created.ok) return "invalid-plane";
        setCPlane(created.cplane);
        setInteraction(createInitialInteractionState());
        return undefined;
      }

      return undefined;
    },
    [cplane.normal, execute, executeTransaction, interaction, model, resolveOrCreatePointCommand, selectionIds, setCPlane]
  );

  const handleViewportPointerClick = useCallback(
    (rawPoint: Vector, screen?: ScreenProjection): CommandError | undefined => {
      const resolved = resolvePoint(rawPoint, screen);
      return commitPointInput(resolved);
    },
    [commitPointInput, resolvePoint]
  );

  const finishPolyline = useCallback(
    (closed = false): CommandError | undefined => {
      if (interaction.tool !== "polyline") return undefined;
      if (interaction.anchorPoints.length < 2) {
        setInteraction(createInitialInteractionState());
        return "invalid-parameters";
      }
      const res = execute({
        type: "create-polyline",
        points: interaction.anchorPoints,
        closed,
      });
      if (!res.ok) return res.error;
      setInteraction(createInitialInteractionState());
      return undefined;
    },
    [execute, interaction.anchorPoints, interaction.tool]
  );

  const undoPolylineSegment = useCallback(() => {
    setInteraction((prev) => undoLastPolylinePoint(prev));
  }, []);

  const updateGeneratorSpec = useCallback((spec: GeneratorSpec) => {
    setInteraction((prev) => ({ ...prev, tool: "generator", phase: "Previewing", generatorSpec: spec }));
  }, []);

  const commitGenerator = useCallback((): CommandError | undefined => {
    if (!interaction.generatorSpec) return "invalid-parameters";
    const res = execute({ type: "generate-structure", spec: interaction.generatorSpec });
    if (!res.ok) return res.error;
    setInteraction(createInitialInteractionState());
    return undefined;
  }, [execute, interaction.generatorSpec]);

  const setCPlanePreset = useCallback(
    (preset: Exclude<CPlanePreset, "custom">) => {
      setCPlane(createPresetCPlane(preset, [0, 0, 0]));
    },
    [setCPlane]
  );

  const offsetActiveCPlane = useCallback(
    (distanceM: number) => {
      setCPlane(offsetCPlane(cplane, distanceM));
    },
    [cplane, setCPlane]
  );

  const alignCPlaneToSelection = useCallback(() => {
    if (!model || !query || !selection) return false;
    const node = query.getNode(selection);
    if (node) {
      setCPlane(alignCPlaneToNode(cplane, node.position, `${cplane.label} @ ${node.label}`));
      return true;
    }
    const member = query.getMember(selection);
    if (member) {
      const nodes = query.getMemberNodes(member.id);
      if (nodes?.[0] && nodes?.[1]) {
        const aligned = alignCPlaneToMember(nodes[0].position, nodes[1].position, query.getMemberFrame(member.id), `CPlane ${member.label}`);
        if (aligned.ok) {
          setCPlane(aligned.cplane);
          return true;
        }
      }
    }
    return false;
  }, [cplane, model, query, selection, setCPlane]);

  const submitCommandBarInput = useCallback(
    (rawInput: string, openLoading?: (action: LoadingCommandId) => void): CommandError | undefined => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        if (interaction.tool === "polyline" && interaction.anchorPoints.length >= 2) {
          return finishPolyline(false);
        }
        return undefined;
      }
      setCommandHistory((prev) => [trimmed, ...prev.filter((item) => item !== trimmed)].slice(0, 30));

      // 1. Check command alias match
      const matched = matchCommandInput(trimmed);
      if (matched) {
        if (isLoadingCommand(matched.id)) {
          if (!openLoading) return "invalid-parameters";
          cancelTool();
          openLoading(matched.id);
          return undefined;
        }
        switch (matched.id) {
          case "undo":
            undo();
            return undefined;
          case "redo":
            redo();
            return undefined;
          case "cancel":
            cancelTool();
            return undefined;
          case "grid":
            setGrid({ ...grid, visible: !grid.visible });
            return undefined;
          case "ortho":
            setSnap((prev) => ({ ...prev, ortho: !prev.ortho }));
            return undefined;
          case "polar":
            setSnap((prev) => ({ ...prev, polar: !prev.polar }));
            return undefined;
          case "osnap":
            setSnap((prev) => ({ ...prev, enabled: !prev.enabled }));
            return undefined;
          case "renumber": {
            const res = execute({ type: "renumber-entities", kind: "both" });
            return res.ok ? undefined : res.error;
          }
          case "group": {
            if (!selectionIds.length) return "empty-selection";
            const id = crypto.randomUUID() as string;
            const count = (model?.groups?.length ?? 0) + 1;
            const res = execute({ type: "create-group", id, label: `G${String(count).padStart(2, "0")}`, entityIds: selectionIds });
            return res.ok ? undefined : res.error;
          }
          default:
            setTool(matched.id);
            return undefined;
        }
      }

      // 2. Parse numeric input (coordinates, relative delta, scalar distance, angle)
      const unit = project?.displayLength ?? "m";
      const parsed = parseNumericInput(trimmed, unit, "global");
      if (!parsed.ok) return "invalid-parameters";

      const anchor = interaction.anchorPoints[interaction.anchorPoints.length - 1]?.position;

      if (parsed.kind === "angle" && interaction.tool === "rotate") {
        setInteraction((prev) => ({ ...prev, rotateAngleDeg: parsed.degrees }));
        if (selectionIds.length > 0 && anchor) {
          const res = execute({
            type: "rotate-entities",
            entityIds: selectionIds,
            center: anchor,
            axis: cplane.normal,
            angleRad: parsed.radians,
          });
          if (!res.ok) return res.error;
          setInteraction(createInitialInteractionState());
        }
        return undefined;
      }

      if (parsed.kind === "distance") {
        if (interaction.tool === "cplane") {
          offsetActiveCPlane(parsed.valueM);
          return undefined;
        }
        if (anchor) {
          const dir =
            (interaction.hoverPoint && normalized(subtract(interaction.hoverPoint.point, anchor))) ||
            cplane.u;
          const pt = cleanZero(add(anchor, scale(dir, parsed.valueM)));
          return commitPointInput({
            point: pt,
            rawPoint: pt,
            snap: null,
            constraintApplied: "direction-lock",
            constraintAxis: dir,
            connectivityHint: { policy: snap.connectivityPolicy },
          });
        }
        return "invalid-parameters";
      }

      if (parsed.kind === "point") {
        // Direct displacement shortcut for Move/Copy with relative @dx;dy;dz
        if ((interaction.tool === "move" || interaction.tool === "copy") && parsed.relative && interaction.anchorPoints.length === 0) {
          if (!selectionIds.length) return "empty-selection";
          const delta = resolveParsedPoint(parsed, cplane, [0, 0, 0]);
          const res = execute({
            type: interaction.tool === "move" ? "move-entities" : "copy-entities",
            entityIds: selectionIds,
            delta,
          });
          if (!res.ok) return res.error;
          setInteraction(createInitialInteractionState());
          return undefined;
        }
        const resolvedVec = resolveParsedPoint(parsed, cplane, anchor);
        return commitPointInput({
          point: resolvedVec,
          rawPoint: resolvedVec,
          snap: null,
          constraintApplied: "none",
          connectivityHint: { policy: snap.connectivityPolicy },
        });
      }

      return "invalid-parameters";
    },
    [
      cancelTool,
      commitPointInput,
      cplane,
      execute,
      finishPolyline,
      grid,
      interaction.anchorPoints,
      interaction.hoverPoint,
      interaction.tool,
      model?.groups?.length,
      offsetActiveCPlane,
      project?.displayLength,
      redo,
      selectionIds,
      setGrid,
      setTool,
      snap.connectivityPolicy,
      undo,
    ]
  );

  const selectConnectedComponent = useCallback(() => {
    if (!model || !selection) return;
    selectEntities(selectConnectedComponentForEntity(model, selection), "replace");
  }, [model, selectEntities, selection]);

  const selectIncidentMembers = useCallback(() => {
    if (!model || !selectionIds.length) return;
    selectEntities(selectIncidentMembersForNodes(model, selectionIds), "replace");
  }, [model, selectEntities, selectionIds]);

  const selectGroupEntities = useCallback(
    (groupId: string) => {
      if (!model) return;
      selectEntities(selectByGroup(model, groupId), "replace");
    },
    [model, selectEntities]
  );

  const invertSelection = useCallback(() => {
    if (!model) return;
    setSelectionIds(invertStructuralSelection(model, selectionIds, selectionFilter));
  }, [model, selectionFilter, selectionIds]);

  const displayLength = useCallback((value: StructuralProject["displayLength"]) => {
    setProject((current) => current && { ...current, displayLength: value });
  }, []);

  const preview = useMemo(
    () => buildInteractionPreview(interaction, model, selectionIds, cplane),
    [cplane, interaction, model, selectionIds]
  );

  return {
    project,
    model,
    sourceId,
    origin,
    query,
    diagnostics,
    lastDiagnostics,
    data,
    selection,
    selectionIds,
    selectionFilter,
    setSelection,
    setSelectionIds,
    setSelectionFilter,
    selectEntities,
    selectConnectedComponent,
    selectIncidentMembers,
    selectGroupEntities,
    invertSelection,
    hovered,
    setHovered,
    diagnosticId,
    setDiagnosticId,
    view,
    setView,
    options,
    setOptions,
    activeSectionId,
    setActiveSectionId: (sectionId: string) => setActiveSection(sectionId ? { modelId, sectionId } : null),
    activeMaterialId,
    setActiveMaterialId: (materialId: string) => setActiveMaterial(materialId ? { modelId, materialId } : null),
    initialBounds,
    open,
    chooseModel,
    command,
    execute,
    executeTransaction,
    displayLength,
    history,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    undoSummary: peekUndo(history),
    redoSummary: peekRedo(history),
    undo,
    redo,
    cplane,
    setCPlane,
    setCPlanePreset,
    offsetActiveCPlane,
    alignCPlaneToSelection,
    grid,
    setGrid,
    snap,
    setSnap,
    interaction,
    setInteraction,
    setTool,
    cancelTool,
    preview,
    resolvePoint,
    handleViewportPointerMove,
    handleViewportPointerClick,
    submitCommandBarInput,
    finishPolyline,
    undoPolylineSegment,
    updateGeneratorSpec,
    commitGenerator,
    commandHistory,
  };
}

export type StructuralWorkspaceController = ReturnType<typeof useStructuralWorkspace>;
