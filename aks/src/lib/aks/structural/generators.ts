import { add, cleanZero, finiteVector } from "./geometry.ts";
import type { MemberType, Provenance, StructuralMember, StructuralNode, Vector } from "./model.ts";

export type GeneratorSpec =
  | {
      readonly kind: "portal-frame";
      readonly origin: Vector;
      readonly spansX: number;
      readonly spanLengthM: number;
      readonly stories: number;
      readonly storyHeightM: number;
    }
  | {
      readonly kind: "spatial-frame";
      readonly origin: Vector;
      readonly baysX: number;
      readonly bayLengthXM: number;
      readonly baysY: number;
      readonly bayLengthYM: number;
      readonly stories: number;
      readonly storyHeightM: number;
    }
  | {
      readonly kind: "truss-simple" | "truss-warren";
      readonly origin: Vector;
      readonly spanM: number;
      readonly heightM: number;
      readonly panels: number;
    };

export interface GeneratedPreview {
  readonly nodes: readonly { readonly tempId: string; readonly label: string; readonly position: Vector }[];
  readonly members: readonly {
    readonly tempId: string;
    readonly label: string;
    readonly startTempId: string;
    readonly endTempId: string;
    readonly type: MemberType;
  }[];
  readonly warnings: readonly string[];
}

export const MAX_GENERATED_ENTITIES = 10_000;

export function validateGeneratorSpec(spec: GeneratorSpec): string | null {
  if (!finiteVector(spec.origin)) return "invalid-position";
  if (spec.kind === "portal-frame") {
    if (!Number.isInteger(spec.spansX) || spec.spansX < 1 || spec.spansX > 50) return "invalid-parameters";
    if (!Number.isInteger(spec.stories) || spec.stories < 1 || spec.stories > 50) return "invalid-parameters";
    if (!(spec.spanLengthM > 0 && Number.isFinite(spec.spanLengthM))) return "invalid-parameters";
    if (!(spec.storyHeightM > 0 && Number.isFinite(spec.storyHeightM))) return "invalid-parameters";
    const total = (spec.spansX + 1) * (spec.stories + 1);
    if (total > MAX_GENERATED_ENTITIES) return "entity-limit-exceeded";
  } else if (spec.kind === "spatial-frame") {
    if (!Number.isInteger(spec.baysX) || spec.baysX < 1 || spec.baysX > 25) return "invalid-parameters";
    if (!Number.isInteger(spec.baysY) || spec.baysY < 1 || spec.baysY > 25) return "invalid-parameters";
    if (!Number.isInteger(spec.stories) || spec.stories < 1 || spec.stories > 25) return "invalid-parameters";
    if (!(spec.bayLengthXM > 0 && Number.isFinite(spec.bayLengthXM))) return "invalid-parameters";
    if (!(spec.bayLengthYM > 0 && Number.isFinite(spec.bayLengthYM))) return "invalid-parameters";
    if (!(spec.storyHeightM > 0 && Number.isFinite(spec.storyHeightM))) return "invalid-parameters";
    const total = (spec.baysX + 1) * (spec.baysY + 1) * (spec.stories + 1);
    if (total > MAX_GENERATED_ENTITIES) return "entity-limit-exceeded";
  } else {
    if (!Number.isInteger(spec.panels) || spec.panels < 2 || spec.panels > 100) return "invalid-parameters";
    if (!(spec.spanM > 0 && Number.isFinite(spec.spanM))) return "invalid-parameters";
    if (!(spec.heightM > 0 && Number.isFinite(spec.heightM))) return "invalid-parameters";
  }
  return null;
}

/**
 * Generates a non-mutating preview of nodes and members.
 * Deliberately creates ONLY geometric topology (nodes + members);
 * never fabricates supports, sections, materials, loads, or stability claims.
 */
export function previewGeneratedStructure(spec: GeneratorSpec): GeneratedPreview {
  const err = validateGeneratorSpec(spec);
  if (err) return { nodes: [], members: [], warnings: [err] };

  const nodes: { tempId: string; label: string; position: Vector }[] = [];
  const members: { tempId: string; label: string; startTempId: string; endTempId: string; type: MemberType }[] = [];
  let nSeq = 1;
  let mSeq = 1;

  const pushNode = (local: Vector): string => {
    const tempId = `gen-n-${nSeq}`;
    const label = `N${String(nSeq).padStart(3, "0")}`;
    nSeq++;
    nodes.push({ tempId, label, position: cleanZero(add(spec.origin, local)) });
    return tempId;
  };
  const pushMember = (startTempId: string, endTempId: string, type: MemberType) => {
    const tempId = `gen-m-${mSeq}`;
    const label = `M${String(mSeq).padStart(3, "0")}`;
    mSeq++;
    members.push({ tempId, label, startTempId, endTempId, type });
  };

  if (spec.kind === "portal-frame") {
    const grid: string[][] = [];
    for (let z = 0; z <= spec.stories; z++) {
      const row: string[] = [];
      for (let x = 0; x <= spec.spansX; x++) {
        row.push(pushNode([x * spec.spanLengthM, 0, z * spec.storyHeightM]));
      }
      grid.push(row);
    }
    // Columns
    for (let z = 0; z < spec.stories; z++) {
      for (let x = 0; x <= spec.spansX; x++) {
        pushMember(grid[z][x], grid[z + 1][x], "column");
      }
    }
    // Beams (stories >= 1)
    for (let z = 1; z <= spec.stories; z++) {
      for (let x = 0; x < spec.spansX; x++) {
        pushMember(grid[z][x], grid[z][x + 1], "beam");
      }
    }
  } else if (spec.kind === "spatial-frame") {
    const grid: string[][][] = [];
    for (let z = 0; z <= spec.stories; z++) {
      const level: string[][] = [];
      for (let y = 0; y <= spec.baysY; y++) {
        const row: string[] = [];
        for (let x = 0; x <= spec.baysX; x++) {
          row.push(pushNode([x * spec.bayLengthXM, y * spec.bayLengthYM, z * spec.storyHeightM]));
        }
        level.push(row);
      }
      grid.push(level);
    }
    // Columns
    for (let z = 0; z < spec.stories; z++) {
      for (let y = 0; y <= spec.baysY; y++) {
        for (let x = 0; x <= spec.baysX; x++) {
          pushMember(grid[z][y][x], grid[z + 1][y][x], "column");
        }
      }
    }
    // Beams along X and Y on elevated stories
    for (let z = 1; z <= spec.stories; z++) {
      for (let y = 0; y <= spec.baysY; y++) {
        for (let x = 0; x < spec.baysX; x++) {
          pushMember(grid[z][y][x], grid[z][y][x + 1], "beam");
        }
      }
      for (let y = 0; y < spec.baysY; y++) {
        for (let x = 0; x <= spec.baysX; x++) {
          pushMember(grid[z][y][x], grid[z][y + 1][x], "beam");
        }
      }
    }
  } else if (spec.kind === "truss-simple") {
    // Pratt-like simple planar truss in XZ plane
    const dx = spec.spanM / spec.panels;
    const bottom: string[] = [];
    const top: string[] = [];
    for (let i = 0; i <= spec.panels; i++) {
      bottom.push(pushNode([i * dx, 0, 0]));
    }
    for (let i = 0; i <= spec.panels; i++) {
      top.push(pushNode([i * dx, 0, spec.heightM]));
    }
    for (let i = 0; i < spec.panels; i++) {
      pushMember(bottom[i], bottom[i + 1], "truss");
      pushMember(top[i], top[i + 1], "truss");
    }
    for (let i = 0; i <= spec.panels; i++) {
      pushMember(bottom[i], top[i], "truss");
    }
    const mid = Math.floor(spec.panels / 2);
    for (let i = 0; i < spec.panels; i++) {
      if (i < mid) pushMember(bottom[i], top[i + 1], "truss");
      else pushMember(top[i], bottom[i + 1], "truss");
    }
  } else {
    // Warren truss in XZ plane (alternating diagonals)
    const dx = spec.spanM / spec.panels;
    const bottom: string[] = [];
    const top: string[] = [];
    for (let i = 0; i <= spec.panels; i++) {
      bottom.push(pushNode([i * dx, 0, 0]));
    }
    for (let i = 0; i < spec.panels; i++) {
      top.push(pushNode([(i + 0.5) * dx, 0, spec.heightM]));
    }
    for (let i = 0; i < spec.panels; i++) {
      pushMember(bottom[i], bottom[i + 1], "truss");
    }
    for (let i = 0; i < spec.panels - 1; i++) {
      pushMember(top[i], top[i + 1], "truss");
    }
    for (let i = 0; i < spec.panels; i++) {
      pushMember(bottom[i], top[i], "truss");
      pushMember(top[i], bottom[i + 1], "truss");
    }
  }

  return { nodes, members, warnings: [] };
}

export function materializeGeneratedStructure(
  spec: GeneratorSpec,
  nextNodeLabel: (index: number) => string,
  nextMemberLabel: (index: number) => string,
  makeId: () => string
): { nodes: StructuralNode[]; members: StructuralMember[] } | null {
  const preview = previewGeneratedStructure(spec);
  if (preview.warnings.length > 0 || !preview.nodes.length) return null;
  const provenance: Provenance = { origin: "parametric", method: spec.kind };
  const idMap = new Map<string, string>();
  const nodes: StructuralNode[] = preview.nodes.map((n, i) => {
    const id = makeId();
    idMap.set(n.tempId, id);
    return { id, label: nextNodeLabel(i), position: n.position, provenance };
  });
  const members: StructuralMember[] = preview.members.map((m, i) => ({
    id: makeId(),
    label: nextMemberLabel(i),
    startNodeId: idMap.get(m.startTempId)!,
    endNodeId: idMap.get(m.endTempId)!,
    type: m.type,
    provenance,
  }));
  return { nodes, members };
}
