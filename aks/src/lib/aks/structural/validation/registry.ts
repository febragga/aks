import type { EntityDimension, ValidationCategory, ValidationProfileId, ValidationRule } from "./types.ts";

/**
 * Modular registry of validation rules.
 * Supports deterministic ordering, dependency resolution, and future registration
 * of 2D surface, load-transfer, and FEM mesh rules (V0.4.2–V0.4.5).
 */
export class ValidationRuleRegistry {
  private readonly rules = new Map<string, ValidationRule>();

  constructor(initialRules: readonly ValidationRule[] = []) {
    for (const rule of initialRules) this.register(rule);
  }

  register(rule: ValidationRule): this {
    if (this.rules.has(rule.id)) {
      throw new Error(`Duplicate validation rule id: ${rule.id}`);
    }
    this.rules.set(rule.id, rule);
    return this;
  }

  unregister(ruleId: string): boolean {
    return this.rules.delete(ruleId);
  }

  get(ruleId: string): ValidationRule | undefined {
    return this.rules.get(ruleId);
  }

  has(ruleId: string): boolean {
    return this.rules.has(ruleId);
  }

  list(filter?: {
    readonly categories?: readonly ValidationCategory[];
    readonly ruleIds?: readonly string[];
    readonly profile?: ValidationProfileId;
    readonly dimension?: EntityDimension;
  }): readonly ValidationRule[] {
    let entries = [...this.rules.values()];
    if (filter?.categories?.length) {
      const allowed = new Set(filter.categories);
      entries = entries.filter((rule) => allowed.has(rule.category));
    }
    if (filter?.ruleIds?.length) {
      const allowed = new Set(filter.ruleIds);
      entries = entries.filter((rule) => allowed.has(rule.id));
    }
    if (filter?.profile) {
      const profile = filter.profile;
      entries = entries.filter((rule) => !rule.profiles || rule.profiles.includes(profile));
    }
    if (filter?.dimension) {
      const dim = filter.dimension;
      entries = entries.filter((rule) => rule.applicableDimensions.includes(dim));
    }
    return orderByDependencies(entries);
  }
}

function orderByDependencies(rules: readonly ValidationRule[]): readonly ValidationRule[] {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const sortedBase = [...rules].sort((a, b) => a.id.localeCompare(b.id));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: ValidationRule[] = [];

  function visit(rule: ValidationRule) {
    if (visited.has(rule.id)) return;
    if (visiting.has(rule.id)) {
      throw new Error(`Circular validation rule dependency involving ${rule.id}`);
    }
    visiting.add(rule.id);
    for (const depId of [...rule.dependencies].sort((a, b) => a.localeCompare(b))) {
      const dep = byId.get(depId);
      if (dep) visit(dep);
    }
    visiting.delete(rule.id);
    visited.add(rule.id);
    ordered.push(rule);
  }

  for (const rule of sortedBase) visit(rule);
  return ordered;
}
