import type { Rule, RuleCondition, RuleEffect } from "./model.js";

export interface RuleThen {
  hide(target: string): Rule;
  require(target: string): Rule;
  show(target: string): Rule;
  unrequire(target: string): Rule;
}

function makeRule(
  condition: RuleCondition,
  effect: RuleEffect,
  target: string
): Rule {
  return { then: { effect, target }, when: condition };
}

function thenFor(condition: RuleCondition): RuleThen {
  return {
    hide: (target: string) => makeRule(condition, "hide", target),
    require: (target: string) => makeRule(condition, "require", target),
    show: (target: string) => makeRule(condition, "show", target),
    unrequire: (target: string) => makeRule(condition, "unrequire", target),
  };
}

export interface RuleWhen {
  in(values: readonly unknown[]): RuleThen;
  is(value: unknown): RuleThen;
  notIn(values: readonly unknown[]): RuleThen;
}

export function when(field: string, value: unknown): RuleThen;
export function when(field: string): RuleWhen;
export function when(
  field: string,
  ...rest: [value?: unknown]
): RuleThen | RuleWhen {
  // Arity, not `undefined`, selects the overload so when("f", undefined) stays equality.
  if (rest.length > 0) {
    return thenFor({ field, value: rest[0] });
  }
  return {
    in: (values) => thenFor({ field, operator: "in", value: [...values] }),
    is: (value) => thenFor({ field, operator: "eq", value }),
    notIn: (values) =>
      thenFor({ field, operator: "notIn", value: [...values] }),
  };
}

export function rules(...r: Rule[]): Rule[] {
  return r;
}
