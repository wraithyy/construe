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
    const round = fromURLSearchParams(toURLSearchParams(spec), model);
    expect(round).toEqual({ ...spec, confidence: 1 });
  });

  it("round-trips a value containing a colon", () => {
    const spec: QuerySpec = {
      filters: [{ field: "status", operator: "eq", value: "a:b:c" }],
      confidence: 1,
    };
    expect(fromURLSearchParams(toURLSearchParams(spec), model)).toEqual(spec);
  });

  it("accepts a raw query string", () => {
    const params = toURLSearchParams({
      filters: [{ field: "total", operator: "gt", value: 5 }],
      confidence: 1,
    });
    expect(fromURLSearchParams(params.toString(), model)).toEqual({
      filters: [{ field: "total", operator: "gt", value: 5 }],
      confidence: 1,
    });
  });

  it("whitelist-drops an unknown field ", () => {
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

  it("whitelist-drops a disallowed operator for the field type ", () => {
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
    expect(fromURLSearchParams(params, model).confidence).toBe(1);
  });

  it("probes against unexposed columns, bad values and excess clauses are dropped", () => {
    const many = Array.from({ length: 30 }, () => "f=total:gt:1").join("&");
    const spec = fromURLSearchParams(
      `f=password_hash:startsWith:"a"&f=status:eq:{"a":1}&f=total:in:[{"x":1}]&f=createdAt:eq:"1"&${many}&s=a:asc&${Array.from({ length: 8 }, () => "s=total:asc").join("&")}`,
      model
    );
    expect(spec.filters).toHaveLength(20);
    expect(spec.filters.every((f) => f.field === "total")).toBe(true);
    expect(spec.sort).toHaveLength(5);
  });
});
