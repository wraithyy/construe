import { describe, expect, it } from "vitest";
import {
  applyToArray,
  toAgGridFilterModel,
  toPredicate,
  toSorter,
  toSQL,
  toTanStackTableState,
} from "./appliers.js";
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

describe("toPredicate", () => {
  it("returns a function", () => {
    const predicate = toPredicate({
      filters: [{ field: "total", operator: "gt", value: 100 }],
      confidence: 1,
    });
    expect(typeof predicate).toBe("function");
  });

  it("rows.filter(toPredicate(spec)) equals the filtered portion of applyToArray", () => {
    const spec: QuerySpec = {
      filters: [{ field: "total", operator: "gt", value: 100 }],
      confidence: 1,
    };
    // No sort → applyToArray is pure filter, so the two must be identical.
    expect(rows.filter(toPredicate<Order>(spec))).toEqual(
      applyToArray(rows, spec)
    );
  });

  it("matches the filtered set even when applyToArray also sorts", () => {
    const filterOnly: QuerySpec = {
      filters: [{ field: "status", operator: "eq", value: "shipped" }],
      confidence: 1,
    };
    const withSort: QuerySpec = {
      ...filterOnly,
      sort: [{ field: "total", direction: "desc" }],
    };
    const predicated = rows.filter(toPredicate<Order>(withSort));
    // Same membership as applyToArray, ignoring order.
    expect(new Set(predicated.map((r) => r.id))).toEqual(
      new Set(applyToArray(rows, withSort).map((r) => r.id))
    );
  });

  it("supports every operator", () => {
    const cases: { spec: QuerySpec; expected: number[] }[] = [
      {
        spec: {
          filters: [{ field: "status", operator: "eq", value: "shipped" }],
          confidence: 1,
        },
        expected: [2, 3],
      },
      {
        spec: {
          filters: [{ field: "status", operator: "neq", value: "shipped" }],
          confidence: 1,
        },
        expected: [1, 4],
      },
      {
        spec: {
          filters: [{ field: "total", operator: "gt", value: 100 }],
          confidence: 1,
        },
        expected: [2, 3, 4],
      },
      {
        spec: {
          filters: [{ field: "total", operator: "gte", value: 150 }],
          confidence: 1,
        },
        expected: [2, 3, 4],
      },
      {
        spec: {
          filters: [{ field: "total", operator: "lt", value: 150 }],
          confidence: 1,
        },
        expected: [1],
      },
      {
        spec: {
          filters: [{ field: "total", operator: "lte", value: 150 }],
          confidence: 1,
        },
        expected: [1, 2, 4],
      },
      {
        spec: {
          filters: [
            { field: "status", operator: "in", value: ["open", "cancelled"] },
          ],
          confidence: 1,
        },
        expected: [1, 4],
      },
      {
        spec: {
          filters: [{ field: "status", operator: "contains", value: "HIP" }],
          confidence: 1,
        },
        expected: [2, 3],
      },
      {
        spec: {
          filters: [{ field: "status", operator: "startsWith", value: "CAN" }],
          confidence: 1,
        },
        expected: [4],
      },
      {
        spec: {
          filters: [{ field: "total", operator: "between", value: [100, 200] }],
          confidence: 1,
        },
        expected: [2, 4],
      },
    ];
    for (const { spec, expected } of cases) {
      expect(rows.filter(toPredicate<Order>(spec)).map((r) => r.id)).toEqual(
        expected
      );
    }
  });

  it("returns true for all rows when there are no filters", () => {
    const predicate = toPredicate<Order>({ filters: [], confidence: 1 });
    expect(rows.every((row) => predicate(row))).toBe(true);
    expect(rows.filter(predicate)).toEqual(rows);
  });
});

describe("toSorter", () => {
  it("returns a function", () => {
    const sorter = toSorter({
      filters: [],
      sort: [{ field: "total", direction: "asc" }],
      confidence: 1,
    });
    expect(typeof sorter).toBe("function");
  });

  it("sorts ascending", () => {
    const sorter = toSorter<Order>({
      filters: [],
      sort: [{ field: "total", direction: "asc" }],
      confidence: 1,
    });
    expect([...rows].sort(sorter).map((r) => r.id)).toEqual([1, 2, 4, 3]);
  });

  it("sorts descending", () => {
    const sorter = toSorter<Order>({
      filters: [],
      sort: [{ field: "total", direction: "desc" }],
      confidence: 1,
    });
    expect([...rows].sort(sorter).map((r) => r.id)).toEqual([3, 2, 4, 1]);
  });

  it("does a multi-key sort (secondary key tiebreak)", () => {
    const sorter = toSorter<Order>({
      filters: [],
      sort: [
        { field: "total", direction: "asc" },
        { field: "createdAt", direction: "desc" },
      ],
      confidence: 1,
    });
    expect([...rows].sort(sorter).map((r) => r.id)).toEqual([1, 4, 2, 3]);
  });

  it("returns a no-op comparator that preserves order when sort is empty", () => {
    const noop = toSorter<Order>({ filters: [], confidence: 1 });
    expect(rows.every((a) => noop(a, a) === 0)).toBe(true);
    // Stable sort with an always-0 comparator preserves input order.
    expect([...rows].sort(noop)).toEqual(rows);
  });

  it("composes with toPredicate to equal applyToArray (filters + sort)", () => {
    const spec: QuerySpec = {
      filters: [{ field: "total", operator: "gte", value: 150 }],
      sort: [{ field: "total", direction: "asc" }],
      confidence: 1,
    };
    expect(
      [...rows].filter(toPredicate<Order>(spec)).sort(toSorter<Order>(spec))
    ).toEqual(applyToArray(rows, spec));
  });

  it("does not mutate input", () => {
    const original = [...rows];
    const sorter = toSorter<Order>({
      filters: [],
      sort: [{ field: "total", direction: "desc" }],
      confidence: 1,
    });
    [...rows].sort(sorter);
    expect(rows).toEqual(original);
  });
});

describe("toTanStackTableState", () => {
  it("maps eq filters to bare values and others to wrapped operator objects", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "status", operator: "eq", value: "open" },
        { field: "total", operator: "gt", value: 100 },
      ],
      sort: [{ field: "createdAt", direction: "desc" }],
      confidence: 1,
    };
    expect(toTanStackTableState(spec)).toEqual({
      columnFilters: [
        { id: "status", value: "open" },
        { id: "total", value: { operator: "gt", value: 100 } },
      ],
      sorting: [{ id: "createdAt", desc: true }],
    });
  });
});

describe("toAgGridFilterModel", () => {
  it("maps text-ish operators to text filters", () => {
    expect(
      toAgGridFilterModel({
        filters: [{ field: "status", operator: "contains", value: "hip" }],
        confidence: 1,
      }).filterModel
    ).toEqual({
      status: { filterType: "text", type: "contains", filter: "hip" },
    });
    expect(
      toAgGridFilterModel({
        filters: [{ field: "status", operator: "startsWith", value: "can" }],
        confidence: 1,
      }).filterModel
    ).toEqual({
      status: { filterType: "text", type: "startsWith", filter: "can" },
    });
  });

  it("infers text vs number filterType for eq/neq from value typeof", () => {
    expect(
      toAgGridFilterModel({
        filters: [{ field: "status", operator: "eq", value: "open" }],
        confidence: 1,
      }).filterModel
    ).toEqual({
      status: { filterType: "text", type: "equals", filter: "open" },
    });
    expect(
      toAgGridFilterModel({
        filters: [{ field: "total", operator: "neq", value: 100 }],
        confidence: 1,
      }).filterModel
    ).toEqual({
      total: { filterType: "number", type: "notEqual", filter: 100 },
    });
  });

  it("maps gt/gte/lt/lte to number filters", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "a", operator: "gt", value: 1 },
        { field: "b", operator: "gte", value: 2 },
        { field: "c", operator: "lt", value: 3 },
        { field: "d", operator: "lte", value: 4 },
      ],
      confidence: 1,
    };
    expect(toAgGridFilterModel(spec).filterModel).toEqual({
      a: { filterType: "number", type: "greaterThan", filter: 1 },
      b: { filterType: "number", type: "greaterThanOrEqual", filter: 2 },
      c: { filterType: "number", type: "lessThan", filter: 3 },
      d: { filterType: "number", type: "lessThanOrEqual", filter: 4 },
    });
  });

  it("maps between to inRange and in to a set filter", () => {
    expect(
      toAgGridFilterModel({
        filters: [{ field: "total", operator: "between", value: [10, 20] }],
        confidence: 1,
      }).filterModel
    ).toEqual({
      total: {
        filterType: "number",
        type: "inRange",
        filter: 10,
        filterTo: 20,
      },
    });
    expect(
      toAgGridFilterModel({
        filters: [
          { field: "status", operator: "in", value: ["open", "shipped"] },
        ],
        confidence: 1,
      }).filterModel
    ).toEqual({
      status: { filterType: "set", values: ["open", "shipped"] },
    });
  });

  it("maps sort to sortModel", () => {
    expect(
      toAgGridFilterModel({
        filters: [],
        sort: [
          { field: "total", direction: "asc" },
          { field: "createdAt", direction: "desc" },
        ],
        confidence: 1,
      }).sortModel
    ).toEqual([
      { colId: "total", sort: "asc" },
      { colId: "createdAt", sort: "desc" },
    ]);
  });

  it("keeps the LAST clause when two filters target the same field", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "total", operator: "gt", value: 10 },
        { field: "total", operator: "lt", value: 100 },
      ],
      confidence: 1,
    };
    expect(toAgGridFilterModel(spec).filterModel).toEqual({
      total: { filterType: "number", type: "lessThan", filter: 100 },
    });
  });

  it("returns an empty model for an empty spec", () => {
    expect(toAgGridFilterModel({ filters: [], confidence: 1 })).toEqual({
      filterModel: {},
      sortModel: [],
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
        'AND "createdAt" BETWEEN $4 AND $5 AND "status" LIKE $6 ESCAPE \'!\' ' +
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

  it("escapes LIKE wildcards in user values for both dialects and adds ESCAPE", () => {
    const spec: QuerySpec = {
      filters: [
        { field: "name", operator: "contains", value: "50%_off!" },
        { field: "name", operator: "startsWith", value: "a_b%" },
      ],
      confidence: 1,
    };
    for (const dialect of ["postgres", "mysql"] as const) {
      const { text, params } = toSQL(spec, { dialect });
      expect(text.match(/ESCAPE '!'/g)).toHaveLength(2);
      expect(params).toEqual(["%50!%!_off!!%", "a!_b!%%"]);
    }
  });

  it("never interpolates hostile values or operators into the SQL text", () => {
    const hostile = "x' OR '1'='1'; DROP TABLE orders; --";
    const spec: QuerySpec = {
      filters: [
        { field: "a", operator: "eq", value: hostile },
        { field: "b", operator: "in", value: [hostile] },
        { field: "c", operator: "contains", value: hostile },
        { field: "d", operator: "'; DROP" as never, value: hostile },
      ],
      confidence: 1,
    };
    const { text, params } = toSQL(spec);
    expect(text).not.toContain("DROP");
    expect(text).not.toContain("OR '1'");
    expect(params).toContain(hostile);
  });

  it("rejects hostile identifiers in fields, sort and table", () => {
    for (const bad of ['a"b', "a b", "a;b", "1a", "a-b", 'x" OR "1"="1']) {
      expect(() =>
        toSQL({
          filters: [{ field: bad, operator: "eq", value: 1 }],
          confidence: 1,
        })
      ).toThrow(INVALID_IDENTIFIER_RE);
      expect(() =>
        toSQL({
          filters: [],
          sort: [{ field: bad, direction: "asc" }],
          confidence: 1,
        })
      ).toThrow(INVALID_IDENTIFIER_RE);
      expect(() =>
        toSQL({ filters: [], confidence: 1 }, { table: bad })
      ).toThrow(INVALID_IDENTIFIER_RE);
    }
  });

  it("compiles an empty IN list to a false predicate instead of invalid SQL", () => {
    const { text } = toSQL({
      filters: [{ field: "a", operator: "in", value: [] }],
      confidence: 1,
    });
    expect(text).toBe("WHERE 1 = 0");
  });
});

describe("hostile input (review fixes)", () => {
  it("toAgGridFilterModel keeps a __proto__ field as a plain key", () => {
    const { filterModel } = toAgGridFilterModel({
      filters: [{ field: "__proto__", operator: "eq", value: "x" }],
      confidence: 1,
    });
    expect(Object.getPrototypeOf(filterModel)).toBeNull();
    expect(({} as Record<string, unknown>).filterType).toBeUndefined();
    expect(Object.keys(filterModel)).toEqual(["__proto__"]);
  });

  it("toSQL rejects non-scalar parameters", () => {
    for (const value of [{ a: 1 }, [{ a: 1 }], ["a", { b: 1 }]]) {
      const operator = Array.isArray(value) ? "in" : "eq";
      expect(() =>
        toSQL({ filters: [{ field: "a", operator, value }], confidence: 1 })
      ).toThrow("scalar");
    }
    expect(() =>
      toSQL({
        filters: [{ field: "a", operator: "eq", value: [1] }],
        confidence: 1,
      })
    ).toThrow("scalar");
  });
});
