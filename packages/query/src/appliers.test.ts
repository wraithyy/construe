import { describe, expect, it } from "vitest";
import { applyToArray, toSQL, toTanStackState } from "./appliers.js";
import type { QuerySpec } from "./types.js";

const INVALID_IDENTIFIER_RE = /invalid SQL identifier/;

interface Order {
  createdAt: string;
  id: number;
  status: string;
  total: number;
}

const rows: Order[] = [
  { id: 1, total: 50, status: "open", createdAt: "2026-01-01" },
  { id: 2, total: 150, status: "shipped", createdAt: "2026-03-01" },
  { id: 3, total: 250, status: "shipped", createdAt: "2026-02-01" },
  { id: 4, total: 150, status: "cancelled", createdAt: "2026-04-01" },
];

describe("applyToArray", () => {
  it("filters with gt and does not mutate the source", () => {
    const original = [...rows];
    const spec: QuerySpec = {
      filters: [{ field: "total", operator: "gt", value: 100 }],
      confidence: 1,
    };
    const result = applyToArray(rows, spec);
    expect(result.map((r) => r.id)).toEqual([2, 3, 4]);
    expect(rows).toEqual(original); // immutability
  });

  it("supports eq, neq, gte, lt, lte", () => {
    expect(
      applyToArray(rows, {
        filters: [{ field: "status", operator: "eq", value: "shipped" }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([2, 3]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "status", operator: "neq", value: "shipped" }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([1, 4]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "total", operator: "gte", value: 150 }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([2, 3, 4]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "total", operator: "lt", value: 150 }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([1]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "total", operator: "lte", value: 150 }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([1, 2, 4]);
  });

  it("supports in, contains, startsWith (case-insensitive), between", () => {
    expect(
      applyToArray(rows, {
        filters: [
          { field: "status", operator: "in", value: ["open", "cancelled"] },
        ],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([1, 4]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "status", operator: "contains", value: "HIP" }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([2, 3]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "status", operator: "startsWith", value: "CAN" }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([4]);
    expect(
      applyToArray(rows, {
        filters: [{ field: "total", operator: "between", value: [100, 200] }],
        confidence: 1,
      }).map((r) => r.id)
    ).toEqual([2, 4]);
  });

  it("excludes rows with missing cells", () => {
    const sparse = [{ id: 1 }, { id: 2, total: 10 }];
    const result = applyToArray(sparse, {
      filters: [{ field: "total", operator: "gte", value: 0 }],
      confidence: 1,
    });
    expect(result.map((r) => r.id)).toEqual([2]);
  });

  it("does a stable multi-key sort (asc total, then desc createdAt)", () => {
    const spec: QuerySpec = {
      filters: [],
      sort: [
        { field: "total", direction: "asc" },
        { field: "createdAt", direction: "desc" },
      ],
      confidence: 1,
    };
    expect(applyToArray(rows, spec).map((r) => r.id)).toEqual([1, 4, 2, 3]);
  });
});

describe("toTanStackState", () => {
  it("maps eq filters to bare values and others to wrapped operator objects", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "status", operator: "eq", value: "open" },
        { field: "total", operator: "gt", value: 100 },
      ],
      sort: [{ field: "createdAt", direction: "desc" }],
      confidence: 1,
    };
    expect(toTanStackState(spec)).toEqual({
      columnFilters: [
        { id: "status", value: "open" },
        { id: "total", value: { operator: "gt", value: 100 } },
      ],
      sorting: [{ id: "createdAt", desc: true }],
    });
  });
});

describe("toSQL", () => {
  it("builds parameterized postgres SQL with placeholders", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "total", operator: "gt", value: 100 },
        { field: "status", operator: "in", value: ["open", "shipped"] },
        { field: "createdAt", operator: "between", value: ["a", "b"] },
        { field: "status", operator: "contains", value: "hip" },
      ],
      sort: [{ field: "createdAt", direction: "desc" }],
      confidence: 1,
    };
    const { text, params } = toSQL(spec, {
      table: "orders",
      dialect: "postgres",
    });
    expect(text).toBe(
      'SELECT * FROM "orders" WHERE "total" > $1 AND "status" IN ($2, $3) ' +
        'AND "createdAt" BETWEEN $4 AND $5 AND "status" LIKE $6 ' +
        'ORDER BY "createdAt" DESC'
    );
    expect(params).toEqual([100, "open", "shipped", "a", "b", "%hip%"]);
  });

  it("builds mysql SQL with ? placeholders and backtick identifiers", () => {
    const spec: QuerySpec = {
      filters: [{ field: "total", operator: "gte", value: 5 }],
      confidence: 1,
    };
    const { text, params } = toSQL(spec, { dialect: "mysql" });
    expect(text).toBe("WHERE `total` >= ?");
    expect(params).toEqual([5]);
  });

  it("throws on an invalid identifier (defense-in-depth)", () => {
    const spec: QuerySpec = {
      filters: [{ field: "total; DROP TABLE x", operator: "eq", value: 1 }],
      confidence: 1,
    };
    expect(() => toSQL(spec)).toThrow(INVALID_IDENTIFIER_RE);
  });
});
