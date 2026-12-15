import type {
  BaseField,
  Rule,
  RuleCondition,
  RuleEngineResult,
} from "./model.js";

function isIn(current: unknown, candidates: unknown[]): boolean {
  // A multiselect holds an array: any selected item being a candidate counts.
  return Array.isArray(current)
    ? current.some((item) => candidates.includes(item))
    : candidates.includes(current);
}

function matches(condition: RuleCondition, values: Record<string, unknown>) {
  const current = values[condition.field];
  const { operator = "eq", value } = condition;
  if (operator === "eq") {
    return current === value;
  }
  // Malformed rules (non-array candidates) never match, for notIn as well.
  if (!Array.isArray(value)) {
    return false;
  }
  return operator === "in" ? isIn(current, value) : !isIn(current, value);
}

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
    const { effect, target } = rule.then;
    // A hidden field is invisible, so its stale value must not drive rules.
    // What it could hide stays hidden instead of popping back into view. Its
    // `show` rules do nothing: hiding their target would break the common
    // "show undoes another rule's hide" pattern.
    if (hiddenBefore.has(rule.when.field)) {
      if (effect === "hide") {
        hidden.add(target);
      }
    } else if (matches(rule.when, values)) {
      switch (effect) {
        case "hide":
          hidden.add(target);
          break;
        case "show":
          hidden.delete(target);
          break;
        case "require":
          required.add(target);
          break;
        case "unrequire":
          required.delete(target);
          break;
        default:
          break;
      }
    }
  }

  // A hidden field is never required, whatever order the rules ran in.
  for (const id of hidden) {
    required.delete(id);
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
