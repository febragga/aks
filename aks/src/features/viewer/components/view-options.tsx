"use client";

import { useState } from "react";
import type { ImportedScene } from "../../../lib/geogen/importers/akg-gltf";
import type { Filters } from "../../../lib/geogen/domain/visibility";
import { viewHeightAtDistance, type Projection, type ViewLayout, type ViewPreset } from "../scene/camera-state";
import {
  preferenceKey,
  readLocalList,
  restoreDisplay,
  validNamedView,
  writeLocalList,
  type NamedView,
} from "../state/local-preferences";
import { useInspection } from "../state/inspection-store";
import { usePresentation } from "../state/presentation-store";
import { useViewerStore } from "../state/viewer-store";
import { useOrganizationStore } from "../state/organization-store";
import { layouts, presets, v05 } from "../v05-copy";

export function ViewOptions({ loaded }: { loaded: ImportedScene }) {
  const active = usePresentation((state) => state.active);
  const layout = usePresentation((state) => state.layout);
  const maximized = usePresentation((state) => state.maximized);
  const projection = usePresentation((state) => state.projections[state.active]);
  const syncTarget = usePresentation((state) => state.syncTarget);
  const syncZoom = usePresentation((state) => state.syncZoom);
  const shareSelection = usePresentation((state) => state.shareSelection);
  const shareVisibility = usePresentation((state) => state.shareVisibility);
  const access = usePresentation((state) => state.access);
  const key = preferenceKey("views", loaded.sceneGraph.fileName, loaded.sceneGraph.fileSizeBytes, loaded.binarySha256 ?? null);
  const [views, setViews] = useState(() => readLocalList<NamedView>(key, undefined, validNamedView));
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const view = views.find((item) => item.id === chosen);

  function save(entries: NamedView[]) {
    setViews(entries);
    setStatus(writeLocalList(key, entries) ? "" : v05.localFailure);
  }

  function capture(id: string, title: string) {
    const pose = access?.pose(active);
    if (!pose) return;
    const { display, layout, maximized } = usePresentation.getState();
    const { filters, hiddenIds, hiddenGroupKeys, isolatedIds } = useViewerStore.getState();
    const poses = Array.from({ length: 4 }, (_, slot) => access?.pose(slot) ?? null);
    const inspection = useInspection.getState().preset();
    return {
      id,
      name: title,
      pose,
      display,
      visibility: { filters, hiddenIds, hiddenGroupKeys, isolatedIds },
      regions: { layout, active, maximized, poses },
      inspection,
    } satisfies NamedView;
  }

  function create() {
    if (!name.trim()) return;
    const next = capture(crypto.randomUUID(), name.trim());
    if (next) {
      save([...views, next]);
      setChosen(next.id);
      useInspection.setState({ viewName: next.name });
    }
  }

  return (
    <>
      <label>
        {v05.layout}
        <select value={layout} onChange={(event) => usePresentation.getState().setLayout(event.currentTarget.value as ViewLayout)}>
          {Object.entries(layouts).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <label>
        {v05.orientation}
        <select
          key={active}
          value=""
          onChange={(event) => {
            if (event.currentTarget.value) access?.preset(event.currentTarget.value as ViewPreset);
          }}
        >
          <option value="">Escolher orientação</option>
          {Object.entries(presets).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <label>
        {v05.projection}
        <select
          value={projection}
          onChange={(event) => {
            if (event.currentTarget.value) access?.projection(event.currentTarget.value as Projection);
          }}
        >
          <option value="perspective">{v05.perspective}</option>
          <option value="orthographic">{v05.orthographic}</option>
        </select>
      </label>
      {layout !== "single" && (
        <div className="gg-v05-checks">
          <label>
            <input type="checkbox" checked={syncTarget} onChange={(event) => usePresentation.setState({ syncTarget: event.currentTarget.checked })} />
            {v05.syncTarget}
          </label>
          <label>
            <input type="checkbox" checked={syncZoom} onChange={(event) => usePresentation.setState({ syncZoom: event.currentTarget.checked })} />
            {v05.syncZoom}
          </label>
          <label>
            <input type="checkbox" checked={shareSelection} onChange={(event) => usePresentation.setState({ shareSelection: event.currentTarget.checked })} />
            {v05.selectionShared}
          </label>
          <label>
            <input type="checkbox" checked={shareVisibility} onChange={(event) => usePresentation.setState({ shareVisibility: event.currentTarget.checked })} />
            {v05.visibilityShared}
          </label>
          <button type="button" className="gg-btn gg-btn--secondary" onClick={usePresentation.getState().toggleMaximize}>
            {maximized === null ? v05.maximize : v05.restoreLayout}
          </button>
        </div>
      )}
      {Boolean(loaded.data.namedViews?.length) && (
        <label>
          Vistas importadas
          <select
            disabled={!access}
            value=""
            onChange={(event) => {
              const imported = loaded.data.namedViews?.find((entry) => entry.id === event.currentTarget.value);
              if (!imported) return;
              const distance = Math.hypot(...imported.position.map((coordinate, i) => coordinate - imported.target[i]));
              const fov = imported.verticalFovDeg && imported.verticalFovDeg >= 1 && imported.verticalFovDeg <= 170 ? imported.verticalFovDeg : undefined;
              access?.apply({
                position: [...imported.position],
                target: [...imported.target],
                up: [...imported.up],
                projection: imported.projection,
                verticalFovDeg: imported.projection === "perspective" ? fov : undefined,
                height: imported.height && imported.height > 0 ? imported.height : viewHeightAtDistance(distance, fov),
              });
              useInspection.setState({ viewName: imported.name });
            }}
          >
            <option value="">Escolher vista</option>
            {loaded.data.namedViews?.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <h3 className="gg-v05-subtitle">{v05.named}</h3>
      <label>
        {v05.named}
        <select
          value={chosen}
          onChange={(event) => {
            const id = event.currentTarget.value;
            setChosen(id);
            setName(views.find((item) => item.id === id)?.name ?? "");
          }}
        >
          <option value="">Escolher vista</option>
          {views.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {v05.name}
        <input maxLength={80} value={name} onChange={(event) => setName(event.currentTarget.value)} />
      </label>
      <div className="gg-v05-actions">
        <button type="button" className="gg-btn gg-btn--primary" disabled={!name.trim() || !access} onClick={create}>
          {v05.save}
        </button>
        <button
          type="button"
          className="gg-btn gg-btn--secondary"
          disabled={!view || !access}
          onClick={() => {
            if (!view?.pose || !view.visibility || !view.display) return;
            if (view.regions && access) {
              const { layout, active, maximized, poses } = view.regions;
              usePresentation.setState({ layout, active, maximized, display: restoreDisplay(view.display) });
              poses.forEach((pose, slot) => {
                if (pose && usePresentation.getState().access === access) access.applySlot(slot, pose);
              });
            } else {
              access?.apply(view.pose);
              usePresentation.setState({ display: restoreDisplay(view.display) });
            }
            useInspection.getState().restorePreset(view.inspection, view.name);
            const org = useOrganizationStore.getState().doc;
            const layerIds = new Set(org.userLayers.map(({ id }) => id));
            const groupIds = new Set(org.userGroups.map(({ id }) => id));
            const ids = new Set(loaded.sceneGraph.componentOrder);
            const { userLayer, userGroup, ...baseFilters } = view.visibility.filters;
            const filters: Filters = baseFilters;
            const validLayers = userLayer?.filter((id) => layerIds.has(id));
            const validGroups = userGroup?.filter((id) => groupIds.has(id));
            if (validLayers?.length) filters.userLayer = validLayers;
            if (validGroups?.length) filters.userGroup = validGroups;
            useViewerStore.setState({
              filters,
              beforeIsolation: null,
              hiddenIds: view.visibility.hiddenIds.filter((id) => ids.has(id)),
              isolatedIds: view.visibility.isolatedIds?.filter((id) => ids.has(id)) ?? null,
              hiddenGroupKeys: (view.visibility.hiddenGroupKeys ?? []).filter((k) =>
                k.startsWith("user:")
                  ? groupIds.has(k.slice(5))
                  : k.startsWith("cad:") && Object.hasOwn(loaded.sceneGraph.groups, k.slice(4))
              ),
            });
          }}
        >
          {v05.apply}
        </button>
        <button
          type="button"
          className="gg-btn gg-btn--secondary"
          disabled={!view || !access}
          onClick={() => {
            if (!view) return;
            const next = capture(view.id, view.name);
            if (next) save(views.map((item) => (item.id === view.id ? next : item)));
          }}
        >
          {v05.update}
        </button>
        <button
          type="button"
          className="gg-btn gg-btn--ghost"
          disabled={!view || !name.trim()}
          onClick={() => {
            if (view) save(views.map((item) => (item.id === view.id ? { ...item, name: name.trim() } : item)));
          }}
        >
          {v05.rename}
        </button>
        <button
          type="button"
          className="gg-btn gg-btn--ghost"
          disabled={!view}
          onClick={() => {
            if (!view) return;
            const next = { ...view, id: crypto.randomUUID(), name: view.name + " · cópia" };
            save([...views, next]);
            setChosen(next.id);
            setName(next.name);
          }}
        >
          {v05.duplicate}
        </button>
        <button
          type="button"
          className="gg-btn gg-btn--ghost"
          disabled={!view}
          onClick={() => {
            save(views.filter((item) => item.id !== chosen));
            setChosen("");
            setName("");
          }}
        >
          {v05.remove}
        </button>
      </div>
      {status && <p role="status">{status}</p>}
    </>
  );
}
