import { when } from "@construe/engine";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FormModel } from "../types.js";
import { useLiveRules } from "../use-live-rules.js";

const model: FormModel = {
  description: "d",
  fields: [
    { id: "kind", label: "Kind", type: "text" },
    { id: "detail", label: "Detail", type: "text" },
    { id: "extra", label: "Extra", type: "text" },
  ],
  id: "m",
  label: "M",
  // detail is shown only for kind in {a, b}; extra depends on detail.
  rules: [
    when("kind").notIn(["a", "b"]).hide("detail"),
    when("detail", "x").hide("extra"),
  ],
  useCases: [],
};

describe("useLiveRules operators and cascade", () => {
  it("re-evaluates notIn and the hidden-controller cascade when values change", () => {
    const { result, rerender } = renderHook(
      ({ values }) => useLiveRules(model, values),
      { initialProps: { values: { kind: "a" } as Record<string, unknown> } }
    );
    expect(result.current.hiddenFields.size).toBe(0);

    rerender({ values: { kind: "z" } });
    expect([...result.current.hiddenFields].sort()).toEqual([
      "detail",
      "extra",
    ]);

    rerender({ values: {} });
    expect([...result.current.hiddenFields].sort()).toEqual([
      "detail",
      "extra",
    ]);

    rerender({ values: { kind: "b" } });
    expect(result.current.hiddenFields.size).toBe(0);
  });
});
