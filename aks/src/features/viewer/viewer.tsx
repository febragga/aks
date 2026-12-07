"use client";

import dynamic from "next/dynamic";
import { Tooltip } from "@base-ui/react/tooltip";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
} from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { modelImportRegistry, type ImportedScene } from "../../lib/geogen/importers/akg-gltf";
import type { ImportProgress } from "../../lib/akg/import";
import { spatialScope } from "../../lib/akg/spatial-reference";
import { useI18n } from "../../lib/akg/i18n/provider";
import { modelFilePattern, readLocalBytes } from "./state/local-model-file";
import { useEditable } from "./state/editable-store";
import { flushInspection, useInspection } from "./state/inspection-store";
import { useInspector, type InspectorTab } from "./state/inspector-store";
import { useInteraction } from "./state/interaction-store";
import { useOrganizationStore } from "./state/organization-store";
import { usePresentation } from "./state/presentation-store";
import { useAppSettings } from "./state/settings-store";
import { useViewerStore } from "./state/viewer-store";
import { useEffectiveVisibility } from "./state/visibility-state";
import { describeTools } from "./state/workspace-registry";
import { copy } from "./copy";
import type { CameraCommand, NavigationMode } from "./scene/viewport";
import { resolveDisplayProfile } from "./scene/display-profiles";
import { CommandPalette } from "./components/command-palette";
import { ViewerContextMenu, type ContextMenuState } from "./components/context-menu";
import { ControlsDialog } from "./components/controls-dialog";
import { AlertIcon, BrandMarkIcon, CloseIcon, FolderOpenIcon } from "./components/icons";
import { MarkupCreationBar, MarkupPanel } from "./components/markup-panel";
import { MeasurementsInspector } from "./components/measurements-inspector";
import { PrecisionPanel, usePrecisionPanel } from "./components/precision-panel";
import { SettingsDialog } from "./components/settings-dialog";
import {
  AnalyticalInventoryPanel,
  GeometryDiagnosticsPanel,
  StructuralInformationPanel,
} from "./components/structural-workspace";
import { toggleColorScheme } from "./components/theme-toggle";
import {
  LeftHierarchyPanel,
  MobileBottomSheet,
  RightPropertiesPanel,
  type RightInspectorContext,
} from "./components/viewer-panels";
import { ViewerToolbar } from "./components/viewer-toolbar";
import { ViewerTopbar } from "./components/viewer-topbar";
import { ViewportTools } from "./components/viewport-tools";
import { IfcExplorer } from "./components/ifc-panels";
import { IfcKnowledgeWorkspace } from "./components/ifc-knowledge-workspace";

const Viewport = dynamic(() => import("./scene/viewport"), { ssr: false });

function createMediaStore(query: string) {
  return {
    subscribe(callback: () => void) {
      const media = window.matchMedia(query);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    getSnapshot() {
      return window.matchMedia(query).matches;
    },
    getServerSnapshot() {
      return false;
    },
  };
}

const desktopLayoutStore = createMediaStore("(min-width: 1024px)");

const AKS_UI_COPY = {
  "pt-BR": {
    openIfc: "Abrir Modelo IFC",
    sampleIfc: "Abrir pórtico estrutural IFC4 (exemplo)",
    dropTitle: "Abra um modelo IFC estrutural",
    dropHint: "Arraste um arquivo .ifc (IFC2x3, IFC4 ou IFC4.3 experimental) ou selecione localmente. Processamento 100% local no navegador.",
    dropActive: "Solte o arquivo .ifc para inspecionar",
    unsupportedFormat:
      "O AKS aceita exclusivamente modelos IFC (.ifc). Formatos como GLB, glTF, 3DM e SKP não são suportados nesta aplicação estrutural.",
    loadingPhase: {
      validation: "Validando cabeçalho STEP IFC...",
      wasm: "Inicializando runtime web-ifc (WASM)...",
      parsing: "Interpretando entidades IFC...",
      extraction: "Extraindo semântica e malhas...",
      normalization: "Normalizando unidades e estrutura...",
      complete: "Concluído",
    } as Record<string, string>,
    cancel: "Cancelar",
    tabDiagnostics: "Diagnóstico",
    visibleShort: "vis.",
  },
  en: {
    openIfc: "Open IFC Model",
    sampleIfc: "Open synthetic IFC4 structural frame",
    dropTitle: "Open a structural IFC model",
    dropHint: "Drop a local .ifc file (IFC2x3, IFC4, or experimental IFC4.3) or browse from your device. 100% local in-browser processing.",
    dropActive: "Drop .ifc file to inspect",
    unsupportedFormat:
      "AKS accepts IFC models (.ifc) exclusively. Formats such as GLB, glTF, 3DM, and SKP are not supported in this structural application.",
    loadingPhase: {
      validation: "Validating IFC STEP header...",
      wasm: "Initializing web-ifc runtime (WASM)...",
      parsing: "Parsing IFC entities...",
      extraction: "Extracting semantics and meshes...",
      normalization: "Normalizing units and hierarchy...",
      complete: "Complete",
    } as Record<string, string>,
    cancel: "Cancel",
    tabDiagnostics: "Diagnostics",
    visibleShort: "vis.",
  },
  fr: {
    openIfc: "Ouvrir un modèle IFC",
    sampleIfc: "Ouvrir le portique structurel IFC4 (exemple)",
    dropTitle: "Ouvrir un modèle structurel IFC",
    dropHint: "Déposez un fichier .ifc local (IFC2x3, IFC4 ou IFC4.3 expérimental) ou sélectionnez-le. Traitement 100 % local dans le navigateur.",
    dropActive: "Déposez le fichier .ifc à inspecter",
    unsupportedFormat:
      "AKS accepte exclusivement les modèles IFC (.ifc). Les formats GLB, glTF, 3DM et SKP ne sont pas pris en charge dans cette application structurelle.",
    loadingPhase: {
      validation: "Validation de l'en-tête STEP IFC...",
      wasm: "Initialisation du moteur web-ifc (WASM)...",
      parsing: "Analyse des entités IFC...",
      extraction: "Extraction sémantique et maillages...",
      normalization: "Normalisation des unités et de la hiérarchie...",
      complete: "Terminé",
    } as Record<string, string>,
    cancel: "Annuler",
    tabDiagnostics: "Diagnostic",
    visibleShort: "vis.",
  },
} as const;

export function Viewer({ initialSample }: { initialSample?: string | null }) {
  const { locale, format, messages } = useI18n();
  const ui = AKS_UI_COPY[locale];

  const isDesktop = useSyncExternalStore(
    desktopLayoutStore.subscribe,
    desktopLayoutStore.getSnapshot,
    desktopLayoutStore.getServerSnapshot
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const loadedRef = useRef<ImportedScene | null>(null);

  const [loaded, setLoaded] = useState<ImportedScene | null>(null);
  const [loading, setLoading] = useState<{ name: string; progress: ImportProgress } | null>(null);
  const [loadTimeMs, setLoadTimeMs] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [navMode, setNavMode] = useState<NavigationMode>("orbit");
  const [command, setCommand] = useState<CameraCommand>({ kind: "fit", seq: 0 });
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [markupBarOpen, setMarkupBarOpen] = useState(false);

  const sceneGraph = useViewerStore((s) => s.sceneGraph);
  const workspace = useViewerStore((s) => s.workspace);
  const selectedIds = useViewerStore((s) => s.selectedIds);
  const hoveredId = useViewerStore((s) => s.hoveredId);
  const isolatedIds = useViewerStore((s) => s.isolatedIds);
  const multiSelectMode = useViewerStore((s) => s.multiSelectMode);
  const { hidden: hiddenIds, visible: visibleComponentIds } = useEffectiveVisibility();

  const inspectionTool = useInspection((s) => s.tool);
  const inspectorTab = useInspector((s) => s.tab);
  const setInspectorTab = useInspector((s) => s.setTab);
  const display = usePresentation((s) => s.display);
  const profile = resolveDisplayProfile(display);
  const precisionPanel = usePrecisionPanel();

  const hasVisibilityOverrides =
    hiddenIds.length > 0 || isolatedIds !== null || Object.keys(useViewerStore.getState().filters).length > 0;

  const triggerCamera = useCallback((next: CameraCommand) => {
    setCommand((prev) => ({ ...next, seq: (prev.seq ?? 0) + 1 }));
  }, []);

  const handleFrameIds = useCallback(
    (ids?: string[]) => {
      triggerCamera({ kind: "fit", targetIds: ids && ids.length ? ids : undefined });
    },
    [triggerCamera]
  );

  const bindLoadedScene = useCallback((scene: ImportedScene, elapsedMs: number) => {
    const previous = loadedRef.current;
    loadedRef.current = scene;
    setLoaded(scene);
    setLoadTimeMs(elapsedMs);
    setErrorMessage(null);
    setContextLost(false);
    useViewerStore.getState().setSceneGraph(scene.sceneGraph, scene);
    useOrganizationStore.getState().initializeForRevision(scene.sceneGraph, {
      key: scene.binarySha256 ?? scene.sceneGraph.fileName,
      projectId: scene.sceneGraph.fileName,
      revisionId: scene.sceneGraph.revisionId,
      modelSha256: scene.binarySha256 ?? null,
    });
    useInspection.getState().load(scene);
    useEditable.getState().load(spatialScope(scene));
    useAppSettings.getState().evaluateLargeModel(
      scene.sceneGraph.totalTriangles,
      scene.sceneGraph.componentOrder.length,
      scene.complexity
    );
    if (previous && previous !== scene) {
      flushInspection();
      previous.dispose();
    }
    triggerCamera({ kind: "reset" });
  }, [triggerCamera]);

  const openIfcBuffer = useCallback(
    async (name: string, bytes: ArrayBuffer) => {
      activeAbortRef.current?.abort();
      const abort = new AbortController();
      activeAbortRef.current = abort;
      setErrorMessage(null);
      setLoading({ name, progress: { phase: "validation", fraction: 0.05 } });
      const started = performance.now();
      try {
        const scene = await modelImportRegistry.open(
          { name, bytes },
          {
            signal: abort.signal,
            onProgress: (progress) => setLoading({ name, progress }),
          }
        );
        if (abort.signal.aborted) {
          scene.dispose();
          return;
        }
        bindLoadedScene(scene, performance.now() - started);
      } catch (error) {
        if (!abort.signal.aborted) {
          setErrorMessage(error instanceof Error ? error.message : String(error));
        }
      } finally {
        if (activeAbortRef.current === abort) {
          activeAbortRef.current = null;
          setLoading(null);
        }
      }
    },
    [bindLoadedScene]
  );

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;
      const target = files[0];
      if (!modelFilePattern.test(target.name)) {
        setErrorMessage(ui.unsupportedFormat);
        return;
      }
      const abort = new AbortController();
      activeAbortRef.current?.abort();
      activeAbortRef.current = abort;
      try {
        setLoading({ name: target.name, progress: { phase: "validation", fraction: 0.02 } });
        const bytes = await readLocalBytes(target, abort.signal);
        await openIfcBuffer(target.name, bytes);
      } catch (error) {
        if (!abort.signal.aborted) {
          setErrorMessage(error instanceof Error ? error.message : String(error));
          setLoading(null);
        }
      }
    },
    [openIfcBuffer, ui.unsupportedFormat]
  );

  const handleLoadSampleIfc = useCallback(async () => {
    try {
      setErrorMessage(null);
      setLoading({ name: "aks-structural-frame.ifc", progress: { phase: "validation", fraction: 0.05 } });
      const res = await fetch("/samples/aks-structural-frame.ifc");
      if (!res.ok) throw new Error(`Falha ao carregar exemplo IFC (${res.status}).`);
      const bytes = await res.arrayBuffer();
      await openIfcBuffer("aks-structural-frame.ifc", bytes);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      setLoading(null);
    }
  }, [openIfcBuffer]);

  useEffect(() => {
    const querySample =
      initialSample ??
      (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("sample") : null);
    if (querySample !== "frame") return;
    const timer = window.setTimeout(() => {
      void handleLoadSampleIfc();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialSample, handleLoadSampleIfc]);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      flushInspection();
      loadedRef.current?.dispose();
      loadedRef.current = null;
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }
      if (typing) return;
      if (e.key === "Escape") {
        setContextMenu(null);
        if (focusMode) setFocusMode(false);
        else if (inspectionTool !== "selection") useInspection.getState().setTool("selection");
        else useViewerStore.getState().clearSelection();
      } else if (e.key === "[") {
        setLeftOpen((v) => !v);
      } else if (e.key === "]") {
        setRightOpen((v) => !v);
      } else if (e.key === "?") {
        setHelpOpen((v) => !v);
      } else if (e.key === ",") {
        setSettingsOpen((v) => !v);
      } else if (e.key.toLowerCase() === "f" && loaded) {
        triggerCamera({ kind: "fit", targetIds: selectedIds.length ? selectedIds : undefined });
      } else if (e.key.toLowerCase() === "r" && loaded) {
        triggerCamera({ kind: "reset" });
      } else if (e.key.toLowerCase() === "h" && selectedIds.length) {
        useViewerStore.getState().hideIds(selectedIds);
      } else if (e.key.toLowerCase() === "i" && selectedIds.length) {
        useViewerStore.getState().isolateIds(selectedIds);
      } else if (e.key.toLowerCase() === "a" && loaded) {
        useViewerStore.getState().showAll();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusMode, inspectionTool, loaded, selectedIds, triggerCamera]);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    if (!dragActive) setDragActive(true);
  };
  const handleDragLeave = (e: DragEvent) => {
    if (e.currentTarget === e.target) setDragActive(false);
  };
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
  };

  const tools = useMemo(
    () => (loaded ? describeTools(loaded.sceneGraph, loaded.capabilities, inspectionTool) : []),
    [loaded, inspectionTool]
  );
  const canBoxSelect = tools.some((t) => t.id === "box-select" && t.available);
  const canMeasure = tools.some((t) => t.id === "measure" && t.available);
  const canPrecision = tools.some((t) => t.id === "precision" && t.available);

  const rightContext: RightInspectorContext = useMemo(
    () => ({
      activeTab: inspectorTab,
      onTabChange: (tab: InspectorTab) => setInspectorTab(tab),
      tabs: [
        { id: "properties", label: copy.panelProperties },
        { id: "markup", label: messages.viewer.panels.markups },
        { id: "measurements", label: messages.viewer.panels.measurements },
      ],
      markupContent: loaded ? <MarkupPanel model={loaded} close={() => setInspectorTab("properties")} /> : null,
      measurementsContent: loaded ? <MeasurementsInspector loaded={loaded} onFit={handleFrameIds} /> : null,
    }),
    [handleFrameIds, inspectorTab, loaded, messages.viewer.panels.markups, messages.viewer.panels.measurements, setInspectorTab]
  );

  const leftWorkspaceBody = useMemo(() => {
    if (!loaded) return null;
    if (workspace === "structural") {
      return <StructuralInformationPanel model={loaded} onFrameIds={handleFrameIds} />;
    }
    if (workspace === "analytical") {
      return <AnalyticalInventoryPanel model={loaded} />;
    }
    if (workspace === "bim") {
      return (
        <div className="aks-workspace-pane">
          <IfcKnowledgeWorkspace model={loaded} />
          <details className="aks-disclosure">
            <summary>Filtros IFC</summary>
            <IfcExplorer model={loaded} />
          </details>
        </div>
      );
    }
    if (workspace === "inspect") {
      return <GeometryDiagnosticsPanel model={loaded} />;
    }
    return null;
  }, [handleFrameIds, loaded, workspace]);

  const formatLabel = loaded?.ifc?.schema ?? (loaded ? "IFC" : undefined);
  const experimentalImport = Boolean(loaded?.ifc?.schema.toUpperCase().startsWith("IFC4X3"));
  const modeBackground =
    display.mode === "blueprint"
      ? "blueprint"
      : display.mode === "mono"
        ? "mono"
        : profile.background ?? undefined;

  return (
    <Tooltip.Provider delay={320}>
      <div
        className={`gg-app ${focusMode ? "gg-app--focus" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".ifc,application/octet-stream"
          hidden
          aria-hidden="true"
          onChange={(e) => {
            if (e.currentTarget.files?.length) void handleFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />

        {!focusMode && (
          <ViewerTopbar
            modelName={loaded?.sceneGraph.fileName}
            formatLabel={formatLabel}
            experimentalImport={experimentalImport}
            isBusy={Boolean(loading)}
            leftOpen={leftOpen}
            rightOpen={rightOpen}
            onToggleLeft={() => setLeftOpen((v) => !v)}
            onToggleRight={() => setRightOpen((v) => !v)}
            onOpenFile={() => fileInputRef.current?.click()}
            onLoadSampleIfc={() => void handleLoadSampleIfc()}
            onOpenHelp={() => setHelpOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenCommand={() => setCommandOpen(true)}
            onEnterFocusMode={() => setFocusMode(true)}
          />
        )}

        {errorMessage && (
          <div className="gg-banner gg-banner--error" role="alert">
            <AlertIcon size={15} aria-hidden="true" />
            <span>{errorMessage}</span>
            <button
              type="button"
              className="gg-btn gg-btn--ghost gg-btn--icon-sm"
              aria-label={copy.controlsClose}
              onClick={() => setErrorMessage(null)}
            >
              <CloseIcon size={13} />
            </button>
          </div>
        )}

        <main className="gg-workspace">
          <Group orientation="horizontal" className="gg-panel-group">
            {loaded && leftOpen && isDesktop && !focusMode && (
              <>
                <Panel defaultSize="24%" minSize="18%" maxSize="42%" className="gg-resizable-panel">
                  {leftWorkspaceBody ? (
                    <aside className="gg-drawer gg-drawer--left" aria-label="Workspace Estrutural">
                      {leftWorkspaceBody}
                    </aside>
                  ) : (
                    <LeftHierarchyPanel
                      onFrameIds={handleFrameIds}
                      onClose={() => setLeftOpen(false)}
                      onOpenContextMenu={(state) => setContextMenu(state)}
                    />
                  )}
                </Panel>
                <Separator className="gg-resize-handle" />
              </>
            )}

            <Panel minSize="40%" className="gg-resizable-panel gg-resizable-panel--viewport">
              <div
                className="gg-viewport"
                data-mode-background={modeBackground}
                data-background={display.background}
              >
                {loaded && (
                  <>
                    <Viewport
                      scenePackage={loaded}
                      command={command}
                      mode={navMode}
                      selectedIds={selectedIds}
                      hoveredId={hoveredId}
                      hiddenIds={hiddenIds}
                      isolatedIds={isolatedIds}
                      multiSelectMode={multiSelectMode}
                      onSelect={(id, opts) => {
                        if (!id) useViewerStore.getState().clearSelection();
                        else useViewerStore.getState().select(id, opts.multi ? "toggle" : "replace");
                      }}
                      onHover={(id) => useViewerStore.getState().setHoveredId(id)}
                      onContextMenu={(id, x, y) => {
                        const targetIds = id ? [id] : selectedIds;
                        const label = id ? loaded.sceneGraph.components[id]?.name ?? id : loaded.sceneGraph.fileName;
                        setContextMenu({ targetIds, label, x, y });
                      }}
                      onContextLost={() => setContextLost(true)}
                      fallback={
                        <div className="gg-empty">
                          <AlertIcon size={24} />
                          <p>Contexto WebGL indisponível neste dispositivo.</p>
                        </div>
                      }
                    />

                    <ViewportTools
                      loaded={loaded}
                      loadTime={loadTimeMs}
                      onFit={handleFrameIds}
                      onReset={() => triggerCamera({ kind: "reset" })}
                    />

                    <ViewerToolbar
                      mode={navMode}
                      activeTool={inspectionTool}
                      disabled={contextLost}
                      precision={canPrecision ? <PrecisionPanel loaded={loaded} onFit={handleFrameIds} /> : undefined}
                      precisionOpen={precisionPanel.open}
                      status={
                        <div className="gg-viewport-status gg-mono gg-tabular" aria-live="polite">
                          <span>
                            {format.integer(visibleComponentIds.length)} {ui.visibleShort}
                          </span>
                          {loaded.sceneGraph.sourceUnit && (
                            <span style={{ color: "var(--gg-text-secondary)" }}>· {loaded.sceneGraph.sourceUnit}</span>
                          )}
                        </div>
                      }
                      contextTray={
                        markupBarOpen ? (
                          <MarkupCreationBar onClose={() => setMarkupBarOpen(false)} />
                        ) : undefined
                      }
                      onMarkup={() => {
                        setMarkupBarOpen((prev) => {
                          const next = !prev;
                          if (next) {
                            setInspectorTab("markup");
                            setRightOpen(true);
                          }
                          return next;
                        });
                      }}
                      markupOpen={markupBarOpen}
                      canBoxSelect={canBoxSelect}
                      canMeasure={canMeasure}
                      canPrecisionMeasure={canPrecision}
                      canConventionalMeasure={canMeasure}
                      multiSelectMode={multiSelectMode}
                      selectedCount={selectedIds.length}
                      hasVisibilityOverrides={hasVisibilityOverrides}
                      explodeOpen={false}
                      explodeActive={false}
                      onModeChange={(nextMode) => {
                        setNavMode(nextMode);
                        useInspection.getState().setTool("navigate");
                      }}
                      onSelectTool={(tool) => useInspection.getState().setTool(tool)}
                      onBoxSelectWithOperation={(operation) => {
                        useInteraction.setState({ operation });
                        useInspection.getState().setTool("box");
                      }}
                      onSelectAllInView={() => useInteraction.getState().context("all")}
                      onInvertSelection={() => {
                        if (!sceneGraph) return;
                        const selectedSet = new Set(selectedIds);
                        useViewerStore
                          .getState()
                          .selectMany(visibleComponentIds.filter((id) => !selectedSet.has(id)));
                      }}
                      onToggleMultiSelect={() =>
                        useViewerStore.getState().setMultiSelectMode(!multiSelectMode)
                      }
                      onHideSelected={() => useViewerStore.getState().hideIds(selectedIds)}
                      onIsolateSelected={() => useViewerStore.getState().isolateIds(selectedIds)}
                      onShowAll={() => useViewerStore.getState().showAll()}
                      onClearSelection={() => useViewerStore.getState().clearSelection()}
                      onToggleMeasure={() => {
                        const next =
                          inspectionTool === "precision" || inspectionTool === "measure"
                            ? "selection"
                            : canPrecision
                              ? "precision"
                              : "measure";
                        useInspection.getState().setTool(next);
                        if (next !== "selection") {
                          setInspectorTab("measurements");
                          setRightOpen(true);
                        }
                      }}
                      onCommand={(cmd) => triggerCamera(cmd)}
                    />
                  </>
                )}

                {!loaded && !loading && (
                  <div className="aks-empty-stage">
                    <div className="aks-empty-card">
                      <BrandMarkIcon width={44} height={44} />
                      <h2>{ui.dropTitle}</h2>
                      <p>{ui.dropHint}</p>
                      <div className="aks-empty-actions">
                        <button
                          type="button"
                          className="gg-btn gg-btn--primary"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <FolderOpenIcon size={15} strokeWidth={1.8} aria-hidden="true" />
                          <span>{ui.openIfc}</span>
                        </button>
                        <button
                          type="button"
                          className="gg-btn gg-btn--secondary"
                          onClick={() => void handleLoadSampleIfc()}
                        >
                          <span>{ui.sampleIfc}</span>
                        </button>
                      </div>
                      <p className="aks-empty-formats gg-mono">
                        IFC2x3 · IFC4 · IFC4.3 (experimental)
                      </p>
                    </div>
                  </div>
                )}

                {loading && (
                  <div className="aks-loading-overlay" role="status" aria-live="polite">
                    <div className="aks-loading-card">
                      <BrandMarkIcon width={36} height={36} />
                      <strong className="gg-mono">{loading.name}</strong>
                      <span>
                        {ui.loadingPhase[loading.progress.phase] ?? loading.progress.phase}
                      </span>
                      <button
                        type="button"
                        className="gg-btn gg-btn--ghost gg-btn--sm"
                        onClick={() => activeAbortRef.current?.abort()}
                      >
                        {ui.cancel}
                      </button>
                    </div>
                  </div>
                )}

                {dragActive && (
                  <div className="gg-dropzone-overlay" aria-hidden="true">
                    <div className="gg-dropzone-card">
                      <BrandMarkIcon width={32} height={32} />
                      <p>{ui.dropActive}</p>
                    </div>
                  </div>
                )}

                {focusMode && (
                  <button
                    type="button"
                    className="gg-btn gg-btn--elevated gg-focus-exit"
                    onClick={() => setFocusMode(false)}
                  >
                    <CloseIcon size={14} /> {messages.navigation.camera.focusModeExit}
                  </button>
                )}
              </div>
            </Panel>

            {loaded && rightOpen && isDesktop && !focusMode && (
              <>
                <Separator className="gg-resize-handle" />
                <Panel defaultSize="24%" minSize="18%" maxSize="42%" className="gg-resizable-panel">
                  <RightPropertiesPanel
                    onFrameIds={handleFrameIds}
                    onClose={() => setRightOpen(false)}
                    inspector={rightContext}
                  />
                </Panel>
              </>
            )}
          </Group>

          {loaded && !isDesktop && !focusMode && (
            <MobileBottomSheet
              activeTab={leftOpen ? "structure" : rightOpen ? "properties" : null}
              onTabChange={(tab) => {
                setLeftOpen(tab === "structure");
                setRightOpen(tab === "properties");
              }}
              onFrameIds={handleFrameIds}
              onOpenContextMenu={(state) => setContextMenu(state)}
              onClose={() => {
                setLeftOpen(false);
                setRightOpen(false);
              }}
              inspector={rightContext}
            />
          )}
        </main>

        <CommandPalette
          open={commandOpen}
          onOpenChange={setCommandOpen}
          hasModel={Boolean(loaded)}
          isLost={contextLost}
          isBusy={Boolean(loading)}
          hasSelection={selectedIds.length > 0}
          hasVisibilityOverrides={hasVisibilityOverrides}
          onOpenFile={() => fileInputRef.current?.click()}
          onLoadSampleIfc={() => void handleLoadSampleIfc()}
          onFit={() => handleFrameIds(selectedIds)}
          onReset={() => triggerCamera({ kind: "reset" })}
          onSetOrbit={() => {
            setNavMode("orbit");
            useInspection.getState().setTool("navigate");
          }}
          onSetPan={() => {
            setNavMode("pan");
            useInspection.getState().setTool("navigate");
          }}
          onHideSelected={() => useViewerStore.getState().hideIds(selectedIds)}
          onIsolateSelected={() => useViewerStore.getState().isolateIds(selectedIds)}
          onShowAll={() => useViewerStore.getState().showAll()}
          onClearSelection={() => useViewerStore.getState().clearSelection()}
          onToggleMultiSelect={() => useViewerStore.getState().setMultiSelectMode(!multiSelectMode)}
          onToggleLeft={() => setLeftOpen((v) => !v)}
          onToggleRight={() => setRightOpen((v) => !v)}
          onToggleFocus={() => setFocusMode((v) => !v)}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleTheme={() => toggleColorScheme()}
        />

        <ControlsDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
        <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        {contextMenu && (
          <ViewerContextMenu
            state={contextMenu}
            sceneGraph={sceneGraph}
            onClose={() => setContextMenu(null)}
            onFrameIds={handleFrameIds}
          />
        )}
      </div>
    </Tooltip.Provider>
  );
}
