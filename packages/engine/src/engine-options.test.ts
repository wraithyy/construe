import { ConstrueFormError } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import { createConstrueForm } from "./create-construe-form.js";
import type { AiProvider, AiProviderInput, Model } from "./model.js";

const model: Model = {
  id: "trip",
  label: "Trip",
  description: "Plan a trip",
  useCases: ["travel"],
  fields: [{ id: "city" }],
  rules: [],
};

function recordingProvider(): {
  inputs: AiProviderInput[];
  provider: AiProvider;
} {
  const inputs: AiProviderInput[] = [];
  const provider: AiProvider = {
    generateStructured: vi.fn(async (input: AiProviderInput) => {
      inputs.push(input);
      return {
        confidence: 0.9,
        data: {
          model: "trip",
          values: { city: "Brno", stray: 1 },
          fieldRelevance: {},
          confidence: 0.9,
        },
      };
    }),
  };
  return { inputs, provider };
}

describe("resolveIntent serverContext", () => {
  it("forwards serverContext and keeps it apart from context", async () => {
    const { inputs, provider } = recordingProvider();
    const engine = createConstrueForm({ models: [model], provider });
    await engine.resolveIntent("hi", {
      context: { a: 1 },
      serverContext: { b: 2 },
    });
    expect(inputs[0]?.context).toEqual({ a: 1 });
    expect(inputs[0]?.serverContext).toEqual({ b: 2 });
  });

  it("does not dedupe calls that carry serverContext", async () => {
    const { inputs, provider } = recordingProvider();
    const engine = createConstrueForm({ models: [model], provider });
    await Promise.all([
      engine.resolveIntent("same", { serverContext: { user: "a" } }),
      engine.resolveIntent("same", { serverContext: { user: "b" } }),
    ]);
    expect(inputs.map((i) => i.serverContext)).toEqual([
      { user: "a" },
      { user: "b" },
    ]);
  });

  it("omits serverContext from the provider input when not set", async () => {
    const { inputs, provider } = recordingProvider();
    const engine = createConstrueForm({ models: [model], provider });
    await engine.resolveIntent("hi");
    expect(inputs[0] && "serverContext" in inputs[0]).toBe(false);
    expect(inputs[0] && "maxContextChars" in inputs[0]).toBe(false);
    expect(inputs[0] && "task" in inputs[0]).toBe(false);
  });
});

describe("config maxContextChars", () => {
  it("is forwarded to the provider", async () => {
    const { inputs, provider } = recordingProvider();
    const engine = createConstrueForm({
      models: [model],
      provider,
      maxContextChars: 500,
    });
    await engine.resolveIntent("hi");
    expect(inputs[0]?.maxContextChars).toBe(500);
  });

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ])("rejects %s with a CONFIG error", (value) => {
    const { provider } = recordingProvider();
    expect(() =>
      createConstrueForm({
        models: [model],
        provider,
        maxContextChars: value,
      })
    ).toThrow(ConstrueFormError);
  });
});

describe("config task", () => {
  const task = { role: "Engine role.", valuesInstruction: "engine values" };

  it("is forwarded to the provider", async () => {
    const { inputs, provider } = recordingProvider();
    const engine = createConstrueForm({ models: [model], provider, task });
    await engine.resolveIntent("hi");
    expect(inputs[0]?.task).toEqual(task);
  });

  it("does not switch off field whitelisting for models without a task", async () => {
    const { provider } = recordingProvider();
    const engine = createConstrueForm({ models: [model], provider, task });
    const resolution = await engine.resolveIntent("hi");
    expect(resolution.values).toEqual({ city: "Brno" });
  });
});
