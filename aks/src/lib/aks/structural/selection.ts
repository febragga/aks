import type { MemberType, StructuralModel, Vector } from "./model.ts";
import { structuralQuery } from "./query.ts";

export type SelectionFilter = "all" | "nodes" | "members" | "surfaces" | "references";

export interface ScreenRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export function normalizeRect(x0: number, y0: number, x1: number, y1: number): {
  readonly rect: ScreenRect;
  readonly mode: "window" | "crossing";
} {
  return {
    rect: {
      left: Math.min(x0, x1),
      right: Math.max(x0, x1),
      top: Math.min(y0, y1),
      bottom: Math.max(y0, y1),
    },
    // Standard CAD convention: Left->Right = Window (fully enclosed), Right->Left = Crossing (touches/intersects)
    mode: x1 >= x0 ? "window" : "crossing",
  };
}

function pointInRect(p: readonly [number, number], rect: ScreenRect): boolean {
  return p[0] >= rect.left && p[0] <= rect.right && p[1] >= rect.top && p[1] <= rect.bottom;
}

/** Liang-Barsky 2D segment-rectangle intersection check */
function segmentIntersectsRect(
  a: readonly [number, number],
  b: readonly [number, number],
  rect: ScreenRect
): boolean {
  if (pointInRect(a, rect) || pointInRect(b, rect)) return true;
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const checks: [number, number][] = [
    [-dx, a[0] - rect.left],
    [dx, rect.right - a[0]],
    [-dy, a[1] - rect.top],
    [dy, rect.bottom - a[1]],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function getHiddenEntityIds(model: StructuralModel): Set<string> {
  const hidden = new Set<string>();
  const visibleOverride = new Set<string>();
  for (const group of model.groups ?? []) {
    if (group.visible === false) {
      for (const id of group.entityIds) hidden.add(id);
    } else {
      for (const id of group.entityIds) visibleOverride.add(id);
    }
  }
  for (const id of visibleOverride) hidden.delete(id);
  return hidden;
}

export function entityMatchesFilter(model: StructuralModel, id: string, filter: SelectionFilter): boolean {
  if (filter === "all") return true;
  if (filter === "nodes") return model.nodes.some((n) => n.id === id);
  if (filter === "members") return model.members.some((m) => m.id === id);
  if (filter === "surfaces") return model.surfaces.some((s) => s.id === id);
  if (filter === "references") {
    return (
      model.supports.some((s) => s.id === id) ||
      model.connections.some((c) => c.id === id) ||
      model.releases.some((r) => r.id === id) ||
      model.loads.some((l) => l.id === id)
    );
  }
  return false;
}

export function selectByProjectedBox(
  model: StructuralModel,
  project: (point: Vector) => readonly [number, number] | null,
  rect: ScreenRect,
  mode: "window" | "crossing",
  filter: SelectionFilter = "all"
): string[] {
  const hidden = getHiddenEntityIds(model);
  const selected: string[] = [];
  const nodeMap = new Map(model.nodes.map((n) => [n.id, n]));

  if (filter === "all" || filter === "nodes") {
    for (const node of model.nodes) {
      if (hidden.has(node.id)) continue;
      const pt = project(node.position);
      if (pt && pointInRect(pt, rect)) selected.push(node.id);
    }
  }

  if (filter === "all" || filter === "members") {
    for (const member of model.members) {
      if (hidden.has(member.id)) continue;
      const start = nodeMap.get(member.startNodeId);
      const end = nodeMap.get(member.endNodeId);
      if (!start || !end) continue;
      const pA = project(start.position);
      const pB = project(end.position);
      if (!pA || !pB) continue;
      const hit = mode === "window" ? pointInRect(pA, rect) && pointInRect(pB, rect) : segmentIntersectsRect(pA, pB, rect);
      if (hit) selected.push(member.id);
    }
  }

  return selected;
}

export function selectIncidentMembersForNodes(model: StructuralModel, nodeIds: readonly string[]): string[] {
  const query = structuralQuery(model);
  const ids = new Set<string>();
  for (const nodeId of nodeIds) {
    for (const member of query.getIncidentMembers(nodeId)) {
      ids.add(member.id);
    }
  }
  return [...ids];
}

export function selectConnectedComponentForEntity(model: StructuralModel, entityId: string): string[] {
  const query = structuralQuery(model);
  const member = query.getMember(entityId);
  const seedNodeId = member ? member.startNodeId : query.getNode(entityId)?.id;
  if (!seedNodeId) return [];
  const component = query.getConnectedComponents().find((nodes) => nodes.includes(seedNodeId));
  if (!component) return [];
  const nodeSet = new Set(component);
  const memberIds = model.members
    .filter((m) => nodeSet.has(m.startNodeId) || nodeSet.has(m.endNodeId))
    .map((m) => m.id);
  return [...component, ...memberIds];
}

export function selectByGroup(model: StructuralModel, groupId: string): string[] {
  const group = (model.groups ?? []).find((g) => g.id === groupId);
  if (!group) return [];
  const validIds = new Set([...model.nodes.map((n) => n.id), ...model.members.map((m) => m.id)]);
  return group.entityIds.filter((id) => validIds.has(id));
}

export function selectMembersByType(model: StructuralModel, type: MemberType): string[] {
  return model.members.filter((m) => m.type === type).map((m) => m.id);
}

export function invertStructuralSelection(
  model: StructuralModel,
  currentIds: readonly string[],
  filter: SelectionFilter = "all"
): string[] {
  const current = new Set(currentIds);
  const hidden = getHiddenEntityIds(model);
  const pool: string[] = [];
  if (filter === "all" || filter === "nodes") {
    for (const n of model.nodes) if (!hidden.has(n.id)) pool.push(n.id);
  }
  if (filter === "all" || filter === "members") {
    for (const m of model.members) if (!hidden.has(m.id)) pool.push(m.id);
  }
  return pool.filter((id) => !current.has(id));
}
