import { runStructuralTransaction, type CommandError, type CommandExecutionResult } from "../commands.ts";
import type { StructuralProject } from "../model.ts";
import { computeModelFingerprint } from "./fingerprint.ts";
import type { ValidationFix } from "./types.ts";

export type ValidationFixError =
  | "fix-not-safe"
  | "fix-empty-commands"
  | "model-not-found"
  | "stale-revision"
  | CommandError;

export type ValidationFixResult =
  | { readonly ok: true; readonly execution: Extract<CommandExecutionResult, { ok: true }> }
  | { readonly ok: false; readonly error: ValidationFixError };

/**
 * Executes a user-authorized, safe deterministic validation fix through the canonical
 * Structural Command Bus (`runStructuralTransaction`), preserving atomic rollback,
 * Undo/Redo history, and model fingerprint verification.
 */
export function applyValidationFix(
  project: StructuralProject,
  fix: ValidationFix,
): ValidationFixResult {
  if (fix.safety !== "safe-deterministic") {
    return { ok: false, error: "fix-not-safe" };
  }
  if (!fix.commands.length) {
    return { ok: false, error: "fix-empty-commands" };
  }
  const model = project.models.find((m) => m.id === fix.modelId);
  if (!model) {
    return { ok: false, error: "model-not-found" };
  }
  const currentFingerprint = computeModelFingerprint(project, model);
  if (currentFingerprint !== fix.modelFingerprint) {
    return { ok: false, error: "stale-revision" };
  }
  const execution = runStructuralTransaction(project, model.id, fix.commands, `validation-fix:${fix.ruleId}`);
  if (!execution.ok) {
    return { ok: false, error: execution.error };
  }
  return { ok: true, execution };
}
