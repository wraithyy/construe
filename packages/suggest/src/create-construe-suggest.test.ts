import type {
  AiProvider,
  AiProviderInput,
  BaseField,
  ExtraDefinition,
  Model,
} from "@construe/engine";
import { describe, expect, it, vi } from "vitest";
import { createConstrueSuggest } from "./create-construe-suggest.js";

interface TestField extends BaseField {
  label: string;
  options?: string[];
  required?: boolean;
  type: string;
}

const field = (id: string, extra: Partial<TestField> = {}): TestField => ({
  id,
  label: id,
  type: "text",
  ...extra,
});

const model = (id: string, fields: TestField[]): Model<never, TestField> => ({
  id,
  label: id,
  description: `${id} form`,
  useCases: [],
  rules: [],
  fields,
});

const accident = model("accident", [
  field("date", { required: true }),
  field("place", { required: true }),
  field("kind", { type: "select", options: ["car", "bike"] }),
  field("notes"),
]);
const travel = model("travel", [field("destination", { required: true })]);

interface Reply {
  confidence?: number;
  extras?: unknown;
  model?: string;
  values?: unknown;
}

const stub = (reply: Reply = {}) => {
  const confidence = reply.confidence ?? 0.9;
  return {
    generateStructured: vi.fn(async (_input: AiProviderInput) => ({
      confidence,
      data: {
        model: reply.model ?? "accident",
        values: reply.values ?? { missing: [] },
        fieldRelevance: {},
        confidence,
        ...(reply.extras !== undefined && { extras: reply.extras }),
      },
    })),
  } satisfies AiProvider;
};

const tip: ExtraDefinition = { id: "tip", instruction: "One sentence tip." };

const rejection = async (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e
  );

describe("createConstrueSuggest", () => {
  it("returns model, confidence, missing fields and latency", async () => {
    const provider = stub({
      confidence: 0.8,
      values: { missing: ["place", "date"] },
    });
    const engine = createConstrueSuggest({
      models: [accident, travel],
      provider,
    });
    const s = await engine.suggest("I crashed my car");
    expect(s.modelId).toBe("accident");
    expect(s.confidence).toBe(0.8);
    expect(s.missingFields).toEqual(["place", "date"]);
    expect(s.latencyMs).toBeGreaterThanOrEqual(0);
    expect(s.extras).toBeUndefined();
  });

  it("drops unknown, duplicate and non-string ids", async () => {
    const provider = stub({
      values: { missing: ["date", "bogus", 3, null, "date", "place"] },
    });
    const s = await createConstrueSuggest({
      models: [accident, travel],
      provider,
    }).suggest("x");
    expect(s.missingFields).toEqual(["date", "place"]);
  });

  it("does not accept ids of another model", async () => {
    const provider = stub({ values: { missing: ["destination", "date"] } });
    const s = await createConstrueSuggest({
      models: [accident, travel],
      provider,
    }).suggest("x");
    expect(s.missingFields).toEqual(["date"]);
  });

  it("caps missing fields at maxMissing (default 5)", async () => {
    const many = model(
      "many",
      ["a", "b", "c", "d", "e", "f", "g"].map((id) => field(id))
    );
    const provider = stub({
      model: "many",
      values: { missing: ["a", "b", "c", "d", "e", "f", "g"] },
    });
    const dflt = await createConstrueSuggest({
      models: [many],
      provider,
    }).suggest("x");
    expect(dflt.missingFields).toEqual(["a", "b", "c", "d", "e"]);
    const two = await createConstrueSuggest({
      maxMissing: 2,
      models: [many],
      provider,
    }).suggest("x");
    expect(two.missingFields).toEqual(["a", "b"]);
  });

  it.each([
    ["a string", "date"],
    ["an object", { 0: "date" }],
    ["null", null],
  ])("gives [] when missing is %s", async (_n, missing) => {
    const s = await createConstrueSuggest({
      models: [accident],
      provider: stub({ values: { missing } }),
    }).suggest("x");
    expect(s.missingFields).toEqual([]);
  });

  it("gives [] when values has no missing key", async () => {
    const s = await createConstrueSuggest({
      models: [accident],
      provider: stub({ values: {} }),
    }).suggest("x");
    expect(s.missingFields).toEqual([]);
  });

  it("rejects with UNKNOWN_MODEL for an unregistered id", async () => {
    const err = await rejection(
      createConstrueSuggest({
        models: [accident, travel],
        provider: stub({ model: "nope" }),
      }).suggest("x")
    );
    expect(err).toMatchObject({ code: "UNKNOWN_MODEL" });
  });

  it("ignores the echoed id with a single model", async () => {
    const s = await createConstrueSuggest({
      models: [accident],
      provider: stub({ model: "whatever", values: { missing: ["date"] } }),
    }).suggest("x");
    expect(s.modelId).toBe("accident");
    expect(s.missingFields).toEqual(["date"]);
  });

  it("whitelists extras", async () => {
    const provider = stub({ extras: { tip: "Add the date.", evil: "x" } });
    const s = await createConstrueSuggest({
      extras: [tip],
      models: [accident],
      provider,
    }).suggest("x");
    expect(s.extras).toEqual({ tip: "Add the date." });
    expect(provider.generateStructured.mock.calls[0]?.[0].extras).toEqual([
      tip,
    ]);
  });

  it("omits extras when none survive", async () => {
    const s = await createConstrueSuggest({
      extras: [tip],
      models: [accident],
      provider: stub({ extras: { evil: "x" } }),
    }).suggest("x");
    expect(s).not.toHaveProperty("extras");
  });

  it("passes usage through", async () => {
    const provider: AiProvider = {
      generateStructured: async () => ({
        confidence: 1,
        data: {
          model: "accident",
          values: { missing: [] },
          fieldRelevance: {},
          confidence: 1,
        },
        usage: { tokensIn: 3, tokensOut: 4 },
      }),
    };
    const s = await createConstrueSuggest({
      models: [accident],
      provider,
    }).suggest("x");
    expect(s.usage).toEqual({ tokensIn: 3, tokensOut: 4 });
  });

  describe("config validation", () => {
    const provider = stub();
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return (e as { code?: string }).code; // test-only: probe the error code
      }
    };

    it("rejects empty models", () => {
      expect(code(() => createConstrueSuggest({ models: [], provider }))).toBe(
        "CONFIG"
      );
    });

    it("rejects duplicate model ids", () => {
      expect(
        code(() =>
          createConstrueSuggest({ models: [accident, accident], provider })
        )
      ).toBe("CONFIG");
    });

    it.each([0, -1, 1.5, Number.NaN])("rejects maxMissing %s", (maxMissing) => {
      expect(
        code(() =>
          createConstrueSuggest({ maxMissing, models: [accident], provider })
        )
      ).toBe("CONFIG");
    });

    it("rejects malformed extras", () => {
      expect(
        code(() =>
          createConstrueSuggest({
            extras: [{ id: "x", instruction: " " }],
            models: [accident],
            provider,
          })
        )
      ).toBe("CONFIG");
    });
  });

  it("sends slim models and leaves the originals untouched", async () => {
    const provider = stub();
    const snapshot = structuredClone(accident);
    await createConstrueSuggest({
      maxMissing: 3,
      models: [accident, travel],
      provider,
    }).suggest("x", { signal: new AbortController().signal });
    const input = provider.generateStructured.mock.calls[0]?.[0];
    expect(input?.prompt).toBe("x");
    expect(input?.signal).toBeDefined();
    const sent = input?.models.find((m) => m.id === "accident");
    expect(sent?.fields).toHaveLength(4);
    for (const f of sent?.fields ?? []) {
      expect(f).not.toHaveProperty("options");
    }
    expect(sent?.fields[0]).toMatchObject({ id: "date", required: true });
    expect(sent?.task?.omitFieldRelevance).toBe(true);
    expect(sent?.task?.valuesInstruction).toContain('"missing"');
    expect(sent?.task?.valuesInstruction).toContain("3");
    expect(accident).toEqual(snapshot);
    expect(accident.task).toBeUndefined();
  });

  it("rejects with ABORTED for an already-aborted signal", async () => {
    const provider = stub();
    const err = await rejection(
      createConstrueSuggest({ models: [accident], provider }).suggest("x", {
        signal: AbortSignal.abort(),
      })
    );
    expect(err).toMatchObject({ code: "ABORTED" });
    expect(provider.generateStructured).not.toHaveBeenCalled();
  });

  it("propagates provider errors", async () => {
    const provider: AiProvider = {
      generateStructured: async () => {
        throw new Error("boom");
      },
    };
    await expect(
      createConstrueSuggest({ models: [accident], provider }).suggest("x")
    ).rejects.toThrow();
  });
});
