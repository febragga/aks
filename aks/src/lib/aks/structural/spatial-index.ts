import { distance, memberGeometry } from "./geometry.ts";
import {
  geometryToleranceM,
  type StructuralMember,
  type StructuralModel,
  type StructuralNode,
  type Vector,
} from "./model.ts";
import type { StructuralChangeSet } from "./transactions.ts";

export interface SpatialBounds {
  readonly min: Vector;
  readonly max: Vector;
}

export interface MemberGeometryRecord {
  readonly lengthM: number;
  readonly frame: ReturnType<typeof memberGeometry>["frame"];
  readonly rejectedReference: boolean;
}

/**
 * Incremental Structural Index:
 * Maintains node lookup, member lookup, node->incident members adjacency,
 * member geometry frames, and a 3D spatial grid for nodes and member AABBs.
 * Supports O(k) incremental updates from a StructuralChangeSet (k = affected entities),
 * avoiding full O(N) re-indexing during interactive modeling.
 */
export class IncrementalStructuralIndex {
  readonly toleranceM: number;
  readonly cellSizeM: number;
  readonly nodes = new Map<string, StructuralNode>();
  readonly members = new Map<string, StructuralMember>();
  readonly adjacency = new Map<string, Set<string>>();
  readonly memberGeometries = new Map<string, MemberGeometryRecord>();
  private readonly nodeCells = new Map<string, Set<string>>();
  private readonly nodeCellKey = new Map<string, string>();
  private readonly memberCells = new Map<string, Set<string>>();
  private readonly memberCellKeys = new Map<string, string[]>();

  constructor(model: StructuralModel, toleranceM = geometryToleranceM, cellSizeM = 2) {
    this.toleranceM = toleranceM;
    this.cellSizeM = Math.max(cellSizeM, 0.1);
    for (const node of model.nodes) this.insertNode(node);
    for (const member of model.members) this.insertMember(member);
  }

  private cellCoord(value: number): number {
    return Math.floor(value / this.cellSizeM);
  }

  private keyOf(cx: number, cy: number, cz: number): string {
    return `${cx},${cy},${cz}`;
  }

  private insertNode(node: StructuralNode) {
    this.nodes.set(node.id, node);
    if (!this.adjacency.has(node.id)) this.adjacency.set(node.id, new Set());
    const key = this.keyOf(
      this.cellCoord(node.position[0]),
      this.cellCoord(node.position[1]),
      this.cellCoord(node.position[2])
    );
    this.nodeCellKey.set(node.id, key);
    let bucket = this.nodeCells.get(key);
    if (!bucket) {
      bucket = new Set();
      this.nodeCells.set(key, bucket);
    }
    bucket.add(node.id);
  }

  private removeNode(nodeId: string) {
    this.nodes.delete(nodeId);
    this.adjacency.delete(nodeId);
    const key = this.nodeCellKey.get(nodeId);
    if (key) {
      const bucket = this.nodeCells.get(key);
      bucket?.delete(nodeId);
      if (bucket && bucket.size === 0) this.nodeCells.delete(key);
      this.nodeCellKey.delete(nodeId);
    }
  }

  private updateNodePosition(node: StructuralNode) {
    const oldKey = this.nodeCellKey.get(node.id);
    const newKey = this.keyOf(
      this.cellCoord(node.position[0]),
      this.cellCoord(node.position[1]),
      this.cellCoord(node.position[2])
    );
    this.nodes.set(node.id, node);
    if (oldKey !== newKey) {
      if (oldKey) {
        const oldBucket = this.nodeCells.get(oldKey);
        oldBucket?.delete(node.id);
        if (oldBucket && oldBucket.size === 0) this.nodeCells.delete(oldKey);
      }
      let nextBucket = this.nodeCells.get(newKey);
      if (!nextBucket) {
        nextBucket = new Set();
        this.nodeCells.set(newKey, nextBucket);
      }
      nextBucket.add(node.id);
      this.nodeCellKey.set(node.id, newKey);
    }
  }

  private insertMemberCells(memberId: string, start: Vector, end: Vector) {
    const minX = this.cellCoord(Math.min(start[0], end[0]));
    const maxX = this.cellCoord(Math.max(start[0], end[0]));
    const minY = this.cellCoord(Math.min(start[1], end[1]));
    const maxY = this.cellCoord(Math.max(start[1], end[1]));
    const minZ = this.cellCoord(Math.min(start[2], end[2]));
    const maxZ = this.cellCoord(Math.max(start[2], end[2]));
    const span = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
    const keys: string[] = [];
    // Cap per-member cell footprint for extreme long spans
    if (span <= 512) {
      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          for (let z = minZ; z <= maxZ; z++) {
            const key = this.keyOf(x, y, z);
            keys.push(key);
            let bucket = this.memberCells.get(key);
            if (!bucket) {
              bucket = new Set();
              this.memberCells.set(key, bucket);
            }
            bucket.add(memberId);
          }
        }
      }
    } else {
      for (const key of [
        this.keyOf(minX, minY, minZ),
        this.keyOf(maxX, maxY, maxZ),
        "__large__",
      ]) {
        keys.push(key);
        let bucket = this.memberCells.get(key);
        if (!bucket) {
          bucket = new Set();
          this.memberCells.set(key, bucket);
        }
        bucket.add(memberId);
      }
    }
    this.memberCellKeys.set(memberId, keys);
  }

  private removeMemberCells(memberId: string) {
    const keys = this.memberCellKeys.get(memberId);
    if (!keys) return;
    for (const key of keys) {
      const bucket = this.memberCells.get(key);
      bucket?.delete(memberId);
      if (bucket && bucket.size === 0) this.memberCells.delete(key);
    }
    this.memberCellKeys.delete(memberId);
  }

  private recomputeMember(member: StructuralMember) {
    this.removeMemberCells(member.id);
    const start = this.nodes.get(member.startNodeId);
    const end = this.nodes.get(member.endNodeId);
    if (!start || !end) {
      this.memberGeometries.delete(member.id);
      return;
    }
    const geom = memberGeometry(start.position, end.position, member.referenceZ, member.rollRad, this.toleranceM);
    this.memberGeometries.set(member.id, geom);
    this.insertMemberCells(member.id, start.position, end.position);
  }

  private insertMember(member: StructuralMember) {
    this.members.set(member.id, member);
    let startAdj = this.adjacency.get(member.startNodeId);
    if (!startAdj) {
      startAdj = new Set();
      this.adjacency.set(member.startNodeId, startAdj);
    }
    startAdj.add(member.id);
    if (member.endNodeId !== member.startNodeId) {
      let endAdj = this.adjacency.get(member.endNodeId);
      if (!endAdj) {
        endAdj = new Set();
        this.adjacency.set(member.endNodeId, endAdj);
      }
      endAdj.add(member.id);
    }
    this.recomputeMember(member);
  }

  private removeMember(member: StructuralMember) {
    this.members.delete(member.id);
    this.adjacency.get(member.startNodeId)?.delete(member.id);
    this.adjacency.get(member.endNodeId)?.delete(member.id);
    this.memberGeometries.delete(member.id);
    this.removeMemberCells(member.id);
  }

  /**
   * Incrementally apply a StructuralChangeSet in O(affected nodes + incident members).
   * Returns the IDs of all members whose geometry changed.
   */
  applyChangeSet(change: StructuralChangeSet): {
    updatedNodeIds: string[];
    updatedMemberIds: string[];
  } {
    const affectedMemberIds = new Set<string>();
    const updatedNodeIds: string[] = [];

    for (const member of change.membersRemoved ?? []) {
      this.removeMember(member);
    }
    for (const node of change.nodesRemoved ?? []) {
      this.removeNode(node.id);
    }
    for (const node of change.nodesAdded ?? []) {
      this.insertNode(node);
      updatedNodeIds.push(node.id);
    }
    for (const { after } of change.nodesUpdated ?? []) {
      this.updateNodePosition(after);
      updatedNodeIds.push(after.id);
      for (const mId of this.adjacency.get(after.id) ?? []) {
        affectedMemberIds.add(mId);
      }
    }
    for (const { before, after } of change.membersUpdated ?? []) {
      this.removeMember(before);
      this.insertMember(after);
      affectedMemberIds.add(after.id);
    }
    for (const member of change.membersAdded ?? []) {
      this.insertMember(member);
      affectedMemberIds.add(member.id);
    }

    for (const mId of affectedMemberIds) {
      const member = this.members.get(mId);
      if (member) this.recomputeMember(member);
    }

    return { updatedNodeIds, updatedMemberIds: [...affectedMemberIds] };
  }

  getIncidentMembers(nodeId: string): StructuralMember[] {
    const ids = this.adjacency.get(nodeId);
    if (!ids) return [];
    const result: StructuralMember[] = [];
    for (const id of ids) {
      const m = this.members.get(id);
      if (m) result.push(m);
    }
    return result;
  }

  queryNodesNear(point: Vector, radiusM: number): StructuralNode[] {
    const r = Math.max(radiusM, this.toleranceM);
    const minX = this.cellCoord(point[0] - r);
    const maxX = this.cellCoord(point[0] + r);
    const minY = this.cellCoord(point[1] - r);
    const maxY = this.cellCoord(point[1] + r);
    const minZ = this.cellCoord(point[2] - r);
    const maxZ = this.cellCoord(point[2] + r);
    const found: StructuralNode[] = [];
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const bucket = this.nodeCells.get(this.keyOf(x, y, z));
          if (!bucket) continue;
          for (const id of bucket) {
            const node = this.nodes.get(id);
            if (node && distance(node.position, point) <= r) found.push(node);
          }
        }
      }
    }
    return found;
  }

  queryMembersNear(point: Vector, radiusM: number): StructuralMember[] {
    const r = Math.max(radiusM, this.toleranceM);
    const minX = this.cellCoord(point[0] - r);
    const maxX = this.cellCoord(point[0] + r);
    const minY = this.cellCoord(point[1] - r);
    const maxY = this.cellCoord(point[1] + r);
    const minZ = this.cellCoord(point[2] - r);
    const maxZ = this.cellCoord(point[2] + r);
    const seen = new Set<string>();
    const found: StructuralMember[] = [];
    const collect = (key: string) => {
      const bucket = this.memberCells.get(key);
      if (!bucket) return;
      for (const id of bucket) {
        if (seen.has(id)) continue;
        seen.add(id);
        const member = this.members.get(id);
        if (member) found.push(member);
      }
    };
    collect("__large__");
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          collect(this.keyOf(x, y, z));
        }
      }
    }
    return found;
  }
}
