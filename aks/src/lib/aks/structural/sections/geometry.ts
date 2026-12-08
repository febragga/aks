import type { Point2, SectionDefinition, SectionFamily, SectionGeometry } from "../model.ts";

export const profiles = {
  rectangle: { b: .2, h: .4 },
  square: { b: .2 },
  circle: { d: .1 },
  ellipse: { b: .2, h: .1 },
  triangle: { b: .2, h: .15 },
  i: { b: .15, h: .3, tw: .008, tf: .012, r: 0 },
  channel: { b: .08, h: .2, tw: .007, tf: .01, r: 0 },
  angle: { b: .08, h: .12, t: .008, r: 0 },
  tee: { b: .15, h: .2, tw: .008, tf: .012 },
  zee: { b: .1, h: .2, tw: .008, tf: .01 },
  rhs: { b: .1, h: .2, t: .005, ro: 0, ri: 0 },
  shs: { b: .1, t: .005, ro: 0, ri: 0 },
  chs: { d: .1, t: .005 },
} satisfies Record<SectionFamily, Record<string, number>>;

export const sectionFamilies = Object.keys(profiles) as SectionFamily[];

export type SectionIssue = "missing-dimensions" | "invalid-dimensions" | "incompatible-thickness"
  | "incompatible-radius" | "degenerate-contour" | "intersecting-contour" | "invalid-hole"
  | "disconnected-regions" | "unstable-geometry" | "unsupported-profile";

export type SectionContours = Readonly<{
  outer: readonly Point2[];
  holes: readonly (readonly Point2[])[];
  toleranceM: number;
}>;

type Ellipse = Readonly<{ a: number; b: number; innerRadius?: number }>;
export type GeneratedProfile = Readonly<{
  contours: SectionContours;
  approximation: boolean;
  ellipse?: Ellipse;
}>;

type Result<T> = { ok: true; value: T } | { ok: false; issue: SectionIssue; field?: string };

const cross = (a: Point2, b: Point2, c: Point2) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const distance = (a: Point2, b: Point2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const radiusKeys = new Set(["r", "ro", "ri"]);
const arcResolution = 128; // samples per full revolution, with cardinal points included

const rectangle = (b: number, h: number): Point2[] =>
  [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];

function ellipticalLoop(a: number, b: number): Point2[] {
  return Array.from({ length: arcResolution }, (_, index) => {
    const angle = index * 2 * Math.PI / arcResolution;
    return [a * Math.cos(angle), b * Math.sin(angle)];
  });
}

/** All generated fillets join orthogonal straight segments. */
function roundCorners(loop: readonly Point2[], radius: number, reentrant: boolean): Point2[] {
  if (!radius) return [...loop];
  return loop.flatMap((point, index): Point2[] => {
    const before = loop[(index + loop.length - 1) % loop.length];
    const after = loop[(index + 1) % loop.length];
    if ((cross(before, point, after) < 0) !== reentrant) return [point];
    const sizeBefore = distance(before, point);
    const sizeAfter = distance(point, after);
    const du = [(before[0] - point[0]) / sizeBefore, (before[1] - point[1]) / sizeBefore];
    const dv = [(after[0] - point[0]) / sizeAfter, (after[1] - point[1]) / sizeAfter];
    const center = [point[0] + radius * (du[0] + dv[0]), point[1] + radius * (du[1] + dv[1])];
    const start = Math.atan2(-dv[1], -dv[0]);
    const segments = arcResolution / 4;
    return Array.from({ length: segments + 1 }, (_, step) => {
      const angle = start + (reentrant ? -1 : 1) * Math.PI * step / (2 * segments);
      return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
    });
  });
}

export function generateProfile(definition: SectionDefinition): Result<GeneratedProfile> {
  const { family, dimensionsM: dimensions } = definition;
  if (!Object.hasOwn(profiles, family)) return { ok: false, issue: "unsupported-profile" };
  for (const [key, value] of Object.entries(dimensions)) {
    if (!Object.hasOwn(profiles[family], key) || !Number.isFinite(value)
      || (radiusKeys.has(key) ? value < 0 : value <= 0)) return { ok: false, issue: "invalid-dimensions", field: key };
  }
  for (const key of Object.keys(profiles[family])) {
    if (!radiusKeys.has(key) && !Object.hasOwn(dimensions, key)) return { ok: false, issue: "missing-dimensions", field: key };
  }
  const { b, h = b, d, t, tw, tf, r = 0, ro = 0, ri = 0 } = dimensions;
  const y = b / 2, z = h / 2, web = tw / 2;
  const thicknessError = { ok: false, issue: "incompatible-thickness" } as const;
  const radiusError = { ok: false, issue: "incompatible-radius" } as const;
  let outer: Point2[];
  let holes: Point2[][] = [];
  let ellipse: Ellipse | undefined;
  switch (family) {
    case "square":
    case "rectangle":
      outer = rectangle(b, h);
      break;
    case "circle":
    case "ellipse":
    case "chs": {
      if (family === "chs" && 2 * t >= d) return thicknessError;
      const a = (family === "ellipse" ? b : d) / 2;
      const vertical = family === "ellipse" ? h / 2 : a;
      const innerRadius = family === "chs" ? a - t : undefined;
      ellipse = { a, b: vertical, innerRadius };
      outer = ellipticalLoop(a, vertical);
      if (innerRadius !== undefined) holes = [ellipticalLoop(innerRadius, innerRadius).reverse()];
      break;
    }
    case "triangle":
      outer = [[-y, -z], [y, -z], [0, z]];
      break;
    case "i":
      if (tw >= b || 2 * tf >= h) return thicknessError;
      if (r >= Math.min(y - web, z - tf)) return radiusError;
      outer = roundCorners([[-y,-z],[y,-z],[y,-z+tf],[web,-z+tf],[web,z-tf],[y,z-tf],
        [y,z],[-y,z],[-y,z-tf],[-web,z-tf],[-web,-z+tf],[-y,-z+tf]], r, true);
      break;
    case "channel":
      if (tw >= b || 2 * tf >= h) return thicknessError;
      if (r >= Math.min(b - tw, z - tf)) return radiusError;
      outer = roundCorners([[-y,-z],[y,-z],[y,-z+tf],[-y+tw,-z+tf],[-y+tw,z-tf],[y,z-tf],[y,z],[-y,z]], r, true);
      break;
    case "angle":
      if (t >= Math.min(b, h)) return thicknessError;
      if (r >= Math.min(b, h) - t) return radiusError;
      outer = roundCorners([[-y,-z],[y,-z],[y,-z+t],[-y+t,-z+t],[-y+t,z],[-y,z]], r, true);
      break;
    case "tee":
      if (tw >= b || tf >= h) return thicknessError;
      outer = [[-web,-z],[web,-z],[web,z-tf],[y,z-tf],[y,z],[-y,z],[-y,z-tf],[-web,z-tf]];
      break;
    case "zee":
      if (tw >= b || 2 * tf >= h) return thicknessError;
      outer = [[web-b,-z],[web,-z],[web,z-tf],[b-web,z-tf],[b-web,z],[-web,z],[-web,-z+tf],[web-b,-z+tf]];
      break;
    case "rhs":
    case "shs":
      if (2 * t >= Math.min(b, h)) return thicknessError;
      if (ro >= Math.min(y, z) || ri >= Math.min(y, z) - t) return radiusError;
      outer = roundCorners(rectangle(b, h), ro, false);
      holes = [roundCorners(rectangle(b - 2 * t, h - 2 * t), ri, false).reverse()];
      break;
  }
  const scale = Math.max(b || 0, h || 0, d || 0);
  const toleranceM = scale * 1e-10;
  if (!Number.isFinite(toleranceM) || toleranceM <= 0 || scale < 1e-15 || scale > 1e15) {
    return { ok: false, issue: "unstable-geometry" };
  }
  // Straight, elliptic and concave-fillet families are simple by construction.
  // Independent tube radii require testing inner containment and wall clearance.
  let contours: SectionContours = { outer, holes, toleranceM };
  if (r || ro || ri || Object.values(dimensions).some((value) => value > 0 && value < toleranceM * 2)
    || family === "chs" && d - 2 * t < toleranceM * 128
    || (family === "rhs" || family === "shs") && Math.min(b, h) - 2 * t < toleranceM * 2
    || (family === "i" || family === "channel" || family === "zee") && Math.min(b - tw, h - 2 * tf) < toleranceM * 2
    || (family === "angle" && Math.min(b, h) - t < toleranceM * 2)
    || (family === "tee" && Math.min(b - tw, h - tf) < toleranceM * 2)) {
    const checked = validateContours({ outer: [outer], holes, toleranceM });
    if (!checked.ok) return checked;
    contours = checked.value;
  }
  return { ok: true, value: { contours, ellipse, approximation: Boolean(r || ro || ri) } };
}

function intersects(a: Point2, b: Point2, c: Point2, d: Point2, tolerance: number) {
  if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - tolerance || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - tolerance
    || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - tolerance || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - tolerance) return false;
  const orient = (p: Point2, q: Point2, r: Point2) => {
    const value = cross(p, q, r);
    return Math.abs(value) <= distance(p, q) * tolerance ? 0 : Math.sign(value);
  };
  const within = (p: Point2, q: Point2, r: Point2) =>
    r[0] >= Math.min(p[0], q[0]) - tolerance && r[0] <= Math.max(p[0], q[0]) + tolerance
    && r[1] >= Math.min(p[1], q[1]) - tolerance && r[1] <= Math.max(p[1], q[1]) + tolerance;
  const u = orient(a,b,c), v = orient(a,b,d), w = orient(c,d,a), x = orient(c,d,b);
  return (u * v < 0 && w * x < 0) || (!u && within(a,b,c)) || (!v && within(a,b,d))
    || (!w && within(c,d,a)) || (!x && within(c,d,b));
}

function inside(point: Point2, loop: readonly Point2[]) {
  let result = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [x, y] = loop[i], [u, v] = loop[j];
    if ((y > point[1]) !== (v > point[1]) && point[0] < x + (u - x) * (point[1] - y) / (v - y)) result = !result;
  }
  return result;
}

export function validateContours(geometry: SectionGeometry): Result<SectionContours> {
  if (geometry.outer.length !== 1) return { ok: false, issue: geometry.outer.length ? "disconnected-regions" : "degenerate-contour" };
  const tolerance = geometry.toleranceM;
  if (!Number.isFinite(tolerance) || tolerance <= 0) return { ok: false, issue: "unstable-geometry" };
  const loops: Point2[][] = [];
  const inputs = [geometry.outer[0], ...geometry.holes];
  // Pairwise edge checks are bounded for local untrusted project and IFC input.
  if (inputs.reduce((sum, loop) => sum + loop.length, 0) > 8192) return { ok: false, issue: "unsupported-profile" };
  for (const input of inputs) {
    if (input.some((point) => point.length !== 2 || !point.every(Number.isFinite))) return { ok: false, issue: "unstable-geometry" };
    const loop = [...input];
    if (loop.length > 1 && distance(loop[0], loop[loop.length - 1]) <= tolerance) loop.pop();
    if (loop.length < 3) return { ok: false, issue: "degenerate-contour" };
    let area2 = 0;
    let perimeter = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length], next = loop[(i + 2) % loop.length];
      const length = distance(a, b);
      if (length <= tolerance) return { ok: false, issue: "degenerate-contour" };
      if (Math.abs(cross(a, b, next)) <= tolerance * length
        && (b[0] - a[0]) * (next[0] - b[0]) + (b[1] - a[1]) * (next[1] - b[1]) < 0) {
        return { ok: false, issue: "intersecting-contour" };
      }
      perimeter += length;
      area2 += cross(loop[0], a, b);
      for (let j = i + 2; j < loop.length; j++) {
        if (i === 0 && j === loop.length - 1) continue;
        if (intersects(a, b, loop[j], loop[(j + 1) % loop.length], tolerance)) return { ok: false, issue: "intersecting-contour" };
      }
    }
    if (!Number.isFinite(area2)) return { ok: false, issue: "unstable-geometry" };
    if (Math.abs(area2) <= tolerance * perimeter) return { ok: false, issue: "degenerate-contour" };
    if ((area2 > 0) !== (loops.length === 0)) loop.reverse();
    loops.push(loop);
  }
  const [outer, ...holes] = loops;
  for (let i = 1; i < loops.length; i++) {
    const loop = loops[i];
    if (!inside(loop[0], outer)) return { ok: false, issue: "invalid-hole" };
    for (let j = 0; j < i; j++) {
      const other = loops[j];
      if (j > 0 && (inside(loop[0], other) || inside(other[0], loop))) return { ok: false, issue: "invalid-hole" };
      for (let a = 0; a < loop.length; a++) {
        for (let b = 0; b < other.length; b++) {
          if (intersects(loop[a], loop[(a + 1) % loop.length], other[b], other[(b + 1) % other.length], tolerance)) {
            return { ok: false, issue: "invalid-hole" };
          }
        }
      }
    }
  }
  return { ok: true, value: { outer, holes, toleranceM: tolerance } };
}
