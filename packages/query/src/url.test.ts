import { describe, expect, it } from "vitest";
import type { QueryModel, QuerySpec } from "./types.js";
import { fromURLSearchParams, toURLSearchParams } from "./url.js";

const model = {
  id: "orders",
  label: "Orders",
  description: "Order records",
  useCases: [],
  rules: [],
  fields: [
    { id: "status", type: "string" },
    { id: "total", type: "number" },
    { id: "paid", type: "boolean" },
    { id: "createdAt", type: "date" },
  ],
} satisfies Partial<QueryModel> as QueryModel;

describe("toURLSearchParams / fromURLSearchParams", () => {
  it("round-trips filters across value types and sort", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "status", operator: "eq", value: "open" },
        { field: "total", operator: "gt", value: 100 },
        { field: "paid", operator: "eq", value: true },
        { field: "status", operator: "in", value: ["open", "shipped"] },
        { field: "total", operator: "between", value: [10, 20] },
      ],
      sort: [
        { field: "total", direction: "asc" },
        { field: "createdAt", direction: "desc" },
      ],
      confidence: 1,
    };
    const round = fromURLSearchParams(toURLSearchParams(spec));
    expect(round).toEqual({ ...spec, confidence: 1 });
  });

  it("round-trips a value containing a colon", () => {
    const spec: QuerySpec = {
      filters: [{ field: "status", operator: "eq", value: "a:b:c" }],
      confidence: 1,
    };
    expect(fromURLSearchParams(toURLSearchParams(spec))).toEqual(spec);
  });

  it("accepts a raw query string", () => {
    const params = toURLSearchParams({
      filters: [{ field: "total", operator: "gt", value: 5 }],
      confidence: 1,
    });
    expect(fromURLSearchParams(params.toString())).toEqual({
      filters: [{ field: "total", operator: "gt", value: 5 }],
      confidence: 1,
    });
  });

  it("whitelist-drops an unknown field when a model is passed", () => {
    const params = toURLSearchParams({
      filters: [
        { field: "total", operator: "gt", value: 5 },
        { field: "secret", operator: "eq", value: "x" },
      ],
      confidence: 1,
    });
    expect(fromURLSearchParams(params, model)).toEqual({
      filters: [{ field: "total", operator: "gt", value: 5 }],
      confidence: 1,
    });
  });

  it("whitelist-drops a disallowed operator for the field type when a model is passed", () => {
    // `contains` is not a default operator for a number field.
    const params = toURLSearchParams({
      filters: [{ field: "total", operator: "contains", value: "5" }],
      confidence: 1,
    });
    expect(fromURLSearchParams(params, model)).toEqual({
      filters: [],
      confidence: 1,
    });
  });

  it("does not encode confidence", () => {
    const params = toURLSearchParams({
      filters: [],
      confidence: 0.42,
    });
    expect(params.toString()).toBe("");
    expect(fromURLSearchParams(params).confidence).toBe(1);
  });
});
