import { dxfInventory, reconstructDxfSection, type DxfOptions, type DxfReconstruction } from "./dxf-import.ts";
import { inspectDxf, type DxfFileIssue, type DxfInspection } from "./dxf-parser.ts";

export type DxfRequest = { type: "inspect"; bytes: ArrayBuffer; fileName: string }
  | { type: "reconstruct"; id: number; options: DxfOptions };
export type DxfMessage =
  | { type: "error"; code: DxfFileIssue; line?: number }
  | { type: "inventory"; inventory: ReturnType<typeof dxfInventory>; sha256?: string }
  | { type: "result"; id: number; result: DxfReconstruction };

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<DxfRequest>) => void) | null;
  postMessage: (message: DxfMessage) => void;
};

let document: DxfInspection | undefined;
worker.onmessage = async ({ data }) => {
  if (data.type === "inspect") {
    const parsed = inspectDxf(new Uint8Array(data.bytes), data.fileName);
    if (!parsed.ok) { worker.postMessage({ type: "error", code: parsed.code, line: parsed.line }); return; }
    document = parsed.value;
    let sha256: string | undefined;
    try {
      const digest = await crypto.subtle.digest("SHA-256", data.bytes);
      sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    } catch { /* Hashing is optional on browser contexts without SubtleCrypto. */ }
    worker.postMessage({ type: "inventory", inventory: dxfInventory(document), sha256 });
  } else if (document) {
    worker.postMessage({ type: "result", id: data.id, result: reconstructDxfSection(document, data.options) });
  }
};
