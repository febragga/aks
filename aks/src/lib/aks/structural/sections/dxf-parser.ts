import type { DxfUnit, Point2, Vector } from "../model.ts";

export const dxfLimits = { bytes: 16 * 1024 * 1024, groups: 500_000, entities: 20_000, segments: 20_000,
  vertices: 8192, magnitude: 1e12, comparisons: 2_000_000 } as const;
export const dxfMetersPerUnit: Record<DxfUnit, number> = { mm: .001, cm: .01, m: 1, in: .0254, ft: .3048 };
const unitCodes = new Map<number, DxfUnit>([[1, "in"], [2, "ft"], [4, "mm"], [5, "cm"], [6, "m"]]);

export type DxfFileIssue = "cancelled" | "invalid-extension" | "file-too-large" | "binary-dxf-unsupported"
  | "invalid-dxf" | "entity-limit-exceeded" | "group-limit-exceeded" | "invalid-encoding";

export interface DxfVertex {
  readonly point: Point2;
  readonly bulge: number;
  readonly z?: number;
}
type DxfShape =
  | { kind: "line"; a: Vector; b: Vector }
  | { kind: "polyline"; elevation: number; normal: Vector; closed: boolean; vertices: readonly DxfVertex[] }
  | { kind: "arc" | "circle"; center: Vector; normal: Vector; radius: number; startRad: number; sweepRad: number };

export interface DxfEntityInfo {
  readonly id: string;
  readonly type: string;
  readonly layer: string;
  readonly handle?: string;
  readonly line: number;
  readonly status: "supported" | "annotation" | "unsupported" | "paper" | "invalid";
}
export type DxfEntity = DxfEntityInfo & { readonly shape?: DxfShape };

export interface DxfInspection {
  readonly fileName: string;
  readonly size: number;
  readonly encoding: "utf-8" | "windows-1252";
  readonly version?: string;
  readonly declaredUnitCode?: number;
  readonly declaredUnit: DxfUnit | null;
  readonly measurement?: number;
  readonly layers: readonly string[];
  readonly entities: readonly DxfEntity[];
  readonly blockDefinitions: number;
}
export type DxfParseResult = { ok: true; value: DxfInspection } | { ok: false; code: DxfFileIssue; line?: number };

type Group = { code: number; value: string; line: number };
type RecordData = { marker: Group; groups: Group[] };
const numberToken = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
const integerToken = /^[+-]?\d+$/;
const annotationTypes = new Set(["TEXT", "MTEXT", "DIMENSION", "LEADER", "MLEADER", "TOLERANCE", "POINT", "VIEWPORT", "ATTDEF", "ATTRIB"]);
const supportedTypes = new Set(["LINE", "LWPOLYLINE", "POLYLINE", "ARC", "CIRCLE"]);
const label = (value: string) => value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, "").slice(0, 255);
// The DOS path and UNC prefixes are discarded even when the caller passes a full path.
export const dxfBaseName = (name: string) => label(name.split(/[\\/]/).at(-1) ?? "");

class FileIssue extends Error {
  readonly code: DxfFileIssue;
  readonly line?: number;
  constructor(code: DxfFileIssue, line?: number) {
    super(code);
    this.code = code;
    this.line = line;
  }
}
class InvalidEntity extends Error {}
class UnsupportedEntity extends Error {}

function groupValue(groups: readonly Group[], code: number) {
  return groups.find((group) => group.code === code)?.value;
}
function real(value: string | undefined, fallback?: number) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (value === undefined || !numberToken.test(value)) throw new InvalidEntity();
  const result = Number(value);
  if (!Number.isFinite(result) || Math.abs(result) > dxfLimits.magnitude) throw new InvalidEntity();
  return result;
}
function whole(value: string | undefined, fallback?: number) {
  const n = real(value, fallback);
  if (!Number.isSafeInteger(n)) throw new InvalidEntity();
  return n;
}
function vector(groups: readonly Group[], base: number): Vector {
  return [real(groupValue(groups, base)), real(groupValue(groups, base + 10)), real(groupValue(groups, base + 20), 0)];
}
function extrusion(groups: readonly Group[]): Vector {
  const direction: Vector = [real(groupValue(groups, 210), 0), real(groupValue(groups, 220), 0), real(groupValue(groups, 230), 1)];
  if (Math.hypot(...direction) === 0) throw new InvalidEntity();
  return direction;
}

function* readGroups(text: string, signal?: AbortSignal): Generator<Group> {
  const eol = /\r\n|\n|\r/g;
  let offset = 0, line = 0;
  function nextLine() {
    if (offset >= text.length) return;
    const start = offset;
    const newline = eol.exec(text);
    offset = newline ? eol.lastIndex : text.length;
    line++;
    return text.slice(start, newline?.index ?? offset);
  }
  let count = 0;
  for (let raw = nextLine(); raw !== undefined; raw = nextLine()) {
    if (count % 1024 === 0 && signal?.aborted) throw new FileIssue("cancelled");
    const rawCode = raw.trim();
    const codeLine = line;
    if (!rawCode && !text.slice(offset).trim()) break;
    if (++count > dxfLimits.groups) throw new FileIssue("group-limit-exceeded", codeLine);
    const value = nextLine();
    const code = Number(rawCode);
    if (value === undefined || !integerToken.test(rawCode) || code < -5 || code > 1071 || value.length > 65536) {
      throw new FileIssue("invalid-dxf", codeLine);
    }
    if (code !== 999) yield { code, value: value.trim(), line: codeLine };
  }
}

function* records(groups: Iterable<Group>): Generator<RecordData> {
  let record: RecordData | undefined;
  for (const group of groups) {
    if (group.code === 0) {
      if (record) yield record;
      record = { marker: group, groups: [] };
    } else {
      if (!record) throw new FileIssue("invalid-dxf", group.line);
      record.groups.push(group);
    }
  }
  if (record) yield record;
}

function hasWidth(groups: readonly Group[], codes: readonly number[]) {
  return groups.some(({ code, value }) => codes.includes(code) && real(value) !== 0);
}

function lwVertices(groups: readonly Group[]) {
  const vertices: DxfVertex[] = [];
  let x: number | undefined, y: number | undefined, bulge: number | undefined;
  function finish() {
    if (x === undefined) return;
    if (y === undefined) throw new InvalidEntity();
    vertices.push({ point: [x, y], bulge: bulge ?? 0 });
  }
  for (const group of groups) {
    if (group.code === 10) {
      finish();
      x = real(group.value);
      y = bulge = undefined;
    } else if (group.code === 20) {
      if (x === undefined || y !== undefined) throw new InvalidEntity();
      y = real(group.value);
    } else if (group.code === 42) {
      if (x === undefined || bulge !== undefined) throw new InvalidEntity();
      bulge = real(group.value);
    }
  }
  finish();
  const declaredCount = groupValue(groups, 90);
  if ((declaredCount !== undefined && vertices.length !== whole(declaredCount)) || vertices.length < 2) throw new InvalidEntity();
  return vertices;
}

function shapeOf(record: RecordData, subrecords: readonly RecordData[]): DxfShape {
  const { groups } = record;
  const type = record.marker.value;
  if (hasWidth(groups, [39])) throw new UnsupportedEntity();
  if (type === "LINE") return { kind: "line", a: vector(groups, 10), b: vector(groups, 11) };
  const normal = extrusion(groups);
  if (type === "CIRCLE" || type === "ARC") {
    const radius = real(groupValue(groups, 40));
    if (radius <= 0) throw new InvalidEntity();
    const circle = type === "CIRCLE";
    const start = circle ? 0 : real(groupValue(groups, 50));
    const end = circle ? 360 : real(groupValue(groups, 51));
    const rawSweep = circle ? 360 : ((end - start) % 360 + 360) % 360;
    const sweep = circle ? 360 : rawSweep === 0 && end !== start ? 360 : rawSweep;
    if (sweep <= 0) throw new InvalidEntity();
    return { kind: circle ? "circle" : "arc", center: vector(groups, 10), normal, radius,
      startRad: (start % 360) * Math.PI / 180, sweepRad: sweep * Math.PI / 180 };
  }
  const flags = whole(groupValue(groups, 70), 0);
  if ((flags & ~129) || hasWidth(groups, [40, 41, 43])) throw new UnsupportedEntity();
  const lw = type === "LWPOLYLINE";
  const vertices = lw ? lwVertices(groups) : subrecords.map(({ groups: pointGroups }) => {
    if (whole(groupValue(pointGroups, 70), 0) !== 0 || hasWidth(pointGroups, [40, 41])) throw new UnsupportedEntity();
    const [x, y] = vector(pointGroups, 10);
    const vertexZ = groupValue(pointGroups, 30);
    return { point: [x, y] as Point2, bulge: real(groupValue(pointGroups, 42), 0), ...(vertexZ !== undefined ? { z: real(vertexZ) } : {}) };
  });
  if (vertices.length < 2) throw new InvalidEntity();
  return { kind: "polyline", elevation: real(groupValue(groups, lw ? 38 : 30), 0), normal, closed: Boolean(flags & 1), vertices };
}

function entityRecord(record: RecordData, id: string, vertices: readonly RecordData[]): DxfEntity {
  const { marker, groups } = record;
  const type = marker.value;
  const info = { id, type: label(type), layer: label(groupValue(groups, 8) || "0"),
    handle: label(groupValue(groups, 5) ?? "") || undefined, line: marker.line };
  try {
    const space = whole(groupValue(groups, 67), 0);
    if (space !== 0) return { ...info, status: "paper" };
    if (annotationTypes.has(type)) return { ...info, status: "annotation" };
    if (!supportedTypes.has(type)) return { ...info, status: "unsupported" };
    return { ...info, status: "supported", shape: shapeOf(record, vertices) };
  } catch (error) {
    if (error instanceof UnsupportedEntity) return { ...info, status: "unsupported" };
    if (error instanceof InvalidEntity) return { ...info, status: "invalid" };
    throw error;
  }
}

export function inspectDxf(bytes: Uint8Array, name: string, signal?: AbortSignal): DxfParseResult {
  const fileName = dxfBaseName(name);
  if (signal?.aborted) return { ok: false, code: "cancelled" };
  if (!/\.dxf$/i.test(fileName)) return { ok: false, code: "invalid-extension" };
  if (bytes.byteLength > dxfLimits.bytes) return { ok: false, code: "file-too-large" };
  const signature = new TextDecoder().decode(bytes.subarray(0, 22));
  if (signature.startsWith("AutoCAD Binary DXF")) return { ok: false, code: "binary-dxf-unsupported" };
  if (/^AC10\d\d/.test(signature) || !bytes.length) return { ok: false, code: "invalid-dxf" };
  let encoding: DxfInspection["encoding"] = "utf-8";
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { encoding = "windows-1252"; text = new TextDecoder(encoding).decode(bytes); }
  if (text.includes("\u0000")) return { ok: false, code: "invalid-encoding" };

  try {
    const entities: DxfEntity[] = [];
    const layers = new Set<string>();
    let version: string | undefined, declaredUnitCode: number | undefined, measurement: number | undefined;
    let section: string | undefined, foundEntities = false, eof = false, blockDefinitions = 0, rawCount = 0;
    let polyline: RecordData | undefined, vertices: RecordData[] = [];
    const append = (record: RecordData, points: readonly RecordData[] = []) => {
      const info = entityRecord(record, String(entities.length + 1), points);
      entities.push(info);
      layers.add(info.layer);
    };
    for (const record of records(readGroups(text, signal))) {
      const { marker, groups } = record;
      if (eof) throw new FileIssue("invalid-dxf", marker.line);
      if (section && marker.value === "ENDSEC") {
        if (polyline || groups.length) throw new FileIssue("invalid-dxf", marker.line);
        section = undefined;
        continue;
      }
      if (!section && marker.value === "EOF" && !groups.length) { eof = true; continue; }
      if (marker.value === "SECTION") {
        if (section || groups[0]?.code !== 2) throw new FileIssue("invalid-dxf", marker.line);
        section = groups[0].value;
        if (section === "HEADER") {
          for (let i = 1; i < groups.length - 1; i++) {
            if (groups[i].code !== 9) continue;
            const next = groups[i + 1], key = groups[i].value;
            if (key === "$ACADVER" && next.code === 1) version = label(next.value);
            if (key === "$DWGCODEPAGE" && encoding === "windows-1252" && next.value.toUpperCase() !== "ANSI_1252") {
              throw new FileIssue("invalid-encoding", next.line);
            }
            if (next.code !== 70 || !integerToken.test(next.value) || !Number.isSafeInteger(Number(next.value))) continue;
            if (key === "$INSUNITS") declaredUnitCode = Number(next.value);
            if (key === "$MEASUREMENT") measurement = Number(next.value);
          }
        }
        if (section === "ENTITIES") {
          if (foundEntities || groups.length !== 1) throw new FileIssue("invalid-dxf", marker.line);
          foundEntities = true;
        }
        continue;
      }
      if (!section) throw new FileIssue("invalid-dxf", marker.line);
      if (section === "BLOCKS" && marker.value === "BLOCK") blockDefinitions++;
      if (section === "TABLES" && marker.value === "LAYER") layers.add(label(groupValue(groups, 2) || "0"));
      if (section !== "ENTITIES") continue;
      if (++rawCount > dxfLimits.entities) throw new FileIssue("entity-limit-exceeded", marker.line);
      if (polyline) {
        if (marker.value === "VERTEX") { vertices.push(record); continue; }
        if (marker.value !== "SEQEND") throw new FileIssue("invalid-dxf", marker.line);
        append(polyline, vertices);
        polyline = undefined;
        vertices = [];
      } else if (marker.value === "POLYLINE") polyline = record;
      else if (marker.value === "VERTEX" || marker.value === "SEQEND") throw new FileIssue("invalid-dxf", marker.line);
      else append(record);
    }
    if (section || !eof || !foundEntities) return { ok: false, code: "invalid-dxf" };
    return { ok: true, value: { fileName, size: bytes.byteLength, encoding, version, declaredUnitCode, measurement,
      declaredUnit: unitCodes.get(declaredUnitCode ?? 0) ?? null, layers: [...layers].sort(), entities, blockDefinitions } };
  } catch (error) {
    if (error instanceof FileIssue) return { ok: false, code: error.code, line: error.line };
    throw error;
  }
}
