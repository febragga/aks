import type { Box3, Object3D } from "three";
import type { SourceAsset } from "../../akg/model.ts";
import type { ViewerSceneGraph } from "../domain/model.ts";

export interface LoadedSceneModel {
  scene: Object3D;
  bounds: Box3;
  sourceNames: WeakMap<Object3D, string[]>;
  dispose: () => void;
}

export interface LoadedScenePackage {
  nativeSource?: SourceAsset;
  binarySha256?: string | null;
  model: LoadedSceneModel;
  sceneGraph: ViewerSceneGraph;
  objectByComponentId: Map<string, Object3D>;
  resolveComponentId: (object: Object3D | null) => string | null;
  dispose: () => void;
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const view = new Uint8Array(hashBuffer);
  return Array.from(view, (b) => b.toString(16).padStart(2, "0")).join("");
}
