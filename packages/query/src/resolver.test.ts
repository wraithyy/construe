import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  ConfidenceTier,
} from "@construe/engine";
import { describe, expect, it } from "vitest";
import { createConstrueQuery, validateQuerySpec } from "./resolver.js";
import type { QueryModel } from "./types.js";

const FILTERS_RE = /filters/;
const QUERY_ASSISTANT_RE = /query-building assistant/;
const OPERATORS_RE = /operators: gt, gte, lt, between/;
const PROVIDER_OR_TIERS_RE = /provider or tiers/;
const NOT_BOTH_RE = /not both/;
const MODEL_OR_MODELS_RE = /either model or models/;
const MODELS_EMPTY_RE = /models must not be empty/;
const MODEL_IDS_UNIQUE_RE = /model ids must be unique/;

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
    // Clauses were dropped, so confidence is capped at 0.5.
    expect(spec.confidence).toBe(0.5);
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

describe("dropped clause reporting", () => {
  const parse = (values: unknown, confidence = 0.9) =>
    createConstrueQuery({
      model: ordersModel,
      provider: mockProvider(values, confidence),
    }).parse("x");

  it("reports each rejected clause with a fixed reason and caps confidence", async () => {
    const spec = await parse({
      filters: [
        { field: "total", operator: "gt", value: 100 },
        { field: "ghost", operator: "eq", value: 1 },
        { field: "total", operator: "contains", value: "x" },
        { field: "status", operator: "eq", value: "nope" },
        "garbage",
      ],
      sort: [{ field: "createdAt", direction: "sideways" }],
    });
    expect(spec.filters).toHaveLength(1);
    expect(spec.confidence).toBe(0.5);
    expect(spec.dropped).toEqual([
      { kind: "filter", reason: "unknown_field", field: "ghost" },
      { kind: "filter", reason: "operator_not_allowed", field: "total" },
      { kind: "filter", reason: "invalid_value", field: "status" },
      { kind: "filter", reason: "invalid_clause" },
      { kind: "sort", reason: "invalid_direction", field: "createdAt" },
    ]);
  });

  it("sanitises and truncates echoed field ids, and reports limit_exceeded", async () => {
    const spec = await parse({
      filters: [
        { field: `a\nb${"x".repeat(200)}`, operator: "eq", value: 1 },
        ...Array.from({ length: 21 }, () => ({
          field: "total",
          operator: "gt",
          value: 1,
        })),
      ],
    });
    expect(spec.dropped?.[0]?.field).toHaveLength(64);
    expect(spec.dropped?.[0]?.field).not.toContain("\n");
    expect(spec.dropped?.at(-1)).toEqual({
      kind: "filter",
      reason: "limit_exceeded",
      field: "total",
    });
  });

  it("omits dropped and keeps confidence for fully valid specs", async () => {
    const spec = await parse({
      filters: [{ field: "total", operator: "gt", value: 1 }],
    });
    expect(spec).toEqual({
      filters: [{ field: "total", operator: "gt", value: 1 }],
      confidence: 0.9,
    });
    expect("dropped" in spec).toBe(false);
  });
});

describe("model selection across several models", () => {
  const customersModel: QueryModel = {
    id: "customers",
    label: "Customers",
    description: "Customer accounts",
    useCases: ["filter customers by country and plan"],
    rules: [],
    fields: [
      { id: "country", type: "string" },
      { id: "plan", type: "enum", enumValues: ["free", "pro"] },
    ],
  };

  function providerFor(
    modelId: string,
    values: unknown,
    seen?: AiProviderInput[]
  ): AiProvider {
    return {
      generateStructured(input: AiProviderInput): Promise<AiProviderOutput> {
        seen?.push(input);
        return Promise.resolve({
          confidence: 0.9,
          data: { model: modelId, values, fieldRelevance: {}, confidence: 0.9 },
        });
      },
    };
  }

  it("validates the spec against the model the provider picked", async () => {
    const seen: AiProviderInput[] = [];
    const engine = createConstrueQuery({
      models: [ordersModel, customersModel],
      provider: providerFor(
        "customers",
        {
          filters: [
            { field: "plan", operator: "eq", value: "pro" },
            // belongs to the other model, so it must not survive
            { field: "total", operator: "gt", value: 5 },
          ],
        },
        seen
      ),
    });

    const result = await engine.resolve("pro customers");

    expect(result.modelId).toBe("customers");
    expect(result.spec.filters).toEqual([
      { field: "plan", operator: "eq", value: "pro" },
    ]);
    expect(seen[0]?.models.map((m) => m.id)).toEqual(["orders", "customers"]);
    expect(seen[0]?.models.every((m) => m.task !== undefined)).toBe(true);
  });

  it("keeps parse returning only the spec", async () => {
    const engine = createConstrueQuery({
      models: [ordersModel, customersModel],
      provider: providerFor("orders", {
        filters: [{ field: "total", operator: "gt", value: 5 }],
      }),
    });
    const spec = await engine.parse("orders over 5");
    expect(spec.filters).toEqual([
      { field: "total", operator: "gt", value: 5 },
    ]);
  });

  it("rejects with UNKNOWN_MODEL when the provider names no registered model", async () => {
    const engine = createConstrueQuery({
      models: [ordersModel, customersModel],
      provider: providerFor("invoices", { filters: [] }),
    });
    await expect(engine.resolve("q")).rejects.toMatchObject({
      code: "UNKNOWN_MODEL",
    });
  });

  it("escalates to the next tier on an unknown model", async () => {
    const engine = createConstrueQuery({
      models: [ordersModel, customersModel],
      tiers: [
        { id: "fast", threshold: 0.5, provider: providerFor("invoices", {}) },
        {
          id: "premium",
          provider: providerFor("orders", {
            filters: [{ field: "total", operator: "lt", value: 9 }],
          }),
        },
      ],
    });
    const result = await engine.resolve("q");
    expect(result.modelId).toBe("orders");
    expect(result.spec.filters).toHaveLength(1);
  });

  it("reports the configured model for a single-model engine", async () => {
    const engine = createConstrueQuery({
      model: ordersModel,
      // a single-model engine has nothing to choose, so the echoed id is ignored
      provider: providerFor("whatever", {
        filters: [{ field: "total", operator: "gt", value: 1 }],
      }),
    });
    const result = await engine.resolve("q");
    expect(result.modelId).toBe("orders");
    expect(result.spec.filters).toHaveLength(1);
  });

  it("requires exactly one of model and models, non-empty and unique", () => {
    const provider = providerFor("orders", {});
    expect(() => createConstrueQuery({ provider })).toThrow(MODEL_OR_MODELS_RE);
    expect(() =>
      createConstrueQuery({
        model: ordersModel,
        models: [customersModel],
        provider,
      })
    ).toThrow(MODEL_OR_MODELS_RE);
    expect(() => createConstrueQuery({ models: [], provider })).toThrow(
      MODELS_EMPTY_RE
    );
    expect(() =>
      createConstrueQuery({ models: [ordersModel, ordersModel], provider })
    ).toThrow(MODEL_IDS_UNIQUE_RE);
  });
});

describe("validateQuerySpec", () => {
  const model: QueryModel = {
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
  };

  it("passes a valid spec through and defaults confidence to 1", () => {
    const raw = {
      filters: [{ field: "total", operator: "gt", value: 5 }],
      sort: [{ field: "total", direction: "desc" }],
    };
    expect(validateQuerySpec(raw, model)).toEqual({ ...raw, confidence: 1 });
  });

  it("clamps confidence and ignores non-numeric confidence", () => {
    expect(validateQuerySpec({ confidence: 7 }, model).confidence).toBe(1);
    expect(validateQuerySpec({ confidence: -3 }, model).confidence).toBe(0);
    expect(validateQuerySpec({ confidence: "high" }, model).confidence).toBe(1);
    expect(validateQuerySpec({ confidence: 0.4 }, model).confidence).toBe(0.4);
  });

  it("returns an empty spec for non-object input", () => {
    for (const raw of [undefined, null, "x", 3, [], [{ field: "total" }]]) {
      expect(validateQuerySpec(raw, model)).toEqual({
        filters: [],
        confidence: 1,
      });
    }
  });

  it("drops and reports unknown fields and disallowed operators", () => {
    const spec = validateQuerySpec(
      {
        filters: [
          { field: "total", operator: "gt", value: 5 },
          { field: "secret", operator: "eq", value: "x" },
          { field: "total", operator: "contains", value: "5" },
        ],
      },
      model
    );
    expect(spec.filters).toEqual([
      { field: "total", operator: "gt", value: 5 },
    ]);
    expect(spec.dropped).toEqual([
      { kind: "filter", reason: "unknown_field", field: "secret" },
      { kind: "filter", reason: "operator_not_allowed", field: "total" },
    ]);
    expect(spec.confidence).toBe(0.5);
  });

  it("drops probes against unexposed columns, bad values and excess clauses", () => {
    const spec = validateQuerySpec(
      {
        filters: [
          { field: "password_hash", operator: "eq", value: "a" },
          { field: "status", operator: "eq", value: { a: 1 } },
          { field: "total", operator: "in", value: [{ x: 1 }] },
          { field: "createdAt", operator: "eq", value: "1" },
          ...Array.from({ length: 30 }, () => ({
            field: "total",
            operator: "gt",
            value: 1,
          })),
        ],
        sort: [
          { field: "a", direction: "asc" },
          ...Array.from({ length: 8 }, () => ({
            field: "total",
            direction: "asc",
          })),
        ],
      },
      model
    );
    expect(spec.filters).toHaveLength(20);
    expect(spec.filters.every((f) => f.field === "total")).toBe(true);
    expect(spec.sort).toHaveLength(5);
    expect(
      spec.dropped?.filter((d) => d.reason === "limit_exceeded")
    ).toHaveLength(13);
  });

  it("keeps __proto__ and non-string field names inert", () => {
    const spec = validateQuerySpec(
      JSON.parse(
        '{"__proto__":{"x":1},"filters":[{"field":"__proto__","operator":"eq","value":1},{"field":7}]}'
      ),
      model
    );
    expect(spec.filters).toEqual([]);
    expect(spec.dropped).toHaveLength(2);
  });
});

describe("createConstrueQuery usage", () => {
  it("reports token usage on resolve", async () => {
    const usage = { tokensIn: 12, tokensOut: 3 };
    const provider: AiProvider = {
      generateStructured: () =>
        Promise.resolve({
          confidence: 0.9,
          data: {
            model: "orders",
            values: { filters: [] },
            fieldRelevance: {},
            confidence: 0.9,
          },
          usage,
        }),
    };
    const engine = createConstrueQuery({ model: ordersModel, provider });
    expect((await engine.resolve("all orders")).usage).toEqual(usage);
  });

  it("omits usage when the provider reports none", async () => {
    const engine = createConstrueQuery({
      model: ordersModel,
      provider: mockProvider({ filters: [] }),
    });
    expect(await engine.resolve("all orders")).not.toHaveProperty("usage");
  });
});
