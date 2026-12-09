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
import { ProjectExplorer, ProjectInspector } from "./components/structural-project";
import {
  ModelerCommandBar,
  ModelerContextPanel,
  ModelerStatusBar,
  ModelerToolbar,
} from "./components/structural-modeler-ui";
import { downloadFile } from "./components/download-file";
import { structuralCopy } from "./structural-copy";
import { getSectionCopy } from "./section-copy";
import { SectionLibrary } from "./components/section-library";
import { MaterialLibrary } from "./components/material-library";
import { LoadingControls, LoadWorkspace, type LoadingPreview, type LoadingTab, type LoadingView,
  type LoadEditorKind } from "./components/load-workspace";
import { queryProjectLoads } from "../../lib/aks/structural/loads/query";
import { loadExample, loadExampleIds, type LoadExampleId } from "../../lib/aks/structural/loads/examples";
import { loadCopy } from "./load-copy";
import type { LoadSceneInput } from "./scene/load-layer";
import { materialCopy } from "./material-copy";
import { isImportedMaterial } from "../../lib/aks/structural/materials/library";
import { useStructuralWorkspace } from "./state/structural-workspace";
import { projectViewport } from "./scene/structural-scene";
import { structuralMaterialColor, structuralSectionColor } from "./scene/physical-sections-layer";
import { evaluateSection, hasSectionGeometry } from "../../lib/aks/structural/sections/engine";
import type { StructuralCommand } from "../../lib/aks/structural/commands";
import { exampleIds, structuralExample, type StructuralExample } from "../../lib/aks/structural/examples";
import { structuralProjectFromIfc } from "../../lib/aks/structural/ifc-adapter";
import { newStructuralProject, type SourceReference, type StructuralProject } from "../../lib/aks/structural/model";
import { deserializeStructuralProject, serializeStructuralProject, structuralFileLimit } from "../../lib/aks/structural/serialization";

const Viewport = dynamic(() => import("./scene/viewport"), { ssr: false });
const IFC_SAMPLES = { frame: "aks-structural-frame.ifc", analytical: "aks-analytical-frame.ifc", physical: "aks-physical-frame.ifc" } as const;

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
  const { copy: sc } = getSectionCopy(locale);
  const [sectionDialog, setSectionDialog] = useState<{ modelId: string; sectionId?: string } | null>(null);
  const [materialDialog, setMaterialDialog] = useState<{ modelId: string; materialId?: string } | null>(null);
  const [loadDialog, setLoadDialog] = useState<{ modelId: string; tab: LoadingTab; kind?: LoadEditorKind; id?: string } | null>(null);
  const [loadingState, setLoadingState] = useState<LoadingView & { modelId?: string }>({ caseId: "", scale: 1, labels: false, visible: true });
  const [loadingPreview, setLoadingPreview] = useState<LoadingPreview>();
  const [physicalSource, setPhysicalSource] = useState<{ modelId?: string; source: "original" | "derived" | "overlay" }>();
  const ui = AKS_UI_COPY[locale];
  const c = structuralCopy[locale];
  const mat = materialCopy(locale);
  const structure = useStructuralWorkspace();
  const openStructure = structure.open;
  const { view: structuralViewType, selection: structuralSelection, setSelection: setStructuralSelection } = structure;

  const isDesktop = useSyncExternalStore(
    desktopLayoutStore.subscribe,
    desktopLayoutStore.getSnapshot,
    desktopLayoutStore.getServerSnapshot
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const startedQuery = useRef<string | null>(null);
  const manuallyToggled = useRef(false);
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
  const handleContextLost = useCallback(() => setContextLost(true), []);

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
    useInspection.getState().setTool("selection");
    triggerCamera({ kind: "reset" });
  }, [triggerCamera, setErrorMessage]);

  const openNative = useCallback((project: StructuralProject) => {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setLoading(null);
    openStructure(project, false);
    bindLoadedScene(projectViewport(project), 0);
    if (!desktopLayoutStore.getSnapshot()) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, [bindLoadedScene, openStructure, setLeftOpen, setRightOpen]);

  const createProject = useCallback(() => {
    manuallyToggled.current = true;
    openNative(newStructuralProject(c.newProject));
  }, [c.newProject, openNative]);

  function projectError(error: unknown, fallback: "project-open" | "project-save") {
    const code = error instanceof Error ? error.message : "";
    setErrorMessage(Object.hasOwn(c.errors, code) ? c.errors[code as keyof typeof c.errors] : c.errors[fallback]);
  }

  async function openProjectFile(file: File) {
    manuallyToggled.current = true;
    activeAbortRef.current?.abort();
    const abort = new AbortController();
    activeAbortRef.current = abort;
    setLoading(null);
    setErrorMessage(null);
    try {
      if (file.size > structuralFileLimit) throw new Error("project-size");
      const content = await file.text();
      if (!abort.signal.aborted) openNative(deserializeStructuralProject(content));
    } catch (error) {
      if (!abort.signal.aborted) projectError(error, "project-open");
    } finally {
      if (activeAbortRef.current === abort) activeAbortRef.current = null;
    }
  }

  function saveProject() {
    if (!structure.project) return;
    try {
      const filename = structure.project.name.replace(/\.ifc$/i, "").replace(/[^\p{L}\p{N} ._-]/gu, "_");
      const blob = new Blob([serializeStructuralProject(structure.project)], { type: "application/json" });
      downloadFile(blob, filename + ".aks.json");
    } catch (error) {
      projectError(error, "project-save");
    }
  }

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
        try {
          if (scene.ifc) {
            const project = structuralProjectFromIfc(scene.ifc, { name, sha256: scene.data.source.sha256,
              fallbackId: scene.data.scope.modelId, crs: scene.data.source.crs, hasPhysical: scene.ifc.rendered > 0 });
            openStructure(project, scene.ifc.rendered > 0, scene.ifc.originMeters, project.sources[0].id);
          }
          bindLoadedScene(scene, performance.now() - started);
        } catch (error) {
          scene.dispose();
          throw error;
        }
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
    [bindLoadedScene, openStructure, setErrorMessage]
  );

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;
      const target = files[0];
      manuallyToggled.current = true;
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
    [openIfcBuffer, ui.unsupportedFormat, setErrorMessage]
  );

  const handleLoadSampleIfc = useCallback(async (sample: keyof typeof IFC_SAMPLES = "frame") => {
    activeAbortRef.current?.abort();
    const abort = new AbortController();
    activeAbortRef.current = abort;
    const name = IFC_SAMPLES[sample];
    try {
      setErrorMessage(null);
      setLoading({ name, progress: { phase: "validation", fraction: 0.05 } });
      const res = await fetch("/samples/" + name, { signal: abort.signal });
      if (!res.ok) throw new Error(`Falha ao carregar exemplo IFC (${res.status}).`);
      const bytes = await res.arrayBuffer();
      if (!abort.signal.aborted) await openIfcBuffer(name, bytes);
    } catch (error) {
      if (!abort.signal.aborted) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
        setLoading(null);
      }
    } finally {
      if (activeAbortRef.current === abort) activeAbortRef.current = null;
    }
  }, [openIfcBuffer, setErrorMessage]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const querySample = initialSample ?? params.get("sample");
    const mode = params.get("project");
    const example = params.get("example") as StructuralExample | null;
    const loadingExample = params.get("load-example") as LoadExampleId | null;
    const withSections = params.get("sections") === "1";
    const withMaterials = params.get("materials") === "1";
    const key = JSON.stringify([querySample, mode, example, loadingExample, withSections, withMaterials]);
    if (startedQuery.current === key || manuallyToggled.current) return;
    const timer = window.setTimeout(() => {
      startedQuery.current = key;
      if (mode === "new") createProject();
      else if (loadingExample && loadExampleIds.includes(loadingExample)) {
        const loaded = loadExample(loadingExample, loadCopy(locale).example(loadingExample));
        openNative(loaded);
        const model = loaded.models[0];
        setLoadingState({ caseId: "case:" + model.loadCases[0].id, scale: 1, labels: false, visible: true, modelId: model.id });
      }
      else if (example && exampleIds.includes(example)) openNative(structuralExample(example, c.examples[example], withSections, withMaterials));
      else if (querySample && Object.hasOwn(IFC_SAMPLES, querySample)) void handleLoadSampleIfc(querySample as keyof typeof IFC_SAMPLES);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialSample, handleLoadSampleIfc, createProject, c.examples, locale, openNative]);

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
      if (structuralViewType === "analytical" && (e.ctrlKey || e.metaKey)) {
        const lower = e.key.toLowerCase();
        if (lower === "z" && !e.shiftKey) {
          e.preventDefault();
          structure.undo();
          return;
        }
        if (lower === "y" || (lower === "z" && e.shiftKey)) {
          e.preventDefault();
          structure.redo();
          return;
        }
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        setContextMenu(null);
        if (focusMode) setFocusMode(false);
        else if (structuralViewType === "analytical" && structure.interaction.tool !== "select") {
          structure.cancelTool();
        } else if (inspectionTool !== "selection") useInspection.getState().setTool("selection");
        else if (structuralViewType === "analytical") setStructuralSelection(null);
        else useViewerStore.getState().clearSelection();
      } else if (e.key === "Enter" && structuralViewType === "analytical" && structure.interaction.tool === "polyline") {
        e.preventDefault();
        const err = structure.finishPolyline(false);
        setErrorMessage(err ? c.errors[err] : null);
      } else if (e.key === "[") {
        setLeftOpen((v) => !v);
      } else if (e.key === "]") {
        setRightOpen((v) => !v);
      } else if (e.key === "?") {
        setHelpOpen((v) => !v);
      } else if (e.key === ",") {
        setSettingsOpen((v) => !v);
      } else if (e.key.toLowerCase() === "f" && loaded) {
        triggerCamera({ kind: "fit", targetIds: structuralViewType === "analytical"
          ? structuralSelection ? [structuralSelection] : undefined : selectedIds.length ? selectedIds : undefined });
      } else if (e.key.toLowerCase() === "r" && loaded) {
        triggerCamera({ kind: "reset" });
      } else if (structuralViewType === "analytical") {
        const key = e.key.toLowerCase();
        if (key === "v") structure.setTool("select");
        else if (key === "n") structure.setTool("add-node");
        else if (key === "b") structure.setTool("add-member");
        else if (key === "p") structure.setTool("polyline");
        else if (key === "g") structure.setTool("move");
        else if (key === "c") structure.setTool("copy");
        else if (key === "s") structure.setTool("split");
        else if (key === "j") structure.setTool("merge");
        else if (e.key === "Delete" || e.key === "Backspace") {
          if (structure.selectionIds.length > 0) structure.setTool("delete");
        }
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
  }, [c.errors, focusMode, inspectionTool, loaded, selectedIds, structure, triggerCamera, structuralViewType, structuralSelection, setStructuralSelection]);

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

  const analytical = structure.view === "analytical";
  const hasPhysical = Boolean(loaded?.ifc?.rendered);
  const source = !hasPhysical ? "derived" : physicalSource && physicalSource.modelId === structure.model?.id ? physicalSource.source : "original";
  const derivedPhysical = !analytical && source !== "original" && Boolean(structure.data?.points.length);
  const structuralView = analytical || derivedPhysical;
  const { model: loadingModel, project: loadingProject } = structure;
  const loadingView = useMemo<LoadingView>(() => loadingState.modelId === structure.model?.id ? loadingState
    : { caseId: "", scale: 1, labels: false, visible: true }, [loadingState, structure.model?.id]);
  const loadScene = useMemo<LoadSceneInput | undefined>(() => {
    const model = loadingModel, project = loadingProject;
    if (!model || !project || !structuralView) return;
    const { visible, caseId, scale, labels } = loadingView;
    const preview = loadDialog?.modelId === model.id ? loadingPreview : undefined;
    if (!visible && !preview) return;
    const query = queryProjectLoads(project, model);
    const combination = caseId.startsWith("combination:") ? model.combinations.find(({ id }) => id === caseId.slice(12)) : undefined;
    const entries = !visible || !caseId ? [] : combination ? query.forCombination(combination).entries
      : query.forCase(caseId.startsWith("case:") ? caseId.slice(5) : undefined).entries;
    const names = new Map(model.loads.map(({ id, label }) => [id, label]));
    return { model, scale, labels, combined: Boolean(combination),
      supports: [...(visible ? model.supports : []), ...(preview?.supports ?? [])],
      releases: [...(visible ? model.releases : []), ...(preview?.releases ?? [])],
      actions: [...entries.map((item) => ({ ...item, label: names.get(item.evaluation.loadId) })),
        ...(preview?.evaluations ?? []).map((evaluation) => ({ evaluation, factor: 1 }))] };
  }, [loadingModel, loadingProject, structuralView, loadingView, loadDialog?.modelId, loadingPreview]);
  const canChoosePhysicalSource = hasPhysical && Boolean(structure.model?.members.length);
  const fallbackMembers = useMemo(() => Boolean(structure.model?.members.some(({ id }) => {
    const section = structure.query?.getMemberSection(id);
    return !section || !hasSectionGeometry(evaluateSection(section));
  })), [structure.model, structure.query]);
  const structuralViewOptions = useMemo(() => ({
    ...structure.options,
    sectionFilter: structure.options.sectionFilter === "" || structure.model?.sections.some(({ id }) => id === structure.options.sectionFilter)
      ? structure.options.sectionFilter : undefined,
    materialFilter: structure.options.materialFilter === "" || structure.model?.materials.some(({ id }) => id === structure.options.materialFilter)
      ? structure.options.materialFilter : undefined,
    unassignedLabel: sc.unassigned,
    ...(derivedPhysical ? { nodes: false, references: false, axes: false } : {}),
  }), [structure.options, structure.model?.sections, structure.model?.materials, sc.unassigned, derivedPhysical]);
  const activePhysical = selectedIds.length === 1 ? loaded?.ifc?.componentToExpress.get(selectedIds[0]) : undefined;
  const models = structure.project?.models;
  const boundSourceId = structure.sourceId;
  const physicalIndex = useMemo(() => {
    const index = new Map<number, { analyticalId: string; modelId: string; label?: string; modelLabel: string }[]>();
    if (!boundSourceId || !models) return index;
    for (const model of models) {
      const links = model.physicalAssociations.filter(({ physical }) => physical.sourceId === boundSourceId);
      if (!links.length) continue;
      const entities = new Map([...model.nodes, ...model.members, ...model.surfaces].map(({ id, label }) => [id, label]));
      for (const { analyticalId, physical } of links) {
        const list = index.get(physical.expressId) ?? [];
        if (list.some((item) => item.analyticalId === analyticalId)) continue;
        list.push({ analyticalId, modelId: model.id, label: entities.get(analyticalId), modelLabel: model.label });
        index.set(physical.expressId, list);
      }
    }
    return index;
  }, [boundSourceId, models]);
  const mapped = activePhysical === undefined ? [] : physicalIndex.get(activePhysical) ?? [];
  const analyticalAuthoring =
    analytical &&
    structure.interaction.tool !== "select" &&
    structure.interaction.tool !== "array" &&
    structure.interaction.tool !== "split" &&
    structure.interaction.tool !== "merge" &&
    structure.interaction.tool !== "delete" &&
    structure.interaction.tool !== "generator";
  const analyticalView = structuralView && structure.data ? {
    data: structure.data,
    options: structuralViewOptions,
    physical: derivedPhysical,
    overlay: derivedPhysical && source === "overlay",
    selectedId: structure.selection,
    selectedIds: structure.selectionIds,
    hoveredId: structure.hovered,
    diagnosticId: structure.diagnosticId,
    cplane: analytical ? structure.cplane : undefined,
    grid: analytical ? structure.grid : undefined,
    preview: analytical ? structure.preview : undefined,
    authoringActive: analyticalAuthoring,
    onPointerMove: structure.handleViewportPointerMove,
    onPointerClick: (rawPoint: readonly [number, number, number], screen?: Parameters<typeof structure.handleViewportPointerClick>[1]) => {
      const err = structure.handleViewportPointerClick(rawPoint, screen);
      setErrorMessage(err ? c.errors[err] : null);
    },
  } : undefined;
  function selectStructural(id: string | null, multi = false) {
    if (multi && id) structure.selectEntities([id], "toggle");
    else structure.setSelection(id);
    structure.setDiagnosticId(null);
  }
  function selectMapped(link: typeof mapped[number]) {
    if (link.modelId !== structure.model?.id) structure.chooseModel(link.modelId);
    selectStructural(link.analyticalId);
  }
  function switchView(next: "analytical" | "physical") {
    if (next === structure.view) return;
    useInspection.getState().setTool("selection");
    setMarkupBarOpen(false);
    setContextMenu(null);
    structure.setHovered(null);
    structure.setView(next);
    if (next === "analytical" && mapped.length === 1) selectMapped(mapped[0]);
    if (next === "physical" && structure.selection) {
      const links = structure.query?.getPhysicalAssociations(structure.selection);
      const ids = links?.flatMap(({ physical }) => loaded?.ifc?.expressToComponent.get(physical.expressId) ?? []) ?? [];
      if (ids.length) useViewerStore.getState().selectMany(ids);
    }
  }
  function inspectIfc(ref: SourceReference, physical: boolean) {
    if (ref.sourceId !== structure.sourceId || !loaded?.ifc) return;
    const store = useViewerStore.getState();
    const component = loaded.ifc.expressToComponent.get(ref.expressId);
    switchView("physical");
    setPhysicalSource({ modelId: structure.model?.id, source: "original" });
    if (physical && component) store.select(component, "replace");
    useViewerStore.setState({ bimInspectedExpress: physical && component ? null : ref.expressId });
    setInspectorTab("properties");
    setRightOpen(true);
    if (!isDesktop) setLeftOpen(false);
  }
  function applyCommand(command: StructuralCommand) {
    const error = structure.command(command);
    setErrorMessage(error ? c.errors[error] : null);
    return !error;
  }
  function openSections(sectionId?: string) {
    if (!structure.model) return;
    if (!isDesktop) {
      setLeftOpen(false);
      setRightOpen(false);
    }
    setSectionDialog({ modelId: structure.model.id, sectionId });
  }
  function openMaterials(materialId?: string) {
    if (structure.model) setMaterialDialog({ modelId: structure.model.id, materialId });
  }
  function openLoading(tab: LoadingTab = "loads", kind?: LoadEditorKind, id?: string) {
    if (structure.model) {
      setLoadingPreview(undefined);
      setLoadDialog({ modelId: structure.model.id, tab, kind, id });
    }
  }
  function changeLoading(view: LoadingView) {
    setLoadingState({ ...view, modelId: structure.model?.id });
  }
  const hoveredLoading = structure.hovered && structure.model && (structure.model.loads.find(({ id }) => id === structure.hovered)
    ?? structure.model.supports.find(({ id }) => id === structure.hovered) ?? structure.model.releases.find(({ id }) => id === structure.hovered));
  const explorer = structure.project && structure.model && <ProjectExplorer key={structure.model.id}
    project={structure.project} model={structure.model} diagnostics={structure.diagnostics}
    selected={structure.selection} selectedIds={structure.selectionIds} selectionFilter={structure.selectionFilter}
    select={(id, multi) => selectStructural(id, multi || multiSelectMode)} onSelectGroup={structure.selectGroupEntities}
    onFilterChange={structure.setSelectionFilter} onCommand={applyCommand} onSection={openSections} onMaterial={openMaterials}
    onLoading={(tab, id) => openLoading(tab, undefined, id)}
    onDiagnostic={(item) => {
      structure.setSelection(item.entityId ?? null);
      structure.setDiagnosticId(item.entityId ?? null);
    }} />;
  const inspector = structure.project && structure.model && structure.query && <ProjectInspector
    model={structure.model} query={structure.query} selection={structure.selection} selectedIds={structure.selectionIds}
    diagnostics={structure.diagnostics} unit={structure.project.displayLength} select={(id) => selectStructural(id)}
    onSelectComponent={structure.selectConnectedComponent} onSelectIncident={structure.selectIncidentMembers}
    onInvertSelection={structure.invertSelection} onClearSelection={() => structure.setSelection(null)}
    onCommand={applyCommand} onFit={(id) => handleFrameIds([id])} onSection={openSections} onMaterial={openMaterials}
    onLoading={(tab, id) => openLoading(tab, undefined, id)}
    onPhysical={(ref) => inspectIfc(ref, true)} onIfcRecord={(ref) => inspectIfc(ref, false)}
    sourceAvailable={(ref) => ref.sourceId === structure.sourceId && Boolean(loaded?.ifc?.index.byId.has(ref.expressId))} />;
  const analyticalLinks = mapped.length > 0 && <div className="aks-physical-links" aria-label={c.physicalRefs}>
    {mapped.map((link) => <button className="gg-btn gg-btn--secondary" type="button" key={link.analyticalId}
      onClick={() => { switchView("analytical"); selectMapped(link); }}>
      {c.viewAnalytical} · {link.label}{(models?.length ?? 0) > 1 ? " · " + link.modelLabel : ""}
    </button>)}
  </div>;
  const visibilityLabels = {
    nodes: c.categories.nodes, members: c.categories.members, labels: c.labels, axes: c.frame, references: c.references, diagnostics: c.diagnostics,
    sectionColors: sc.sectionColor, sectionLabels: sc.sectionNames, materialColors: mat("byMaterial"),
  };
  const manual = structure.model?.provenance.origin === "user";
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
        <input ref={projectInputRef} type="file" accept=".json,application/json" hidden aria-hidden="true" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void openProjectFile(file);
          event.currentTarget.value = "";
        }} />

        {!focusMode && (
          <ViewerTopbar
            modelName={loaded?.sceneGraph.fileName}
            formatLabel={loaded?.ifc ? formatLabel : loaded ? "AKS" : undefined}
            hasIfc={Boolean(loaded?.ifc && !analytical)}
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
            onNewProject={createProject}
            onOpenProject={() => projectInputRef.current?.click()}
            onSaveProject={structure.project ? saveProject : undefined}
            onLoadAnalyticalExample={() => void handleLoadSampleIfc("analytical")}
            onLoadPhysicalExample={() => void handleLoadSampleIfc("physical")}
          />
        )}

        <main className="gg-workspace aks-project-workspace">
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

          {structure.project && !focusMode && <div className="aks-view-strip">
            <div className="aks-view-switch" role="group" aria-label={c.view}>
              <button className="gg-btn gg-btn--ghost" type="button" aria-pressed={!analytical} onClick={() => switchView("physical")}>{c.physical}</button>
              <button className="gg-btn gg-btn--ghost" type="button" aria-pressed={analytical} onClick={() => switchView("analytical")}>{c.analytical}</button>
            </div>
            {!analytical && canChoosePhysicalSource && <label className="aks-view-field">{sc.physicalSource}
              <select value={source} onChange={(event) => setPhysicalSource({ modelId: structure.model?.id,
                source: event.target.value as "original" | "derived" | "overlay" })}>
                <option value="original">{sc.original}</option><option value="derived">{sc.derived}</option><option value="overlay">{sc.overlay}</option>
              </select>
            </label>}
            {structuralView && <>
              {structure.project.models.length > 1 && <label className="aks-view-field">{c.models}
                <select value={structure.model?.id ?? ""} onChange={(event) => structure.chooseModel(event.target.value)}>
                  {structure.project.models.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
                </select>
              </label>}
              <details className="aks-view-visibility">
                <summary>{c.visibility}</summary>
                <div>{Object.entries(visibilityLabels).map(([raw, label]) => {
                  const key = raw as keyof typeof visibilityLabels;
                  if (derivedPhysical && ["nodes", "axes", "references"].includes(key)) return null;
                  return <label key={key}><input type="checkbox" checked={Boolean(structure.options[key])}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      structure.setOptions({ ...structure.options, [key]: checked,
                        ...(checked && key === "materialColors" && { sectionColors: false }),
                        ...(checked && key === "sectionColors" && { materialColors: false }) });
                    }} />{label}</label>;
                })}
                  <label>{sc.library}<select value={structuralViewOptions.sectionFilter ?? "@all"} onChange={(event) =>
                    structure.setOptions({ ...structure.options, sectionFilter: event.target.value === "@all" ? undefined : event.target.value })}>
                    <option value="@all">{sc.allSections}</option><option value="">{sc.unassigned}</option>
                    {structure.model?.sections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
                  </select></label>
                  {structure.options.sectionColors && <ul className="aks-section-legend" aria-label={sc.sectionColor}>
                    {[undefined, ...structure.model?.sections ?? []].map((section) => <li key={section?.id ?? ""}>
                      <i style={{ backgroundColor: `light-dark(${structuralSectionColor(section?.id, false)}, ${structuralSectionColor(section?.id, true)})` }} />
                      <button type="button" className="gg-btn gg-btn--ghost" onClick={() => structure.setOptions({ ...structure.options,
                        sectionFilter: structure.options.sectionFilter === (section?.id ?? "") ? undefined : section?.id ?? "" })}>
                        {section?.label ?? sc.unassigned}{section && " · " + (structure.query?.getSectionMembers(section.id).length ?? 0)}
                      </button>
                    </li>)}
                  </ul>}
                  <label>{mat("library")}<select value={structuralViewOptions.materialFilter ?? "@all"} onChange={(event) =>
                    structure.setOptions({ ...structure.options, materialFilter: event.target.value === "@all" ? undefined : event.target.value })}>
                    <option value="@all">{mat("allMaterials")}</option><option value="">{mat("noMaterial")}</option>
                    {structure.model?.materials.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select></label>
                  {structure.options.materialColors && <ul className="aks-section-legend" aria-label={mat("byMaterial")}>
                    {[undefined, ...structure.model?.materials ?? []].filter((item) => !item || structure.query?.getMaterialMembers(item.id).length)
                      .map((material) => <li key={material?.id ?? ""}>
                        <i style={{ backgroundColor: `light-dark(${structuralMaterialColor(material, false)}, ${structuralMaterialColor(material, true)})` }} />
                        <button type="button" className="gg-btn gg-btn--ghost" onClick={() => structure.setOptions({ ...structure.options,
                          materialFilter: structure.options.materialFilter === (material?.id ?? "") ? undefined : material?.id ?? "" })}>
                          {material?.label ?? mat("noMaterial")}
                        </button>
                      </li>)}
                  </ul>}
                </div>
              </details>
              <label className="aks-view-field"><span className="visually-hidden">{c.length}</span>
                <select value={structure.project.displayLength} onChange={(event) => structure.displayLength(event.target.value as StructuralProject["displayLength"])}>
                  <option value="m">m</option><option value="cm">cm</option><option value="mm">mm</option>
                </select>
              </label>
              {analytical && Boolean(structure.model?.sections.length) && <label className="aks-view-field">
                <span className="visually-hidden">{sc.active}</span>
                <select value={structure.activeSectionId ?? ""} onChange={(event) => structure.setActiveSectionId(event.target.value)} title={sc.active}>
                  <option value="">{sc.active} · {sc.unassigned}</option>
                  {structure.model?.sections.filter((section) => hasSectionGeometry(evaluateSection(section)))
                    .map((section) => <option value={section.id} key={section.id}>{section.label}</option>)}
                </select>
              </label>}
              {analytical && Boolean(structure.model?.materials.length) && <label className="aks-view-field">
                <span className="visually-hidden">{mat("active")}</span>
                <select value={structure.activeMaterialId ?? ""} onChange={(event) => structure.setActiveMaterialId(event.target.value)} title={mat("active")}>
                  <option value="">{mat("active")} · {mat("noMaterial")}</option>
                  {structure.model?.materials.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
                </select>
              </label>}
            </>}
            {structuralView && !isDesktop && <button className="gg-btn gg-btn--ghost" type="button"
              onClick={() => openSections()}>{sc.library}</button>}
            {structuralView && !isDesktop && <button className="gg-btn gg-btn--ghost" type="button"
              onClick={() => openMaterials()}>{mat("library")}</button>}
            {structuralView && structure.model && <LoadingControls model={structure.model} view={loadingView}
              change={changeLoading} open={() => openLoading()} />}
            <button className="gg-btn gg-btn--ghost aks-save-project" type="button" onClick={saveProject}>{c.save}</button>
          </div>}
          <Group orientation="horizontal" className="gg-panel-group">
            {loaded && leftOpen && isDesktop && !focusMode && (
              <>
                <Panel defaultSize="24%" minSize="18%" maxSize="42%" className="gg-resizable-panel">
                  {structuralView ? <aside className="gg-drawer gg-drawer--left" aria-label={c.explorer}>{explorer}</aside> : leftWorkspaceBody ? (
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
                data-mode-background={analytical ? undefined : modeBackground}
                data-background={analytical ? "default" : display.background}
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
                        const model = structure.model;
                        const tab = id && model ? (["loads", "supports", "releases"] as const).find((key) => model[key].some((item) => item.id === id)) : undefined;
                        if (tab && id) openLoading(tab, undefined, id);
                        else if (structuralView) selectStructural(id, opts.multi);
                        else if (!id) useViewerStore.getState().clearSelection();
                        else useViewerStore.getState().select(id, opts.multi ? "toggle" : "replace");
                      }}
                      onHover={structuralView ? structure.setHovered : (id) => useViewerStore.getState().setHoveredId(id)}
                      onContextMenu={structuralView ? undefined : (id, x, y) => {
                        const targetIds = id ? [id] : selectedIds;
                        const label = id ? loaded.sceneGraph.components[id]?.name ?? id : loaded.sceneGraph.fileName;
                        setContextMenu({ targetIds, label, x, y });
                      }}
                      onContextLost={handleContextLost}
                      analytical={analyticalView}
                      loading={loadScene}
                      initialStructuralBounds={structure.initialBounds}
                      ariaLabel={c.canvas}
                      fallback={
                        <div className="gg-empty">
                          <AlertIcon size={24} />
                          <p>{c.webgl}</p>
                        </div>
                      }
                    />
                    {hoveredLoading && <output className="aks-load-hover">{hoveredLoading.label}</output>}

                    <ViewportTools
                      loaded={loaded}
                      loadTime={loadTimeMs}
                      onFit={handleFrameIds}
                      onReset={() => triggerCamera({ kind: "reset" })}
                      analytical={analytical || !hasPhysical}
                    />

                    {structure.project && analytical && !focusMode && (
                      <div className="aks-modeler-strip">
                        <ModelerToolbar structure={structure} onError={setErrorMessage} />
                        <ModelerCommandBar structure={structure} onError={setErrorMessage} onLoading={(action) => {
                          switch (action) {
                            case "support": return openLoading("supports");
                            case "release": return openLoading("releases");
                            case "load-case": return openLoading("loadCases");
                            case "load-combination": return openLoading("combinations");
                            case "self-weight": return openLoading("loads", "weight");
                            case "thermal-load": return openLoading("loads", "thermal");
                            case "distributed-load": return openLoading("loads", "lineForce");
                            case "load-moment": return openLoading("loads", "pointMoment");
                            default: return openLoading("loads", "pointForce");
                          }
                        }} />
                        <ModelerContextPanel structure={structure} onCommand={applyCommand} onError={setErrorMessage} />
                      </div>
                    )}

                    {(analytical && !structure.data?.points.length || !analytical && !hasPhysical && !derivedPhysical) && (
                      <p className="aks-viewport-note" role="status">
                        {!analytical ? manual ? c.noManualPhysical : c.noPhysical : hasPhysical ? c.noAnalysis : manual ? c.empty : c.unsupported}
                      </p>
                    )}
                    {derivedPhysical && fallbackMembers && <p className="aks-viewport-note" role="status">{sc.fallback}</p>}
                    {analytical ? (
                      <ModelerStatusBar
                        structure={structure}
                        onFit={() => handleFrameIds(structure.selection ? [structure.selection] : undefined)}
                      />
                    ) : hasPhysical && (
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
                    )}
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
                        <button type="button" className="gg-btn gg-btn--secondary" onClick={createProject}>{c.create}</button>
                        <button type="button" className="gg-btn gg-btn--secondary" onClick={() => projectInputRef.current?.click()}>{c.open}</button>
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
                  {structuralView ? <aside className="gg-drawer gg-drawer--right" aria-label={c.inspector}>{inspector}</aside> : <>
                  {analyticalLinks}
                  <RightPropertiesPanel
                    onFrameIds={handleFrameIds}
                    onClose={() => setRightOpen(false)}
                    inspector={rightContext}
                  />
                  </>}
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
              structureContent={structuralView ? explorer : undefined}
              propertiesContent={structuralView ? inspector : undefined}
              propertiesActions={!structuralView ? analyticalLinks : undefined}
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
        {sectionDialog && structure.model?.id === sectionDialog.modelId && structure.query &&
          <SectionLibrary initialId={sectionDialog.sectionId} sections={structure.model.sections} query={structure.query}
            memberIds={structure.selectionIds.filter((id) => Boolean(structure.query?.getMember(id)))}
            execute={(commands) => {
              const result = commands.length === 1 ? structure.execute(commands[0]) : structure.executeTransaction(commands, "assign-section");
              return result.ok ? undefined : result.error;
            }}
            close={() => setSectionDialog(null)} selectMembers={(ids) => structure.selectEntities(ids)}
            isolate={(id) => structure.setOptions({ ...structure.options, sectionFilter: id })} />}
        {materialDialog && structure.model?.id === materialDialog.modelId && structure.query &&
          <MaterialLibrary initialId={materialDialog.materialId} materials={structure.model.materials} query={structure.query}
            imported={[...structure.model.materials, ...structure.project?.models.filter(({ id }) => id !== structure.model?.id)
              .flatMap(({ materials }) => materials) ?? []].filter(isImportedMaterial)}
            memberIds={structure.selectionIds.filter((id) => Boolean(structure.query?.getMember(id)))}
            execute={(commands) => {
              const result = commands.length === 1 ? structure.execute(commands[0]) : structure.executeTransaction(commands, "assign-material");
              return result.ok ? undefined : result.error;
            }}
            close={() => setMaterialDialog(null)} selectMembers={(ids) => structure.selectEntities(ids)}
            isolate={(id) => structure.setOptions({ ...structure.options, materialFilter: id, sectionFilter: undefined })} />}
        {loadDialog && structure.project && structure.model?.id === loadDialog.modelId &&
          <LoadWorkspace project={structure.project} model={structure.model} initialTab={loadDialog.tab}
            initialKind={loadDialog.kind} initialId={loadDialog.id} selectedIds={structure.selectionIds} view={loadingView}
            change={changeLoading} execute={structure.command} close={() => { setLoadDialog(null); setLoadingPreview(undefined); }}
            select={(ids) => structure.selectEntities(ids)} preview={setLoadingPreview} />}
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
