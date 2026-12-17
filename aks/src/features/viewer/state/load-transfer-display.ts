import { create } from "zustand";

export interface LoadTransferLayerVisibility {
  readonly originalSurfaceLoads: boolean;
  readonly loadedRegions: boolean;
  readonly tributaryAreas: boolean;
  readonly spanningDirections: boolean;
  readonly supportingMembers: boolean;
  readonly generatedMemberLoads: boolean;
  readonly unassignedRegions: boolean;
  readonly transferDiagnostics: boolean;
}

export type LoadTransferLayerKey = keyof LoadTransferLayerVisibility;

export interface LoadTransferDisplayState {
  readonly enabled: boolean;
  readonly caseFilter: string | "all";
  readonly layers: LoadTransferLayerVisibility;
  readonly setEnabled: (enabled: boolean) => void;
  readonly setCaseFilter: (caseId: string | "all") => void;
  readonly toggleLayer: (key: LoadTransferLayerKey) => void;
  readonly setLayer: (key: LoadTransferLayerKey, visible: boolean) => void;
  readonly reset: () => void;
}

export const defaultLoadTransferLayers: LoadTransferLayerVisibility = {
  originalSurfaceLoads: true,
  loadedRegions: true,
  tributaryAreas: true,
  spanningDirections: true,
  supportingMembers: true,
  generatedMemberLoads: true,
  unassignedRegions: true,
  transferDiagnostics: true,
};

/**
 * Strictly visual state for LTR-15 Load Transfer 3D layers.
 * Completely decoupled from StructuralProject persistence and Undo/Redo history.
 */
export const useLoadTransferDisplay = create<LoadTransferDisplayState>((set) => ({
  enabled: false,
  caseFilter: "all",
  layers: defaultLoadTransferLayers,
  setEnabled: (enabled) => set({ enabled }),
  setCaseFilter: (caseFilter) => set({ caseFilter }),
  toggleLayer: (key) =>
    set((state) => ({
      enabled: true,
      layers: { ...state.layers, [key]: !state.layers[key] },
    })),
  setLayer: (key, visible) =>
    set((state) => ({
      layers: { ...state.layers, [key]: visible },
    })),
  reset: () => set({ enabled: false, caseFilter: "all", layers: defaultLoadTransferLayers }),
}));
