---
"@construe/engine": minor
"@construe/form": minor
---

Rule conditions `in` and `notIn`, and a hidden-controller cascade.

- `when("field").in([...])`, `.notIn([...])` and `.is(value)` join the existing
  `when("field", value)`. `notIn` is true for an empty value, so "show X only
  when F is A or B" is one rule: `when("F").notIn(["A", "B"]).hide("X")`. For a
  multiselect value, `in` matches when any selected item is a candidate.
  `RuleCondition` gains an optional `operator`; rules built with
  `when("field", value)` serialise exactly as before.

Behaviour change: when a rule's controller field is itself hidden, the targets
of its `hide` rules are now hidden too (transitively) instead of reappearing,
and a hidden field is never required. The `show`, `require` and `unrequire`
rules of a hidden controller are still ignored. Models that relied on a
dependent field popping back into view when its controller was hidden need an
explicit `show` rule from a visible controller.
