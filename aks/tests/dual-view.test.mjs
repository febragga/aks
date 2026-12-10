import assert from "node:assert/strict";
import test from "node:test";
import { createDualWorkspace, defaultPane, clampSplitRatio, decodeVisualPreferences, encodeVisualPreferences } from "../src/features/viewer/state/dual-view.ts";
import { loadExample } from "../src/lib/aks/structural/loads/examples.ts";
import { serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";
import { structuralSelectionBridge } from "../src/lib/aks/structural/selection-bridge.ts";
import { createStructuralHistory, canUndo } from "../src/lib/aks/structural/history.ts";

test("view presets, clipping and appearance stay outside canonical project and history", () => {
  const project = loadExample("combined", "Dual view isolation");
  const history = createStructuralHistory(10);
  const snapshot = serializeStructuralProject(project);
  const store = createDualWorkspace();
  store.getState().setPreset("split");
  store.getState().patchPane(0, { prismOpacity: .25, shading: "wireframe" });
  store.getState().patchPane(1, { clipping: { ...defaultPane("analytical").clipping, mode: "independent", enabled: true } });
  store.setState({ splitRatio: clampSplitRatio(.99), linked: false, isolated: true });
  assert.equal(store.getState().splitRatio, .75);
  assert.equal(store.getState().panes[0].clipping.mode, "shared");
  assert.equal(store.getState().panes[1].clipping.mode, "independent");
  assert.equal(store.getState().panes[1].layers.prisms, false);
  assert.equal(serializeStructuralProject(project), snapshot);
  assert.equal(project.schemaVersion, 1);
  assert.equal(store.getState().solverReady, undefined);
  assert.equal(canUndo(history), false);
});

test("visual preferences round-trip and reject corrupt or unsupported fields", () => {
  const preferences = decodeVisualPreferences(null, false);
  assert.equal(preferences.preset, "analytical");
  assert.deepEqual(decodeVisualPreferences(encodeVisualPreferences(preferences), false), preferences);
  assert.deepEqual(decodeVisualPreferences("{", false), preferences);
  const malformed = JSON.stringify({ version: 1, schema: "aks-dual-view-preferences", preset: "split",
    splitRatio: 4, cameraSync: "independent", splitOrientation: "diagonal", panes: [
      { ifcOpacity: -5, clipping: { normal: [0, 0, "Z"] }, shading: "unsupported", layers: { prisms: "yes", engine: true } },
    ] });
  const split = decodeVisualPreferences(malformed, true);
  assert.equal(split.splitRatio, .75);
  assert.equal(split.linked, false);
  assert.equal(split.orientation, "horizontal");
  assert.equal(split.panes[0].ifcOpacity, .05);
  assert.equal(split.panes[0].shading, "by-material");
  assert.deepEqual(split.panes[0].clipping.normal, [1, 0, 0]);
  assert.equal(split.panes[0].layers.prisms, false);
  assert.equal(split.panes[0].layers.engine, undefined);
});

test("bridge traverses explicit one-to-many and many-to-one links scoped to the loaded source", () => {
  const seed = loadExample("combined", "Links").models[0];
  const a = seed.members[0];
  const model = { ...seed, members: [a, { ...a, id: "second" }, { ...a, id: "unlinked" }],
    physicalAssociations: [[a.id, 12, "ifc"], [a.id, 14, "ifc"], ["second", 14, "ifc"], ["unlinked", 12, "different"]].map(([analyticalId, expressId, sourceId]) => ({
      analyticalId, physical: { sourceId, expressId }, relation: { sourceId, expressId: 8 }, method: "ifc-explicit",
    })) };
  const bridge = structuralSelectionBridge(model, "ifc", new Map([[12, "ifc-a"], [14, "ifc-b"], [15, "ifc-identical-name"]]));
  assert.deepEqual([...bridge.resolve([a.id]).physical], ["ifc-a", "ifc-b"]);
  assert.deepEqual([...bridge.resolve([], ["ifc-b"]).analytical], [a.id, "second"]);
  assert.equal(bridge.resolve([], ["ifc-identical-name"]).analytical.size, 0);
  assert.equal(bridge.resolve(["unlinked"]).physical.size, 0);
  assert.ok(bridge.incident.get(a.startNodeId).has(a.id));
});
