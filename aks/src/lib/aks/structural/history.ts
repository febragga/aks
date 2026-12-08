import type { StructuralProject } from "./model.ts";
import { applyProjectChangeSet, isEmptyChangeSet, type TransactionRecord } from "./transactions.ts";

export interface StructuralHistoryState {
  readonly undoStack: readonly TransactionRecord[];
  readonly redoStack: readonly TransactionRecord[];
  readonly maxDepth: number;
}

export function createStructuralHistory(maxDepth = 100): StructuralHistoryState {
  return { undoStack: [], redoStack: [], maxDepth: Math.max(1, maxDepth) };
}

export function pushHistoryRecord(
  history: StructuralHistoryState,
  record: TransactionRecord
): StructuralHistoryState {
  if (isEmptyChangeSet(record.changeSet)) return history;
  const nextUndo = [...history.undoStack, record];
  const trimmed = nextUndo.length > history.maxDepth ? nextUndo.slice(nextUndo.length - history.maxDepth) : nextUndo;
  return {
    undoStack: trimmed,
    redoStack: [],
    maxDepth: history.maxDepth,
  };
}

export function undoStructuralProject(
  project: StructuralProject,
  history: StructuralHistoryState
): { project: StructuralProject; history: StructuralHistoryState; undone?: TransactionRecord } {
  if (!history.undoStack.length) return { project, history };
  const record = history.undoStack[history.undoStack.length - 1];
  const restored = applyProjectChangeSet(project, record.changeSet, "inverse");
  return {
    project: restored,
    undone: record,
    history: {
      undoStack: history.undoStack.slice(0, -1),
      redoStack: [...history.redoStack, record],
      maxDepth: history.maxDepth,
    },
  };
}

export function redoStructuralProject(
  project: StructuralProject,
  history: StructuralHistoryState
): { project: StructuralProject; history: StructuralHistoryState; redone?: TransactionRecord } {
  if (!history.redoStack.length) return { project, history };
  const record = history.redoStack[history.redoStack.length - 1];
  const reapplied = applyProjectChangeSet(project, record.changeSet, "forward");
  return {
    project: reapplied,
    redone: record,
    history: {
      undoStack: [...history.undoStack, record],
      redoStack: history.redoStack.slice(0, -1),
      maxDepth: history.maxDepth,
    },
  };
}

export function canUndo(history: StructuralHistoryState): boolean {
  return history.undoStack.length > 0;
}

export function canRedo(history: StructuralHistoryState): boolean {
  return history.redoStack.length > 0;
}

export function peekUndo(history: StructuralHistoryState): TransactionRecord | undefined {
  return history.undoStack[history.undoStack.length - 1];
}

export function peekRedo(history: StructuralHistoryState): TransactionRecord | undefined {
  return history.redoStack[history.redoStack.length - 1];
}
