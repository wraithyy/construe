import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  ConfidenceTier,
} from "@construe/engine";
import { describe, expect, it } from "vitest";
import { createConstrueQuery } from "./resolver.js";
import type { QueryModel } from "./types.js";

const FILTERS_RE = /filters/;
const QUERY_ASSISTANT_RE = /query-building assistant/;
const OPERATORS_RE = /operators: gt, gte, lt, between/;
const PROVIDER_OR_TIERS_RE = /provider or tiers/;
const NOT_BOTH_RE = /not both/;

const ordersModel: QueryModel = {
  id: "orders",
  label: "Orders",
  description: "Customer orders",
  useCases: ["filter and sort orders"],
  rules: [],
  fields: [
    { id: "total", type: "number", operators: ["gt", "gte", "lt", "between"] },
    {
      id: "status",
      type: "enum",
      enumValues: ["open", "shipped", "cancelled"],
    },
    { id: "createdAt", type: "date", sortable: true },
    { id: "note", type: "string", filterable: false },
  ],
};

function mockProvider(values: unknown, confidence = 0.9): AiProvider {
  return {
    generateStructured(_input: AiProviderInput): Promise<AiProviderOutput> {
      return Promise.resolve({
        confidence,
        data: { model: "orders", values, fieldRelevance: {}, confidence },
      });
    },
  };
}

describe("createConstrueQuery whitelist validation", () => {
  it("keeps only valid filters and drops invalid ones", async () => {
    const provider = mockProvider({
      filters: [
        { field: "total", operator: "gt", value: 100 }, // valid
        { field: "status", operator: "eq", value: "shipped" }, // valid
        { field: "unknownField", operator: "eq", value: 1 }, // unknown field
        { field: "total", operator: "contains", value: "x" }, // op not allowed
        { field: "status", operator: "eq", value: "nope" }, // bad enum value
        { field: "total", operator: "gt", value: "not-a-number" }, // wrong type
        { field: "note", operator: "eq", value: "hi" }, // not filterable
      ],
      sort: [
        { field: "createdAt", direction: "desc" }, // valid
        { field: "total", direction: "sideways" }, // bad direction
        { field: "unknown", direction: "asc" }, // unknown field
      ],
    });

    const engine = createConstrueQuery({ provider, model: ordersModel });
    const spec = await engine.parse("orders over 100 shipped, newest first");

    expect(spec.filters).toEqual([
      { field: "total", operator: "gt", value: 100 },
      { field: "status", operator: "eq", value: "shipped" },
    ]);
    expect(spec.sort).toEqual([{ field: "createdAt", direction: "desc" }]);
    expect(spec.confidence).toBe(0.9);
  });

  it("validates in/between value shapes", async () => {
    const provider = mockProvider({
      filters: [
        { field: "status", operator: "in", value: ["open", "shipped"] }, // valid
        { field: "status", operator: "in", value: "open" }, // not an array
        { field: "total", operator: "between", value: [10, 20] }, // valid
        { field: "total", operator: "between", value: [10] }, // not 2-tuple
      ],
    });
    const engine = createConstrueQuery({ provider, model: ordersModel });
    const spec = await engine.parse("query");
    expect(spec.filters).toEqual([
      { field: "status", operator: "in", value: ["open", "shipped"] },
      { field: "total", operator: "between", value: [10, 20] },
    ]);
  });

  it("clamps confidence and drops model-supplied facets", async () => {
    const provider = mockProvider(
      { filters: [], facets: { status: { kind: "terms" } } },
      0.42
    );
    const engine = createConstrueQuery({ provider, model: ordersModel });
    const spec = await engine.parse("q");
    expect(spec.confidence).toBe(0.42);
    expect("facets" in spec).toBe(false);
  });

  it("injects a default query task when the model has none", async () => {
    let captured: AiProviderInput | undefined;
    const provider: AiProvider = {
      generateStructured(input) {
        captured = input;
        return Promise.resolve({
          confidence: 1,
          data: { model: "orders", values: { filters: [] }, confidence: 1 },
        });
      },
    };
    const engine = createConstrueQuery({ provider, model: ordersModel });
    await engine.parse("q");
    const sentModel = captured?.models[0];
    expect(sentModel?.task?.valuesInstruction).toMatch(FILTERS_RE);
    expect(sentModel?.task?.role).toMatch(QUERY_ASSISTANT_RE);
    // field descriptions are enriched with constraints
    const totalField = sentModel?.fields.find((f) => f.id === "total");
    expect(totalField?.description).toMatch(OPERATORS_RE);
  });

  it("routes through tiers when configured", async () => {
    const calls: string[] = [];
    const makeTier = (id: string, confidence: number): ConfidenceTier => ({
      id,
      ...(id !== "premium" && { threshold: 0.8 }),
      provider: {
        generateStructured() {
          calls.push(id);
          return Promise.resolve({
            confidence,
            data: {
              model: "orders",
              values: {
                filters: [{ field: "total", operator: "gt", value: 5 }],
              },
              confidence,
            },
          });
        },
      },
    });

    const engine = createConstrueQuery({
      model: ordersModel,
      tiers: [makeTier("fast", 0.3), makeTier("premium", 0.95)],
    });
    const spec = await engine.parse("q");
    // fast tier under threshold → escalates to premium
    expect(calls).toEqual(["fast", "premium"]);
    expect(spec.filters).toEqual([
      { field: "total", operator: "gt", value: 5 },
    ]);
    expect(spec.confidence).toBe(0.95);
  });

  it("throws when neither provider nor tiers given, and when both given", () => {
    expect(() => createConstrueQuery({ model: ordersModel })).toThrow(
      PROVIDER_OR_TIERS_RE
    );
    expect(() =>
      createConstrueQuery({
        model: ordersModel,
        provider: mockProvider({ filters: [] }),
        tiers: [
          {
            id: "x",
            provider: mockProvider({ filters: [] }),
          },
        ],
      })
    ).toThrow(NOT_BOTH_RE);
  });

  describe("hostile model output", () => {
    const parse = (values: unknown) =>
      createConstrueQuery({
        model: ordersModel,
        provider: mockProvider(values),
      }).parse("q");

    it("drops unknown, prototype and non-filterable fields", async () => {
      const spec = await parse({
        filters: [
          { field: "__proto__", operator: "eq", value: 1 },
          { field: "constructor", operator: "eq", value: 1 },
          { field: "toString", operator: "eq", value: 1 },
          { field: 'total"; DROP TABLE orders; --', operator: "gt", value: 1 },
          { field: "note", operator: "eq", value: "x" },
          { field: ["total"], operator: "gt", value: 1 },
        ],
        sort: [{ field: "__proto__", direction: "asc" }],
      });
      expect(spec.filters).toEqual([]);
      expect(spec.sort).toBeUndefined();
    });

    it("drops unknown or disallowed operators", async () => {
      const spec = await parse({
        filters: [
          { field: "total", operator: "= 1 OR 1=1 --", value: 1 },
          { field: "total", operator: "constructor", value: 1 },
          { field: "total", operator: "contains", value: "1" },
          { field: "total", operator: ["gt"], value: 1 },
        ],
      });
      expect(spec.filters).toEqual([]);
    });

    it("drops wrongly typed values and oversized IN lists", async () => {
      const spec = await parse({
        filters: [
          { field: "total", operator: "gt", value: "1; DROP" },
          { field: "total", operator: "gt", value: { $ne: 1 } },
          { field: "status", operator: "eq", value: "not-an-enum-value" },
          {
            field: "status",
            operator: "in",
            value: new Array(101).fill("open"),
          },
          { field: "total", operator: "between", value: [1, 2, 3] },
        ],
      });
      expect(spec.filters).toEqual([]);
    });
  });

  it("forwards signal and context and escalates when a tier throws", async () => {
    const ctl = new AbortController();
    let seen: AiProviderInput | undefined;
    const engine = createConstrueQuery({
      model: ordersModel,
      tiers: [
        {
          id: "fast",
          provider: {
            generateStructured: () => Promise.reject(new Error("down")),
          },
        },
        {
          id: "smart",
          provider: {
            generateStructured(input) {
              seen = input;
              return mockProvider({ filters: [] }).generateStructured(input);
            },
          },
        },
      ],
    });
    await engine.parse("q", { signal: ctl.signal, context: { locale: "cs" } });
    expect(seen?.signal).toBe(ctl.signal);
    expect(seen?.context).toEqual({ locale: "cs" });
  });

  it("rejects with ABORTED for an already aborted signal", async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(
      createConstrueQuery({
        model: ordersModel,
        provider: mockProvider({ filters: [] }),
      }).parse("q", { signal: ctl.signal })
    ).rejects.toMatchObject({ code: "ABORTED" });
  });

  it("caps filters and sort, and requires strict ISO dates", async () => {
    const many = Array.from({ length: 30 }, () => ({
      field: "total",
      operator: "gt",
      value: 1,
    }));
    const sorts = Array.from({ length: 9 }, () => ({
      field: "createdAt",
      direction: "asc",
    }));
    const engine = createConstrueQuery({
      provider: mockProvider({ filters: many, sort: sorts }),
      model: ordersModel,
    });
    const spec = await engine.parse("q");
    expect(spec.filters).toHaveLength(20);
    expect(spec.sort).toHaveLength(5);

    const dates = await createConstrueQuery({
      provider: mockProvider({
        filters: ["1", "March 7", "2024-03-07", "2024-03-07T10:00:00Z"].map(
          (value) => ({ field: "createdAt", operator: "eq", value })
        ),
      }),
      model: ordersModel,
    }).parse("q");
    expect(dates.filters.map((f) => f.value)).toEqual([
      "2024-03-07",
      "2024-03-07T10:00:00Z",
    ]);
  });

  it("uses the lower of provider and envelope confidence", async () => {
    const provider: AiProvider = {
      generateStructured: () =>
        Promise.resolve({
          confidence: 0.2,
          data: {
            model: "orders",
            values: {},
            fieldRelevance: {},
            confidence: 0.9,
          },
        }),
    };
    const spec = await createConstrueQuery({
      provider,
      model: ordersModel,
    }).parse("q");
    expect(spec.confidence).toBe(0.2);
  });
});
