import type { BaseField, Rule, RuleEngineResult } from "./model.js";

export function evaluateRules<TField extends BaseField = BaseField>(
  rules: Rule[],
  fields: TField[],
  values: Record<string, unknown>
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
    if (values[rule.when.field] === rule.when.value) {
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

  return {
    hiddenFields: hidden,
    requiredFields: required,
  };
}
