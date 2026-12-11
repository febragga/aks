import type { StructuralModel, Vector } from "../model.ts";

export function closedMemberBoundary(model: StructuralModel, selection: readonly string[]): readonly Vector[] | undefined {
  if (selection.length < 3) return;
  const ids = new Set(selection);
  const members = model.members.filter(({ id }) => ids.has(id));
  if (members.length !== selection.length) return;
  const nodes = new Map(model.nodes.map((node) => [node.id, node]));
  const neighbors = new Map<string, string[]>();
  for (const { startNodeId: a, endNodeId: b } of members) {
    if (a === b || neighbors.get(a)?.includes(b)) return;
    neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
    neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
  }
  if (neighbors.size !== members.length || [...neighbors.values()].some((items) => items.length !== 2)) return;
  const start = members[0].startNodeId;
  const path = new Set<string>();
  const points: Vector[] = [];
  let current = start;
  let previous: string | undefined;
  while (!path.has(current)) {
    const node = nodes.get(current);
    if (!node) return;
    path.add(current);
    points.push(node.position);
    const next = neighbors.get(current)!.find((id) => id !== previous)!;
    previous = current;
    current = next;
  }
  if (current === start && path.size === neighbors.size) return points;
}
