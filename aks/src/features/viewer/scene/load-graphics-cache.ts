import type { Vector } from "../../../lib/aks/structural/model.ts";
import { buildLoadLayer, type LoadSceneInput } from "./load-layer.ts";

type Graphic = ReturnType<typeof buildLoadLayer>;

/** One cache per viewport. Model object identity is an immutable content revision. */
export class LoadGraphicsCache {
  private entries = new Map<string, Graphic>();
  private model?: LoadSceneInput["model"];
  private active?: Graphic;
  private retired: Graphic[] = [];
  hits = 0;
  misses = 0;
  bytes = 0;
  readonly maxEntries: number;
  readonly maxBytes: number;

  constructor(maxEntries = 8, maxBytes = 64 * 1024 * 1024) {
    this.maxEntries = maxEntries;
    this.maxBytes = maxBytes;
  }

  acquire(input: LoadSceneInput, origin: Vector, span: number, dark: boolean) {
    if (this.model !== input.model) {
      this.retired.push(...this.entries.values());
      this.entries.clear();
      this.bytes = 0;
      this.model = input.model;
    }
    const key = input.cacheKey === undefined ? undefined : JSON.stringify([input.cacheKey, input.scale, origin, span, dark]);
    const known = key === undefined ? undefined : this.entries.get(key);
    if (known && key !== undefined) {
      this.hits++;
      this.entries.delete(key);
      this.entries.set(key, known);
      return known;
    }
    this.misses++;
    const graphic = buildLoadLayer(input, origin, span, dark);
    if (key === undefined || graphic.estimatedBytes > this.maxBytes || this.maxEntries === 0) this.retired.push(graphic);
    else {
      this.entries.set(key, graphic);
      this.bytes += graphic.estimatedBytes;
    }
    return graphic;
  }

  commit(active?: Graphic, retained: readonly Graphic[] = active ? [active] : []) {
    this.active = active;
    const pinned = new Set(retained);
    this.retired = this.retired.filter((graphic) => {
      if (pinned.has(graphic)) return true;
      graphic.dispose();
      return false;
    });
    for (const [key, graphic] of this.entries) {
      if (this.entries.size <= this.maxEntries && this.bytes <= this.maxBytes) break;
      if (pinned.has(graphic)) continue;
      this.entries.delete(key);
      this.bytes -= graphic.estimatedBytes;
      graphic.dispose();
    }
  }

  dispose() {
    for (const graphic of new Set([...this.entries.values(), ...this.retired, ...(this.active ? [this.active] : [])])) graphic.dispose();
    this.entries.clear();
    this.retired = [];
    this.active = undefined;
    this.model = undefined;
    this.bytes = 0;
  }
}
