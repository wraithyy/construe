import type { BaseField, Rule, RuleEngineResult } from "./model.js";

function applyRules<TField extends BaseField>(
  rules: Rule[],
  fields: TField[],
  values: Record<string, unknown>,
  hiddenBefore: ReadonlySet<string>
): RuleEngineResult {
  const hidden = new Set<string>();
  const required = new Set<string>();

  // Initialize required from field definitions (only if field has required property)
  for (const field of fields) {
    if ("required" in field && field.required) {
      required.add(field.id);
    }
  }

  for (const rule of rules) {
    // A hidden field is invisible to the user, so its stale value must not drive other rules.
    const field = rule.when.field;
    if (!hiddenBefore.has(field) && values[field] === rule.when.value) {
      switch (rule.then.effect) {
        case "hide":
          hidden.add(rule.then.target);
          required.delete(rule.then.target);
          break;
        case "show":
          hidden.delete(rule.then.target);
          break;
        case "require":
          required.add(rule.then.target);
          break;
        case "unrequire":
          required.delete(rule.then.target);
          break;
        default:
          break;
      }
    }
  }

  return { hiddenFields: hidden, requiredFields: required };
}

export function evaluateRules<TField extends BaseField = BaseField>(
  rules: Rule[],
  fields: TField[],
  values: Record<string, unknown>
): RuleEngineResult {
  let result = applyRules(rules, fields, values, new Set());
  // Hiding a field can change which rules fire; iterate until stable. Cyclic
  // rules may never settle, so the pass count is bounded by the rule count.
  for (const _rule of rules) {
    const next = applyRules(rules, fields, values, result.hiddenFields);
    const stable =
      next.hiddenFields.size === result.hiddenFields.size &&
      [...next.hiddenFields].every((id) => result.hiddenFields.has(id));
    result = next;
    if (stable) {
      break;
    }
  }
  return result;
}
