import { describe, expect, it } from "vitest";
import type { Rule } from "./model.js";
import { when } from "./rule-builder.js";
import { evaluateRules } from "./rule-engine.js";

// Test fields with rich metadata (label, type, required)
const fields = [
  {
    id: "accidentType",
    label: "Accident Type",
    type: "select",
    required: true,
  },
  { id: "otherVehiclePlate", label: "Other Vehicle Plate", type: "text" },
  { id: "damageDescription", label: "Damage Description", type: "textarea" },
];

const hideOtherPlateRule: Rule = {
  when: { field: "accidentType", value: "animal" },
  then: { effect: "hide", target: "otherVehiclePlate" },
};

describe("evaluateRules", () => {
  it("hides target field when rule condition matches", () => {
    const result = evaluateRules([hideOtherPlateRule], fields, {
      accidentType: "animal",
    });
    expect(result.hiddenFields.has("otherVehiclePlate")).toBe(true);
  });

  it("does not hide field when rule condition does not match", () => {
    const result = evaluateRules([hideOtherPlateRule], fields, {
      accidentType: "collision",
    });
    expect(result.hiddenFields.has("otherVehiclePlate")).toBe(false);
  });

  it("show rule removes a previously hidden field", () => {
    const rules: Rule[] = [
      {
        when: { field: "accidentType", value: "animal" },
        then: { effect: "hide", target: "otherVehiclePlate" },
      },
      {
        when: { field: "accidentType", value: "animal" },
        then: { effect: "show", target: "otherVehiclePlate" },
      },
    ];
    const result = evaluateRules(rules, fields, { accidentType: "animal" });
    expect(result.hiddenFields.has("otherVehiclePlate")).toBe(false);
  });

  it("require rule adds field to requiredFields", () => {
    const rules: Rule[] = [
      {
        when: { field: "accidentType", value: "collision" },
        then: { effect: "require", target: "otherVehiclePlate" },
      },
    ];
    const result = evaluateRules(rules, fields, { accidentType: "collision" });
    expect(result.requiredFields.has("otherVehiclePlate")).toBe(true);
  });

  it("unrequire rule removes field from requiredFields", () => {
    const rules: Rule[] = [
      {
        when: { field: "accidentType", value: "animal" },
        then: { effect: "unrequire", target: "accidentType" },
      },
    ];
    const result = evaluateRules(rules, fields, { accidentType: "animal" });
    expect(result.requiredFields.has("accidentType")).toBe(false);
  });

  it("fields with required: true start in requiredFields", () => {
    const result = evaluateRules([], fields, {});
    expect(result.requiredFields.has("accidentType")).toBe(true);
  });

  it("fields without required: true do not start in requiredFields", () => {
    const result = evaluateRules([], fields, {});
    expect(result.requiredFields.has("otherVehiclePlate")).toBe(false);
    expect(result.requiredFields.has("damageDescription")).toBe(false);
  });

  it("hidden required fields get auto-unrequired", () => {
    const rules: Rule[] = [
      {
        when: { field: "otherVehiclePlate", value: "ABC123" },
        then: { effect: "hide", target: "accidentType" },
      },
    ];
    const result = evaluateRules(rules, fields, {
      otherVehiclePlate: "ABC123",
    });
    expect(result.hiddenFields.has("accidentType")).toBe(true);
    expect(result.requiredFields.has("accidentType")).toBe(false);
  });

  it("empty rules returns only schema-defined required fields", () => {
    const result = evaluateRules([], fields, { accidentType: "animal" });
    expect(result.hiddenFields.size).toBe(0);
    expect(result.requiredFields).toEqual(new Set(["accidentType"]));
  });

  it("unmatched rules do not affect state", () => {
    const result = evaluateRules([hideOtherPlateRule], fields, {
      accidentType: "collision",
    });
    expect(result.hiddenFields.size).toBe(0);
    expect(result.requiredFields.has("accidentType")).toBe(true);
  });
});

const f = (...ids: string[]) => ids.map((id) => ({ id }));
const rule = (
  field: string,
  value: unknown,
  effect: Rule["then"]["effect"],
  target: string,
  operator?: "eq" | "in" | "notIn"
): Rule => ({
  then: { effect, target },
  when: operator ? { field, operator, value } : { field, value },
});

describe("evaluateRules operators", () => {
  const fs = f("F", "X");

  it("eq stays strict equality", () => {
    const r = [rule("F", 1, "hide", "X", "eq")];
    expect(evaluateRules(r, fs, { F: 1 }).hiddenFields.has("X")).toBe(true);
    expect(evaluateRules(r, fs, { F: "1" }).hiddenFields.has("X")).toBe(false);
  });

  it("in matches a scalar contained in the candidates", () => {
    const r = [rule("F", ["A", "B"], "hide", "X", "in")];
    expect(evaluateRules(r, fs, { F: "B" }).hiddenFields.has("X")).toBe(true);
    expect(evaluateRules(r, fs, { F: "C" }).hiddenFields.has("X")).toBe(false);
    expect(evaluateRules(r, fs, {}).hiddenFields.has("X")).toBe(false);
  });

  it("notIn is true for other values and for undefined", () => {
    const r = [rule("F", ["A", "B"], "hide", "X", "notIn")];
    expect(evaluateRules(r, fs, { F: "C" }).hiddenFields.has("X")).toBe(true);
    expect(evaluateRules(r, fs, {}).hiddenFields.has("X")).toBe(true);
    expect(evaluateRules(r, fs, { F: "A" }).hiddenFields.has("X")).toBe(false);
  });

  it("in matches a multiselect array when any item is a candidate", () => {
    const r = [rule("F", ["A", "B"], "hide", "X", "in")];
    expect(evaluateRules(r, fs, { F: ["Z", "B"] }).hiddenFields.has("X")).toBe(
      true
    );
    expect(evaluateRules(r, fs, { F: ["Z"] }).hiddenFields.has("X")).toBe(
      false
    );
    expect(evaluateRules(r, fs, { F: [] }).hiddenFields.has("X")).toBe(false);
  });

  it("notIn is the negation for multiselect values", () => {
    const r = [rule("F", ["A"], "hide", "X", "notIn")];
    expect(evaluateRules(r, fs, { F: ["A", "Z"] }).hiddenFields.has("X")).toBe(
      false
    );
    expect(evaluateRules(r, fs, { F: ["Z"] }).hiddenFields.has("X")).toBe(true);
  });

  it("a malformed in/notIn rule never matches and never throws", () => {
    for (const operator of ["in", "notIn"] as const) {
      const r = [rule("F", "A", "hide", "X", operator)];
      expect(() => evaluateRules(r, fs, { F: "A" })).not.toThrow();
      expect(evaluateRules(r, fs, { F: "A" }).hiddenFields.size).toBe(0);
      expect(evaluateRules(r, fs, {}).hiddenFields.size).toBe(0);
    }
  });
});

describe("evaluateRules hidden-controller cascade", () => {
  const fs = f("A", "B", "C", "D");

  it("hides the visibility targets of a hidden controller", () => {
    const r = [rule("A", 1, "hide", "B"), rule("B", "y", "hide", "C")];
    const res = evaluateRules(r, fs, { A: 1, B: "n" });
    expect([...res.hiddenFields].sort()).toEqual(["B", "C"]);
  });

  it("cascades two levels deep", () => {
    const r = [
      rule("A", 1, "hide", "B"),
      rule("B", "y", "hide", "C"),
      rule("C", "y", "show", "D"),
      rule("C", "z", "hide", "D"),
    ];
    const res = evaluateRules(r, fs, { A: 1 });
    expect([...res.hiddenFields].sort()).toEqual(["B", "C", "D"]);
  });

  it("does not cascade while the controller is visible", () => {
    const r = [rule("A", 1, "hide", "B"), rule("B", "y", "hide", "C")];
    expect(evaluateRules(r, fs, { A: 2 }).hiddenFields.size).toBe(0);
  });

  it("does not make cascaded fields required", () => {
    const required = [{ id: "A" }, { id: "B" }, { id: "C", required: true }];
    const r = [
      rule("A", 1, "hide", "B"),
      rule("B", "y", "hide", "C"),
      rule("B", "y", "require", "C"),
    ];
    const res = evaluateRules(r, required, { A: 1 });
    expect(res.hiddenFields.has("C")).toBe(true);
    expect(res.requiredFields.has("C")).toBe(false);
  });

  it("keeps require/unrequire from a hidden controller ignored", () => {
    const r = [rule("A", 1, "hide", "B"), rule("B", "y", "require", "C")];
    const res = evaluateRules(r, fs, { A: 1, B: "y" });
    expect(res.requiredFields.has("C")).toBe(false);
  });

  it("terminates on cyclic visibility rules", () => {
    const r = [rule("A", 1, "hide", "B"), rule("B", 1, "hide", "A")];
    expect(() => evaluateRules(r, fs, { A: 1, B: 1 })).not.toThrow();
  });

  it("a later show from a visible controller still wins", () => {
    const r = [
      rule("A", 1, "hide", "B"),
      rule("B", "y", "hide", "C"),
      rule("D", "ok", "show", "C"),
    ];
    const res = evaluateRules(r, fs, { A: 1, D: "ok" });
    expect(res.hiddenFields.has("B")).toBe(true);
    expect(res.hiddenFields.has("C")).toBe(false);
  });

  it("notIn plus cascade models show-only-when-in", () => {
    const r = [
      { ...rule("A", ["x", "y"], "hide", "B", "notIn") },
      rule("B", "p", "hide", "C"),
    ];
    expect([...evaluateRules(r, fs, {}).hiddenFields].sort()).toEqual([
      "B",
      "C",
    ]);
    expect(evaluateRules(r, fs, { A: "x" }).hiddenFields.size).toBe(0);
  });
});

describe("show rules of a hidden controller", () => {
  const fields = ["a", "b", "k", "t"].map((id) => ({ id }));

  it("do not hide their target", () => {
    const result = evaluateRules(
      [when("a", 1).hide("t"), when("b", 1).show("t"), when("k", 1).hide("b")],
      fields,
      { a: 0, b: 1, k: 1 }
    );
    expect([...result.hiddenFields]).toEqual(["b"]);
  });

  it("give the same visibility whatever the rule order", () => {
    const fieldsC = ["a", "c", "k", "t", "v"].map((id) => ({ id }));
    const values = { a: 1, c: "x", k: 1, v: 1 };
    const hideC = when("k", 1).hide("c");
    const showFromC = when("c", "x").show("t");
    const showFromV = when("v", 1).show("t");
    const hideFromA = when("a", 1).hide("t");
    const first = evaluateRules(
      [hideFromA, showFromC, showFromV, hideC],
      fieldsC,
      values
    );
    const second = evaluateRules(
      [hideFromA, showFromV, showFromC, hideC],
      fieldsC,
      values
    );
    expect([...first.hiddenFields].sort()).toEqual(
      [...second.hiddenFields].sort()
    );
  });
});
