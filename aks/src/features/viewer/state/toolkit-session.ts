import { create } from "zustand";

/**
 * Minimal session state preserved for compatibility with viewer camera/inspection hooks.
 * Walk and architectural presentation playback are not part of AKS V0.1.0.
 */
export const useToolkit = create<{ walk: null; playback: null }>(() => ({
  walk: null,
  playback: null,
}));

export function endWalk() {
  // No-op in AKS V0.1.0
}

export function endPlayback() {
  // No-op in AKS V0.1.0
}
