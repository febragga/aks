"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Box3,
  DirectionalLight,
  GridHelper,
  type Intersection,
  Object3D,
  PCFShadowMap,
  Plane,
  Raycaster,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { clippedBounds, firstVisibleHit, sectionAt } from "../../../lib/geogen/inspection/sections";
import { snapOnHit } from "../../../lib/geogen/inspection/snapping";
import { queryRegion, rectangle, selectionChange } from "../../../lib/akg/interaction/selection";
import { chooseSnap, geometryOnHit, maxIntersectionSegments, type PrecisionGeometry } from "../../../lib/akg/interaction/precision";
import { makeSpatialReference } from "../../../lib/akg/spatial-reference";
import { createFrameMonitor } from "../../../lib/akg/performance";
import type { LoadedScenePackage } from "../../../lib/geogen/importers/scene-package";
import { resolveOrganizationView } from "../../../lib/geogen/organization/operations";
import { useEditable } from "../state/editable-store";
import { useInspection } from "../state/inspection-store";
import { useInteraction } from "../state/interaction-store";
import { useOrganizationStore } from "../state/organization-store";
import { usePresentation } from "../state/presentation-store";
import { useAppSettings } from "../state/settings-store";
import { useViewerStore } from "../state/viewer-store";
import { viewportScope } from "../state/viewport-scopes";
import { resolveVisibility } from "../state/visibility-state";
import { bindBoxInput } from "./box-input";
import { createCadAxesObject, disposeCadAxesObject } from "./cad-axes-helper";
import { SceneDisplay } from "./display";
import { registerDisplayEffects, setSceneScaleRadius } from "./display-effects";
import { defaultLighting, graphicBudget, resolveDisplayProfile } from "./display-profiles";
import { activeClipping, activeSections, InspectionScene } from "./inspection-scene";
import { saveAdvanced } from "./spatial-annotations";
import { resolveSpatialTheme, type SpatialTheme } from "./spatial-colors";
import { useViewportCameras } from "./viewport-cameras";
import {
  buildCPlaneGridLayer,
  buildPreviewLayer,
  buildStructuralLayer,
  structuralHighlightMany,
} from "./structural-layer";
import { modelDirection, modelPosition, viewPosition, type StructuralScene, type StructuralViewOptions } from "./structural-scene";
import { buildLoadLayer, type LoadSceneInput } from "./load-layer";
import { buildPhysicalSectionsLayer } from "./physical-sections-layer";
import { intersectRayWithCPlane, type ConstructionPlane } from "../../../lib/aks/structural/cplane";
import type { PreviewOverlayData } from "../../../lib/aks/structural/interaction";
import type { StructuralGridSettings, Vector } from "../../../lib/aks/structural/model";
import type { ScreenProjection } from "../../../lib/aks/structural/snap";

interface AnalyticalView {
  data: StructuralScene;
  options: StructuralViewOptions;
  selectedId: string | null;
  selectedIds?: readonly string[];
  hoveredId: string | null;
  diagnosticId: string | null;
  physical?: boolean;
  overlay?: boolean;
  cplane?: ConstructionPlane;
  grid?: StructuralGridSettings;
  preview?: PreviewOverlayData | null;
  authoringActive?: boolean;
  onPointerMove?: (rawPoint: Vector | null, screen?: ScreenProjection) => void;
  onPointerClick?: (rawPoint: Vector, screen?: ScreenProjection) => void;
}

function ViewportLighting({ target, sphere, span }: { target: Object3D; sphere: Sphere; span: number }) {
  const width = useThree((state) => state.size.width);
  const settings = usePresentation((state) => state.display);
  const layout = usePresentation((state) => state.layout);
  const maximized = usePresentation((state) => state.maximized);
  const lightRef = useRef<DirectionalLight>(null);
  const budget = graphicBudget(settings.quality, layout !== "single" && maximized === null ? 2 : 1, width < 640);
  const profile = resolveDisplayProfile(settings);
  const shadows = settings.shadows && settings.quality !== "performance" && !profile.unlit;
  const lighting = profile.lighting ?? defaultLighting;
  const radius = profile.shadows?.radius ?? 1;
  const shadowSize = budget.shadowSize;

  useLayoutEffect(() => {
    const light = lightRef.current;
    return () => {
      const shadow = light?.shadow;
      if (!shadow) return;
      shadow.dispose();
      shadow.map = null;
      shadow.mapPass = null;
    };
  }, [shadowSize, shadows, radius]);

  return (
    <>
      <hemisphereLight intensity={lighting.ambient * settings.light} groundColor={lighting.groundColor} />
      <directionalLight
        ref={lightRef}
        position={[sphere.center.x + span, sphere.center.y + span, sphere.center.z + span]}
        intensity={lighting.key * settings.light}
        castShadow={shadows}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-radius={radius}
        shadow-camera-left={-span}
        shadow-camera-right={span}
        shadow-camera-top={span}
        shadow-camera-bottom={-span}
        shadow-camera-near={span * 0.01}
        shadow-camera-far={span * 5}
        target={target}
        shadow-normalBias={span * 0.0001}
      />
      {lighting.fill ? (
        <directionalLight
          position={[sphere.center.x - span, sphere.center.y + span * 0.85, sphere.center.z - span]}
          intensity={lighting.fill * settings.light}
          target={target}
        />
      ) : null}
      {lighting.rim ? (
        <directionalLight
          position={[sphere.center.x - span * 0.85, sphere.center.y + span * 0.55, sphere.center.z + span * 0.9]}
          intensity={lighting.rim * settings.light}
          target={target}
        />
      ) : null}
    </>
  );
}

export type CameraCommand = {
  kind: "fit" | "reset" | "closer" | "farther";
  targetIds?: string[];
  seq?: number;
};

export type NavigationMode = "orbit" | "pan";

const dragThresholdPx = 6;

function fitBounds(
  scenePackage: LoadedScenePackage,
  restBounds: Box3,
  hidden: readonly string[],
  isolated: readonly string[] | null,
  command: CameraCommand
): Box3 {
  if (command.kind === "reset") return restBounds;
  const bounds = new Box3();
  const hiddenSet = new Set(hidden);
  const isolatedSet = isolated ? new Set(isolated) : null;
  for (const id of command.targetIds ?? scenePackage.sceneGraph.componentOrder) {
    const root = scenePackage.objectByComponentId.get(id);
    if (root && !hiddenSet.has(id) && (!isolatedSet || isolatedSet.has(id))) {
      bounds.expandByObject(root);
    }
  }
  return bounds.isEmpty() ? restBounds : bounds;
}

function SceneController({
  scenePackage,
  restBounds,
  command,
  mode,
  selectedIds,
  hoveredId,
  hiddenIds,
  isolatedIds,
  multiSelectMode,
  onSelect,
  onHover,
  onContextMenu,
  onContextLost,
  acceptCommand,
  analytical,
  analyticalLayer,
  physicalLayer,
  loadLayer,
}: {
  scenePackage: LoadedScenePackage;
  restBounds: Box3;
  command: CameraCommand;
  mode: NavigationMode;
  selectedIds: string[];
  hoveredId: string | null;
  hiddenIds: string[];
  isolatedIds: string[] | null;
  multiSelectMode: boolean;
  onSelect: (id: string | null, options: { multi: boolean }) => void;
  onHover: (id: string | null) => void;
  onContextMenu?: (id: string | null, x: number, y: number) => void;
  onContextLost: () => void;
  acceptCommand: (command: CameraCommand) => boolean;
  analytical?: AnalyticalView;
  analyticalLayer?: ReturnType<typeof buildStructuralLayer>;
  physicalLayer?: ReturnType<typeof buildPhysicalSectionsLayer>;
  loadLayer?: ReturnType<typeof buildLoadLayer>;
}) {
  const { gl, scene: rootScene, invalidate } = useThree();
  const sphere = useMemo(() => restBounds.getBoundingSphere(new Sphere()), [restBounds]);
  const beforeDraw = useRef<(slot: number, selection?: boolean) => void>(null);
  const onDraw = useCallback((slot: number, selection?: boolean) => beforeDraw.current?.(slot, selection), []);
  const inspector = useRef<InspectionScene | null>(null);
  const sceneDisplayRef = useRef<SceneDisplay | null>(null);
  const motion = useCallback(() => ({ moving: false, pose: "rest" }), []);
  const analyticalRef = useRef({ analytical, analyticalLayer, physicalLayer, loadLayer });
  const cameraOptions = useMemo(() => ({ analytical: () => Boolean(analyticalRef.current.analytical && !analyticalRef.current.analytical.physical) }), []);
  const cameras = useViewportCameras(sphere, onContextLost, onDraw, inspector, motion, cameraOptions);
  const workspace = useViewerStore((state) => state.workspace);
  const bimColors = useViewerStore((state) => state.bimColors);
  const bimAllowed = useViewerStore((state) => state.bimAllowed);
  const display = usePresentation((state) => state.display);
  const orgDoc = useOrganizationStore((state) => state.doc);

  const callbacksRef = useRef({ onSelect, onHover, onContextMenu, multiSelectMode });
  const visibilityRef = useRef({ hiddenIds, isolatedIds });

  useLayoutEffect(() => {
    analyticalRef.current = { analytical, analyticalLayer, physicalLayer, loadLayer };
    invalidate();
  }, [analytical, analyticalLayer, physicalLayer, loadLayer, invalidate]);

  useEffect(() => {
    callbacksRef.current = { onSelect, onHover, onContextMenu, multiSelectMode };
  }, [multiSelectMode, onContextMenu, onHover, onSelect]);

  useEffect(() => {
    visibilityRef.current = { hiddenIds, isolatedIds };
  }, [hiddenIds, isolatedIds]);

  useEffect(() => {
    cameras.current?.mode(mode === "pan");
  }, [cameras, mode]);

  useEffect(() => {
    if (!acceptCommand(command)) return;
    if (analytical) {
      const relevant = analytical.data.fitBounds(command.kind === "fit" ? command.targetIds?.[0] : undefined);
      cameras.current?.command(command.kind, (relevant.isEmpty() ? restBounds : relevant).getBoundingSphere(new Sphere()));
      return;
    }
    const bounds = fitBounds(
      scenePackage,
      restBounds,
      visibilityRef.current.hiddenIds,
      visibilityRef.current.isolatedIds,
      command
    );
    const clipped =
      command.kind === "fit" ? clippedBounds(bounds, activeClipping(usePresentation.getState().active)) : bounds;
    if (!clipped.isEmpty()) cameras.current?.command(command.kind, clipped.getBoundingSphere(new Sphere()));
  }, [acceptCommand, analytical, cameras, command, restBounds, scenePackage]);

  useEffect(() => {
    setSceneScaleRadius(rootScene, sphere.radius);
  }, [rootScene, sphere.radius]);

  useEffect(() => {
    const sceneDisplay = new SceneDisplay(scenePackage, rootScene);
    sceneDisplayRef.current = sceneDisplay;
    const runtime = new InspectionScene(gl, rootScene, scenePackage, invalidate);
    inspector.current = runtime;
    const vpVec = new Vector4();
    let last: readonly unknown[] = [];

    beforeDraw.current = (slot, selection = true) => {
      const view = usePresentation.getState();
      const scene = useViewerStore.getState();
      const scope = viewportScope(slot);
      const hovered = selection && (slot === view.active || view.shareSelection) ? scene.hoveredId : null;
      const config = activeSections();
      const technical = config && sectionAt(config, slot).mode === "technical" && activeClipping(slot).length > 0;
      const org = useOrganizationStore.getState().doc;
      const inputs = [
        view.display,
        technical,
        selection,
        scene.workspace,
        scope.selectedIds,
        hovered,
        scope.filters,
        scope.hiddenIds,
        scope.hiddenGroupKeys,
        scope.isolatedIds,
        org,
        scene.bimAllowed,
        scene.bimColors,
      ];
      const changed = inputs.some((value, index) => value !== last[index]);
      if (changed) {
        const selectionChanged = last.length > 0 && last[4] !== scope.selectedIds;
        const highlightStart = selectionChanged ? performance.now() : 0;
        last = inputs;
        const userFilterOrg = resolveOrganizationView(scenePackage.sceneGraph, { ...org, activeSource: "user" });
        const filterOrg = {
          ...userFilterOrg,
          source: scenePackage.sceneGraph.mode === "ifc" ? ("cad" as const) : org.activeSource,
        };
        const sameModel = scene.sceneGraph === scenePackage.sceneGraph;
        const { denied, ghosts } = resolveVisibility(
          scenePackage.sceneGraph,
          { ...scope, bimAllowed: sameModel ? scene.bimAllowed : null },
          filterOrg
        );
        const displaySettings = technical ? { ...view.display, mode: "technical" as const } : view.display;
        sceneDisplay.apply(
          displaySettings,
          new Set(selection ? scope.selectedIds : []),
          hovered,
          denied,
          scope.isolatedIds ? new Set(scope.isolatedIds) : null,
          ghosts,
          sameModel ? (scene.bimColors ?? undefined) : undefined,
          filterOrg
        );
        if (selectionChanged) {
          gl.domElement.dispatchEvent(
            new CustomEvent("akg-query-timing", {
              bubbles: true,
              detail: { operation: "highlight", ms: performance.now() - highlightStart },
            })
          );
        }
      }
      const target = gl.getRenderTarget();
      gl.getViewport(vpVec);
      const cssWidth = Math.max(1, gl.domElement.clientWidth);
      const lineScale = target ? Math.max(1, target.width / cssWidth) : 1;
      const edgeW = target ? target.width : Math.max(1, vpVec.z || cssWidth);
      const edgeH = target ? target.height : Math.max(1, vpVec.w || gl.domElement.clientHeight);
      sceneDisplay.syncEdgeResolution(edgeW, edgeH, lineScale);
    };

    return () => {
      beforeDraw.current = null;
      inspector.current = null;
      sceneDisplayRef.current = null;
      runtime.dispose();
      sceneDisplay.dispose();
    };
  }, [gl, invalidate, rootScene, scenePackage]);

  useEffect(() => {
    onDraw(usePresentation.getState().active);
    invalidate();
  }, [display, hiddenIds, hoveredId, invalidate, isolatedIds, onDraw, orgDoc, scenePackage, selectedIds, workspace, bimColors, bimAllowed]);

  useEffect(() => {
    const canvas = gl.domElement;
    const raycaster = new Raycaster();
    const pointerNdc = new Vector2();
    const activePointers = new Set<number>();
    let downState: { pointerId: number; x: number; y: number; pointerType: string } | null = null;
    let multiTouch = false;
    let hoverFrame = 0;
    let hoverEvent: PointerEvent | null = null;

    function report(operation: string, started: number) {
      canvas.dispatchEvent(
        new CustomEvent("akg-query-timing", { bubbles: true, detail: { operation, ms: performance.now() - started } })
      );
    }

    const stopBox = bindBoxInput(canvas, () => cameras.current);
    const stopSelection = useInteraction.getState().bindSelection(
      (draft, rule) => {
        const started = performance.now();
        const active = usePresentation.getState().active;
        const slot = draft?.slot ?? active;
        const area = cameras.current?.selectionArea(slot);
        const display = sceneDisplayRef.current;
        if (!area || !display) return [];
        const box = draft ? rectangle(draft.start, draft.end) : { left: 0, right: 1, top: 0, bottom: 1 };
        onDraw(slot);
        scenePackage.model.scene.updateMatrixWorld();
        try {
          return queryRegion(
            display.selectionObjects(() => false),
            area.camera,
            { left: box.left * 2 - 1, right: box.right * 2 - 1, top: box.top * 2 - 1, bottom: box.bottom * 2 - 1 },
            rule,
            activeClipping(slot)
          );
        } finally {
          onDraw(active);
          report("box-query", started);
        }
      },
      (ids, operation) => {
        const started = performance.now();
        const state = useViewerStore.getState();
        state.selectMany(selectionChange(state.selectedIds, ids, operation));
        report("selection-state", started);
      }
    );

    function pick(event: PointerEvent, confirm: boolean): string | null {
      const hitRegion = cameras.current?.pick(event.clientX, event.clientY, pointerNdc);
      if (!hitRegion) return null;
      if (analyticalRef.current.analytical) {
        const currentAnalytical = analyticalRef.current.analytical;
        raycaster.setFromCamera(pointerNdc, hitRegion.camera);
        if (currentAnalytical.authoringActive && currentAnalytical.cplane) {
          const origin = currentAnalytical.data.origin;
          const rayOriginCad = modelPosition(
            [raycaster.ray.origin.x, raycaster.ray.origin.y, raycaster.ray.origin.z],
            origin
          );
          const rayDirCad = modelDirection([
            raycaster.ray.direction.x,
            raycaster.ray.direction.y,
            raycaster.ray.direction.z,
          ]);
          const intersection = intersectRayWithCPlane(rayOriginCad, rayDirCad, currentAnalytical.cplane);
          const screen: ScreenProjection = {
            cursorPx: [
              ((pointerNdc.x + 1) * hitRegion.width) / 2,
              ((1 - pointerNdc.y) * hitRegion.height) / 2,
            ],
            project: (cadPoint: Vector) => {
              const vp = viewPosition(cadPoint, origin);
              const projected = new Vector3(vp[0], vp[1], vp[2]).project(hitRegion.camera);
              if (projected.z < -1 || projected.z > 1) return null;
              return [
                ((projected.x + 1) * hitRegion.width) / 2,
                ((1 - projected.y) * hitRegion.height) / 2,
              ];
            },
          };
          if (intersection.status === "hit") {
            if (confirm) currentAnalytical.onPointerClick?.(intersection.point, screen);
            else currentAnalytical.onPointerMove?.(intersection.point, screen);
          } else if (!confirm) {
            currentAnalytical.onPointerMove?.(null, screen);
          }
          return null;
        }
        const height = usePresentation.getState().access?.pose(hitRegion.slot)?.height ?? 1;
        return analyticalRef.current.loadLayer?.pick(raycaster, 6 * height / hitRegion.height)
          ?? analyticalRef.current.physicalLayer?.pick(raycaster)
          ?? analyticalRef.current.analyticalLayer?.pick(raycaster, hitRegion.width, hitRegion.height, height / hitRegion.height) ?? null;
      }
      const started = performance.now();
      const tool = useInspection.getState().tool;
      const measuring = tool === "measure";
      const draft = tool === "markup" ? useEditable.getState().draft : null;
      const precision = tool === "precision" || Boolean(draft && !draft.free);
      const runtime = inspector.current;
      onDraw(hitRegion.slot);
      scenePackage.model.scene.updateMatrixWorld();
      raycaster.setFromCamera(pointerNdc, hitRegion.camera);
      const viewHeight = usePresentation.getState().access?.pose(hitRegion.slot)?.height ?? 1;
      const tolerance = precision ? (viewHeight * useInteraction.getState().settings.pixels) / hitRegion.height : 1;
      raycaster.params.Line = { threshold: tolerance };
      raycaster.params.Points = { threshold: tolerance };
      const hits =
        sceneDisplayRef.current?.intersections(raycaster) ?? raycaster.intersectObject(scenePackage.model.scene, true);
      const planes = activeClipping(hitRegion.slot);
      const resolveCandidateId = (candidate: (typeof hits)[number]) =>
        sceneDisplayRef.current?.resolveHit(candidate) ?? scenePackage.resolveComponentId(candidate.object);
      const selectable = (candidate: (typeof hits)[number]) => Boolean(resolveCandidateId(candidate));
      const foremost = firstVisibleHit(hits, planes, selectable);
      const interaction = useInteraction.getState();
      const shape =
        tool !== "precision"
          ? null
          : interaction.kind === "clearance" || (interaction.kind === "point-surface" && interaction.first)
            ? "surface"
            : (interaction.kind === "point-edge" && interaction.first) ||
                (interaction.kind === "angle" && interaction.first?.geometry.edges.length)
              ? "edge"
              : null;
      const preferred =
        shape &&
        foremost &&
        firstVisibleHit(
          hits,
          planes,
          (candidate) =>
            candidate.distance <= foremost.distance + tolerance &&
            (shape === "edge" ? "isLine" in candidate.object : "isMesh" in candidate.object) &&
            selectable(candidate)
        );
      const hit = preferred || foremost;
      const id = hit ? resolveCandidateId(hit) : null;
      let precisionId: string | null = null;
      report("pick", started);

      if (precision) {
        const snapStarted = performance.now();
        const state = interaction;
        function readHit(item: Intersection): PrecisionGeometry | null {
          const entity = resolveCandidateId(item);
          const source = sceneDisplayRef.current?.sourceIntersection(item) ?? item;
          const root = entity && scenePackage.objectByComponentId.get(entity);
          const path: number[] = [];
          let node = source.object;
          while (node !== root && node.parent) {
            path.unshift(node.parent.children.indexOf(node));
            node = node.parent;
          }
          return entity && node === root ? geometryOnHit(source, entity, path, false) : null;
        }

        const pointStage =
          Boolean(draft) ||
          state.kind === "point-point" ||
          (!state.first && (state.kind === "point-edge" || state.kind === "point-surface"));
        const tracking = !draft && state.kind === "point-point" && state.first ? { first: state.first } : undefined;
        const snapEnabled = (type: "intersection" | "center" | "parallel" | "nearest") =>
          state.settings.enabled && state.settings.types.includes(type);
        const geometry = hit ? readHit(hit) : null;
        const nearby: PrecisionGeometry[] = [];
        if (
          foremost &&
          ((pointStage && (snapEnabled("intersection") || (tracking && snapEnabled("parallel")))) ||
            (geometry?.edges.length && snapEnabled("nearest")))
        ) {
          const maxHits = Math.min(64, hits.length);
          for (let i = 0; i < maxHits && nearby.length < maxIntersectionSegments - Number(Boolean(geometry?.edges.length)); i++) {
            const item = hits[i];
            if (item.distance > foremost.distance + tolerance) break;
            if (item !== hit && "isLine" in item.object && firstVisibleHit([item], planes, selectable)) {
              const line = readHit(item);
              if (line?.edges.length) nearby.push(line);
            }
          }
        }
        const settings = pointStage
          ? state.settings
          : { ...state.settings, types: state.settings.types.filter((type) => type !== "center") };
        const candidate = chooseSnap(
          geometry,
          {
            camera: hitRegion.camera,
            width: hitRegion.width,
            height: hitRegion.height,
            cursor: {
              x: ((pointerNdc.x + 1) * hitRegion.width) / 2,
              y: ((1 - pointerNdc.y) * hitRegion.height) / 2,
            },
          },
          settings,
          planes,
          state.first?.candidate?.point ?? state.first?.geometry.point,
          state.preview?.slot === hitRegion.slot ? state.preview.input?.candidate : null,
          { nearby, armedCenter: undefined, tracking, spatialIntersections: pointStage }
        );
        report("snap", snapStarted);

        const target = geometry ?? nearby[0];
        const input = target && { geometry: target, candidate, planes };
        precisionId = candidate?.reference.entityId ?? null;
        if (confirm && draft && input) {
          const editable = useEditable.getState();
          if (editable.project) {
            const reference = makeSpatialReference(
              editable.project.scope,
              candidate?.point ?? target.point,
              scenePackage.objectByComponentId,
              candidate?.reference ?? target.reference,
              candidate?.accuracy ?? "represented-geometry"
            );
            if (reference) {
              editable.place(reference);
              if (!useEditable.getState().draft) useInspection.getState().setTool("selection");
            }
          }
        } else if (
          confirm &&
          !draft &&
          input &&
          (candidate || ((!tracking || !settings.ortho) && (!settings.enabled || input.geometry.surface)))
        ) {
          const measureStarted = performance.now();
          const result = state.confirmPoint(input);
          if (result) saveAdvanced(result, hitRegion.slot, state.unit, false, scenePackage.objectByComponentId);
          report("measurement", measureStarted);
        } else if (!confirm) {
          useInteraction.getState().setPrecisionPreview(input ? { input, slot: hitRegion.slot } : null);
        }
      }

      if (confirm && draft?.free) {
        const editable = useEditable.getState();
        const pose = usePresentation.getState().access?.pose(hitRegion.slot);
        if (editable.project && pose) {
          const normal = hitRegion.camera.getWorldDirection(new Vector3());
          const plane = new Plane().setFromNormalAndCoplanarPoint(normal, new Vector3(...pose.target));
          const point = raycaster.ray.intersectPlane(plane, new Vector3());
          const reference = point && makeSpatialReference(editable.project.scope, point, scenePackage.objectByComponentId);
          if (reference) {
            editable.place(reference);
            if (!useEditable.getState().draft) useInspection.getState().setTool("selection");
          }
        }
      }

      if (measuring && runtime) {
        const snap = useInspection.getState().doc?.snap;
        const result =
          hit && id && snap
            ? snapOnHit(
                hit,
                hitRegion.camera,
                hitRegion.width,
                hitRegion.height,
                ((pointerNdc.x + 1) * hitRegion.width) / 2,
                ((1 - pointerNdc.y) * hitRegion.height) / 2,
                snap,
                planes,
                event.shiftKey
              )
            : null;
        runtime.setCandidate(hitRegion.slot, result);
        if (confirm && result && hit && id) {
          const sourceHit = sceneDisplayRef.current?.sourceIntersection(hit) ?? hit;
          const anchor = runtime.anchor(sourceHit, id, result.point, result.mode);
          if (anchor) useInspection.getState().confirm(anchor, useViewerStore.getState().workspace);
        }
      }

      onDraw(usePresentation.getState().active);
      return precisionId ?? id;
    }

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      activePointers.add(event.pointerId);
      if (activePointers.size > 1) {
        multiTouch = true;
        downState = null;
        return;
      }
      multiTouch = false;
      downState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        pointerType: event.pointerType,
      };
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType === "touch" || activePointers.size > 0) return;
      hoverEvent = event;
      if (hoverFrame) return;
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0;
        if (!hoverEvent || activePointers.size > 0) return;
        const tool = useInspection.getState().tool;
        if (tool === "navigate" || tool === "box" || (tool === "markup" && !useEditable.getState().draft)) return;
        const hitId = pick(hoverEvent, false);
        const authoring = Boolean(analyticalRef.current.analytical?.authoringActive);
        const measuring = authoring || tool === "measure" || tool === "precision" || tool === "markup";
        canvas.style.cursor = authoring ? "crosshair" : hitId ? (measuring ? "crosshair" : "pointer") : "";
        callbacksRef.current.onHover(measuring ? null : hitId);
      });
    }

    function onPointerLeave() {
      hoverEvent = null;
      useInteraction.getState().setPrecisionPreview(null);
      canvas.style.cursor = "";
      inspector.current?.clearCandidate();
      callbacksRef.current.onHover(null);
    }

    function onPointerUp(event: PointerEvent) {
      activePointers.delete(event.pointerId);
      if (!downState || downState.pointerId !== event.pointerId || multiTouch) {
        if (activePointers.size === 0) multiTouch = false;
        return;
      }
      const distance = Math.hypot(event.clientX - downState.x, event.clientY - downState.y);
      downState = null;
      if (distance >= dragThresholdPx) return;

      const tool = useInspection.getState().tool;
      if (tool === "navigate" || tool === "box") return;
      const hitId = pick(event, true);
      if (analyticalRef.current.analytical?.authoringActive) return;
      if (tool === "measure" || tool === "precision" || tool === "markup") return;
      const multi =
        callbacksRef.current.multiSelectMode || event.shiftKey || event.ctrlKey || event.metaKey;

      if (!hitId && multi) return;
      callbacksRef.current.onSelect(hitId, { multi });
    }

    function onPointerCancel(event: PointerEvent) {
      activePointers.delete(event.pointerId);
      downState = null;
      if (activePointers.size === 0) multiTouch = false;
    }

    function onCanvasContextMenu(event: MouseEvent) {
      if (!callbacksRef.current.onContextMenu) return;
      event.preventDefault();
      const fakePointer = {
        clientX: event.clientX,
        clientY: event.clientY,
        shiftKey: event.shiftKey,
      } as unknown as PointerEvent;
      const hitId = pick(fakePointer, false);
      callbacksRef.current.onContextMenu(hitId, event.clientX, event.clientY);
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("contextmenu", onCanvasContextMenu);

    return () => {
      stopBox();
      stopSelection();
      cancelAnimationFrame(hoverFrame);
      useInteraction.getState().cancel();
      canvas.style.cursor = "";
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      canvas.removeEventListener("contextmenu", onCanvasContextMenu);
    };
  }, [cameras, gl, onDraw, scenePackage]);

  return null;
}

class RenderBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function ObservePerformance() {
  const selected = useAppSettings((state) => state.graphicsQuality);
  const ceiling = useAppSettings((state) => state.automaticCeiling);
  const monitor = useMemo(() => (selected === "auto" ? createFrameMonitor(ceiling) : null), [ceiling, selected]);
  const invalidate = useThree((state) => state.invalidate);
  useFrame((_, delta) => {
    if (!monitor) return;
    const sample = monitor.sample(delta, performance.now(), ceiling);
    const presentation = usePresentation.getState();
    if (sample && presentation.display.quality !== sample.quality) {
      presentation.patchDisplay({ quality: sample.quality });
      invalidate();
    }
  });
  return null;
}

export default function Viewport({
  scenePackage,
  command,
  mode,
  selectedIds,
  hoveredId,
  hiddenIds,
  isolatedIds,
  multiSelectMode,
  onSelect,
  onHover,
  onContextMenu,
  onContextLost,
  fallback,
  analytical,
  loading,
  initialStructuralBounds,
  ariaLabel = "Modelo estrutural tridimensional",
}: {
  scenePackage: LoadedScenePackage;
  command: CameraCommand;
  mode: NavigationMode;
  selectedIds: string[];
  hoveredId: string | null;
  hiddenIds: string[];
  isolatedIds: string[] | null;
  multiSelectMode: boolean;
  onSelect: (id: string | null, options: { multi: boolean }) => void;
  onHover: (id: string | null) => void;
  onContextMenu?: (id: string | null, x: number, y: number) => void;
  onContextLost: () => void;
  fallback: ReactNode;
  analytical?: AnalyticalView;
  loading?: LoadSceneInput;
  initialStructuralBounds?: Box3;
  ariaLabel?: string;
}) {
  const restBounds = useMemo(() => {
    const b = scenePackage.model.bounds.clone();
    if (initialStructuralBounds) b.union(initialStructuralBounds);
    if (b.isEmpty()) b.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    return b;
  }, [scenePackage, initialStructuralBounds]);

  const handledCommand = useRef<CameraCommand | null>(null);
  const acceptCommand = useCallback((next: CameraCommand) => {
    if (handledCommand.current === next) return false;
    handledCommand.current = next;
    return true;
  }, []);

  const settings = usePresentation((state) => state.display);
  const layout = usePresentation((state) => state.layout);
  const maximized = usePresentation((state) => state.maximized);
  const budget = graphicBudget(settings.quality, layout !== "single" && maximized === null ? 2 : 1);
  const profile = resolveDisplayProfile(settings);
  registerDisplayEffects();
  const { sphere, origin } = useMemo(() => {
    const s = restBounds.getBoundingSphere(new Sphere());
    return { sphere: s, origin: restBounds.min };
  }, [restBounds]);

  const [spatialTheme, setSpatialTheme] = useState<SpatialTheme>(() => resolveSpatialTheme());
  useEffect(() => {
    const syncTheme = () => setSpatialTheme(resolveSpatialTheme());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) observer.observe(meta, { attributes: true, attributeFilter: ["content"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener("change", syncTheme);
    return () => {
      observer.disconnect();
      mq?.removeEventListener("change", syncTheme);
    };
  }, [settings.mode, settings.background]);

  const nodesAndLines = Boolean(analytical && !analytical.physical);
  const effectiveAxesTheme: SpatialTheme =
    !nodesAndLines && settings.mode === "blueprint"
      ? "blueprint"
      : !nodesAndLines && settings.mode === "mono"
        ? "light"
        : !nodesAndLines && settings.background === "dark"
          ? "dark"
          : !nodesAndLines && settings.background === "white"
            ? "light"
            : spatialTheme;
  const data = analytical?.data, options = analytical?.options;
  const analyticalSelectedIds = analytical?.selectedIds;
  const analyticalSelectedId = analytical?.selectedId;
  const analyticalCPlane = analytical?.cplane;
  const analyticalGrid = analytical?.grid;
  const analyticalPreview = analytical?.preview;
  const showReferences = options?.references;
  const dark = effectiveAxesTheme !== "light";
  const physical = analytical?.physical;
  const overlay = analytical?.overlay;
  const surface = profile.surface;
  const physicalColor = profile.material?.color ?? (dark ? "#c3aeb1" : "#85686d");
  const physicalLayer = useMemo(() => physical && data && options ? buildPhysicalSectionsLayer(data, options, {
    color: physicalColor, dark, wireframe: surface === "wireframe", unlit: surface === "mono",
    opacity: surface === "xray" ? .32 : overlay ? .58 : 1,
  }) : undefined, [physical, data, options, physicalColor, dark, surface, overlay]);
  useEffect(() => () => physicalLayer?.dispose(), [physicalLayer]);
  const loadLayer = useMemo(() => loading && data
    ? buildLoadLayer(loading, data.origin, data.bounds.getSize(new Vector3()).length(), dark) : undefined, [loading, data, dark]);
  useEffect(() => () => loadLayer?.dispose(), [loadLayer]);
  const analyticalLayer = useMemo(() => data && options ? buildStructuralLayer(data, options, dark, physicalLayer?.missing) : undefined,
    [data, options, dark, physicalLayer]);
  useEffect(() => () => analyticalLayer?.dispose(), [analyticalLayer]);
  const selectedIdsAnalytical = useMemo(
    () => analyticalSelectedIds ?? (analyticalSelectedId ? [analyticalSelectedId] : []),
    [analyticalSelectedIds, analyticalSelectedId]
  );
  const hovered = analytical?.hoveredId, flagged = analytical?.diagnosticId;
  const highlight = useMemo(() => {
    if (!data || !options || !selectedIdsAnalytical.length) return undefined;
    const filtered = options.diagnostics && flagged ? selectedIdsAnalytical.filter((id) => id !== flagged) : selectedIdsAnalytical;
    return filtered.length ? structuralHighlightMany(data, filtered, dark ? "#ffda91" : "#225998", "selection", options) : undefined;
  }, [data, options, selectedIdsAnalytical, flagged, dark]);
  const hover = useMemo(() => data && options && hovered && !selectedIdsAnalytical.includes(hovered)
    ? structuralHighlightMany(data, [hovered], dark ? "#faeeee" : "#473034", "hover", options) : undefined, [data, options, selectedIdsAnalytical, hovered, dark]);
  const diagnosticMarker = useMemo(() => data && options?.diagnostics && flagged
    ? structuralHighlightMany(data, [flagged], dark ? "#ffae71" : "#a85116", "diagnostic", options) : undefined, [data, options, flagged, dark]);
  const cplaneGridLayer = useMemo(
    () => data && analyticalCPlane && analyticalGrid && showReferences
      ? buildCPlaneGridLayer(analyticalCPlane, analyticalGrid, data.origin, dark)
      : undefined,
    [data, analyticalCPlane, analyticalGrid, showReferences, dark]
  );
  const previewLayer = useMemo(
    () => data && analyticalPreview ? buildPreviewLayer(analyticalPreview, data.origin, dark) : undefined,
    [data, analyticalPreview, dark]
  );
  useEffect(() => () => highlight?.dispose(), [highlight]);
  useEffect(() => () => hover?.dispose(), [hover]);
  useEffect(() => () => diagnosticMarker?.dispose(), [diagnosticMarker]);
  useEffect(() => () => cplaneGridLayer?.dispose(), [cplaneGridLayer]);
  useEffect(() => () => previewLayer?.dispose(), [previewLayer]);

  const cadAxes = useMemo(
    () => createCadAxesObject(Math.max(sphere.radius * 0.35, 0.000001), effectiveAxesTheme),
    [sphere, effectiveAxesTheme]
  );
  useEffect(() => () => disposeCadAxesObject(cadAxes), [cadAxes]);

  const gridPrimary = analytical && dark ? "#515f6a" : profile.grid?.primary ?? "#6e8294";
  const gridSecondary = analytical && dark ? "#303941" : profile.grid?.secondary ?? "#9baab6";
  const grid = useMemo(
    () => new GridHelper(Math.max(sphere.radius * 4, 0.00001), 20, gridPrimary, gridSecondary),
    [sphere, gridPrimary, gridSecondary]
  );
  useEffect(() => () => grid.dispose(), [grid]);
  const showGrid = nodesAndLines ? Boolean(options?.references) : settings.grid || Boolean(settings.mode === "blueprint" && profile.grid?.defaultVisible);
  const span = Math.max(sphere.radius * 5, 0.00001);
  const lightTarget = useMemo(() => {
    const target = new Object3D();
    target.position.copy(sphere.center);
    return target;
  }, [sphere]);

  return (
    <RenderBoundary fallback={fallback}>
      <Canvas
        fallback={fallback}
        frameloop="demand"
        dpr={budget.dpr === 1 ? 1 : [1, budget.dpr]}
        shadows={!analytical && settings.shadows && settings.quality !== "performance" && !profile.unlit ? { type: PCFShadowMap } : false}
        role="region"
        aria-label={ariaLabel}
        data-aks-prisms={physicalLayer?.group.uuid}
        data-aks-load-segments={loadLayer?.segments}
      >
        <ObservePerformance key={scenePackage.model.scene.uuid} />
        {!nodesAndLines && <ViewportLighting target={lightTarget} sphere={sphere} span={span} />}
        <primitive object={lightTarget} />
        <primitive object={scenePackage.model.scene} visible={!analytical || analytical.overlay} />
        {cplaneGridLayer && <primitive object={cplaneGridLayer.group} />}
        {analyticalLayer && <primitive object={analyticalLayer.group} />}
        {physicalLayer && <primitive object={physicalLayer.group} />}
        {loadLayer && <primitive object={loadLayer.group} />}
        {diagnosticMarker && <primitive object={diagnosticMarker.object} />}
        {hover && <primitive object={hover.object} />}
        {highlight && <primitive object={highlight.object} />}
        {previewLayer && <primitive object={previewLayer.group} />}
        <primitive
          object={cadAxes}
          visible={analytical ? Boolean(options?.references) : settings.axes}
          userData={{ ggInspectionHelper: "axes" }}
          position={data?.globalOrigin ?? [origin.x, origin.y, origin.z]}
        />
        <primitive
          object={grid}
          visible={!cplaneGridLayer && showGrid}
          userData={{ ggInspectionHelper: "grid" }}
          position={data ? [sphere.center.x, data.globalOrigin[1] - span * 0.0001, sphere.center.z] : [sphere.center.x, origin.y - span * 0.0001, sphere.center.z]}
        />
        {settings.ground && !analytical && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[sphere.center.x, origin.y - span * 0.0002, sphere.center.z]}
            receiveShadow
          >
            <planeGeometry args={[span, span]} />
            <meshStandardMaterial color={profile.groundColor ?? "#9ca7ac"} roughness={1} />
          </mesh>
        )}
        <SceneController
          scenePackage={scenePackage}
          restBounds={restBounds}
          acceptCommand={acceptCommand}
          command={command}
          mode={mode}
          selectedIds={selectedIds}
          hoveredId={hoveredId}
          hiddenIds={hiddenIds}
          isolatedIds={isolatedIds}
          multiSelectMode={multiSelectMode}
          onSelect={onSelect}
          onHover={onHover}
          onContextMenu={onContextMenu}
          onContextLost={onContextLost}
          analytical={analytical}
          analyticalLayer={analyticalLayer}
          physicalLayer={physicalLayer}
          loadLayer={loadLayer}
        />
      </Canvas>
    </RenderBoundary>
  );
}
