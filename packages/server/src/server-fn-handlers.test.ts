import { ConstrueFormError } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import {
  createConstrueFormServerFnHandlers,
  createConstrueQueryServerFnHandlers,
  createConstrueSuggestServerFnHandlers,
} from "./server-fn-handlers.js";

const usage = { tokensIn: 10, tokensOut: 2 };

function formEngine(resolveIntent = vi.fn()) {
  resolveIntent.mockResolvedValue({
    modelId: "m",
    values: {},
    fieldRelevance: {},
    confidence: 0.9,
    hiddenFields: new Set(["a"]),
    requiredFields: new Set<string>(),
    usage,
  });
  return {
    config: { models: [] },
    getComponents: () => ({}),
    getModels: () => [],
    resolveIntent,
  };
}

describe("createConstrueFormServerFnHandlers", () => {
  it("validates input like the route", () => {
    const { inputValidator } = createConstrueFormServerFnHandlers(formEngine());
    expect(inputValidator({ prompt: "hello", context: { a: 1 } })).toEqual({
      prompt: "hello",
    });
    expect(() => inputValidator({ prompt: "" })).toThrow("prompt");
    expect(() => inputValidator({ prompt: "x", usage: "yes" })).toThrow(
      "usage"
    );
  });

  it("serialises the resolution, passes server context and hides usage by default", async () => {
    const resolveIntent = vi.fn();
    const { handler } = createConstrueFormServerFnHandlers(
      formEngine(resolveIntent),
      { context: () => ({ plan: "gold" }) }
    );
    const out = await handler({ data: { prompt: "hello" } });
    expect(out.hiddenFields).toEqual(["a"]);
    expect(out).not.toHaveProperty("usage");
    expect(resolveIntent).toHaveBeenCalledWith("hello", {
      serverContext: { plan: "gold" },
    });
    const asked = await handler({ data: { prompt: "hello", usage: true } });
    expect(asked.usage).toEqual(usage);
  });

  it("masks engine errors and reports the real one", async () => {
    const onError = vi.fn();
    const real = new ConstrueFormError("PROVIDER", "secret detail");
    const engine = formEngine();
    engine.resolveIntent.mockRejectedValue(real);
    const { handler } = createConstrueFormServerFnHandlers(engine, { onError });
    await expect(handler({ data: { prompt: "x" } })).rejects.toThrow(
      "Upstream provider error"
    );
    expect(onError).toHaveBeenCalledWith(real);
  });
});

describe("createConstrueSuggestServerFnHandlers", () => {
  it("never accepts client context and honours the usage flag", async () => {
    const suggest = vi.fn().mockResolvedValue({
      modelId: "m",
      confidence: 0.8,
      missingFields: [],
      usage,
    });
    const { inputValidator, handler } = createConstrueSuggestServerFnHandlers({
      suggest,
    });
    const data = inputValidator({ prompt: "hello there", context: { a: 1 } });
    expect(data).toEqual({ prompt: "hello there" });
    expect(await handler({ data })).not.toHaveProperty("usage");
    expect(suggest).toHaveBeenCalledWith("hello there");
  });
});

describe("createConstrueQueryServerFnHandlers", () => {
  it("returns only modelId, spec and opted-in usage", async () => {
    const resolve = vi.fn().mockResolvedValue({
      modelId: "orders",
      spec: { filters: [], confidence: 1 },
      usage,
      internal: "do not leak",
    });
    const { handler } = createConstrueQueryServerFnHandlers({ resolve });
    expect(await handler({ data: { prompt: "all orders" } })).toEqual({
      modelId: "orders",
      spec: { filters: [], confidence: 1 },
    });
    expect(
      await handler({ data: { prompt: "all orders", usage: true } })
    ).toEqual({
      modelId: "orders",
      spec: { filters: [], confidence: 1 },
      usage,
    });
  });
});
