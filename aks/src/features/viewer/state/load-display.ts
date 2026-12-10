import { create } from "zustand";

export type LoadingView = { readonly caseId: string; readonly scale: number; readonly labels: boolean; readonly visible: boolean };
const defaultView: LoadingView = { caseId: "", scale: 1, labels: false, visible: true };
const useLoadDisplay = create<{ modelId?: string; view: LoadingView }>(() => ({ view: defaultView }));

export function useLoadingView(modelId: string | undefined) {
  return useLoadDisplay((state) => state.modelId === modelId ? state.view : defaultView);
}

export function setLoadingView(modelId: string | undefined, view: LoadingView) {
  useLoadDisplay.setState({ modelId, view });
}
