import type { AiProviderInput, Model } from "@construe/engine";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { vercelProvider } from "./vercel-provider.js";

const mockGenerateObject = vi.fn();

vi.mock("ai", () => ({
  generateObject: (args: unknown) => mockGenerateObject(args),
  // jsonSchema returns a tagged object so we can assert which schema was used.
  jsonSchema: (schema: unknown) => ({ __kind: "jsonSchema", schema }),
}));

// A stand-in language model; the real type comes from @ai-sdk/* providers.
const fakeModel = { provider: "test", modelId: "test-model" } as never;

const descriptionField = {
  id: "description",
  label: "Description",
  type: "textarea",
};

const input: AiProviderInput = {
  prompt: "I need to file a claim",
  models: [
    {
      id: "claim",
      label: "Claim",
      description: "Insurance claim",
      useCases: ["claim"],
      fields: [descriptionField],
      rules: [],
    },
  ] as unknown as Model[],
};

const validObject = {
  model: "claim",
  values: { description: "car accident" },
  fieldRelevance: { description: 0.95 },
  confidence: 0.9,
};

function makeResult(
  object: unknown,
  extra: {
    usage?: { promptTokens?: number; completionTokens?: number };
    finishReason?: string;
    warnings?: unknown[];
  } = {}
) {
  return {
    object,
    usage: extra.usage,
    finishReason: extra.finishReason ?? "stop",
    warnings: extra.warnings,
  };
}

describe("vercelProvider", () => {
  beforeEach(() => {
    mockGenerateObject.mockReset();
  });

  it("returns a valid AiProviderOutput on the happy path", async () => {
    mockGenerateObject.mockResolvedValue(makeResult(validObject));
    const provider = vercelProvider({ model: fakeModel });
    const result = await provider.generateStructured(input);
    expect((result.data as { model: string }).model).toBe("claim");
    expect(result.confidence).toBe(0.9);
  });

  it("maps usage tokens from the AI SDK result", async () => {
    mockGenerateObject.mockResolvedValue(
      makeResult(validObject, {
        usage: { promptTokens: 120, completionTokens: 30 },
      })
    );
    const provider = vercelProvider({ model: fakeModel });
    const result = await provider.generateStructured(input);
    expect(result.usage).toEqual({ tokensIn: 120, tokensOut: 30 });
  });

  it("omits usage when token counts are absent", async () => {
    mockGenerateObject.mockResolvedValue(makeResult(validObject));
    const provider = vercelProvider({ model: fakeModel });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeUndefined();
  });

  it("uses the model-emitted confidence on a clean stop finish", async () => {
    mockGenerateObject.mockResolvedValue(
      makeResult({ ...validObject, confidence: 0.8 }, { finishReason: "stop" })
    );
    const provider = vercelProvider({ model: fakeModel });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBe(0.8);
  });

  it("halves confidence on a non-stop finishReason", async () => {
    mockGenerateObject.mockResolvedValue(
      makeResult({ ...validObject, confidence: 0.8 }, { finishReason: "other" })
    );
    const provider = vercelProvider({ model: fakeModel });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBeCloseTo(0.4);
  });

  it("applies a 0.9 multiplier when warnings are present", async () => {
    mockGenerateObject.mockResolvedValue(
      makeResult(
        { ...validObject, confidence: 0.8 },
        { warnings: [{ type: "other" }] }
      )
    );
    const provider = vercelProvider({ model: fakeModel });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBeCloseTo(0.72);
  });

  it("wraps SDK errors", async () => {
    mockGenerateObject.mockRejectedValue(new Error("boom"));
    const provider = vercelProvider({ model: fakeModel });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Vercel provider error: boom"
    );
  });

  it("throws on malformed structured output", async () => {
    mockGenerateObject.mockResolvedValue(makeResult({ not: "valid" }));
    const provider = vercelProvider({ model: fakeModel });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "malformed structured output"
    );
  });

  describe("Standard-Schema -> AI-SDK bridge", () => {
    it("uses the built-in envelope schema by default", async () => {
      mockGenerateObject.mockResolvedValue(makeResult(validObject));
      const provider = vercelProvider({ model: fakeModel });
      await provider.generateStructured(input);
      const passed = mockGenerateObject.mock.calls[0]?.[0] as {
        schema: { schema: { required: string[] } };
      };
      // Default schema is the envelope: { model, values, fieldRelevance, confidence }
      expect(passed.schema.schema.required).toEqual([
        "model",
        "values",
        "fieldRelevance",
        "confidence",
      ]);
    });

    it("uses the caller's toJSONSchema override when provided", async () => {
      mockGenerateObject.mockResolvedValue(makeResult(validObject));
      const custom = { type: "object", title: "custom" };
      const toJSONSchema = vi.fn(() => custom);
      const provider = vercelProvider({ model: fakeModel, toJSONSchema });
      await provider.generateStructured(input);
      expect(toJSONSchema).toHaveBeenCalledWith(input.models[0]);
      const passed = mockGenerateObject.mock.calls[0]?.[0] as {
        schema: { schema: unknown };
      };
      expect(passed.schema.schema).toBe(custom);
    });
  });

  describe("hardening", () => {
    it("passes abortSignal to generateObject and aborts on timeout", async () => {
      let signal: AbortSignal | undefined;
      mockGenerateObject.mockImplementation(
        (a: { abortSignal: AbortSignal }) => {
          signal = a.abortSignal;
          return new Promise(() => undefined);
        }
      );
      await expect(
        vercelProvider({ model: fakeModel, timeoutMs: 10 }).generateStructured(
          input
        )
      ).rejects.toMatchObject({ code: "TIMEOUT" });
      expect(signal?.aborted).toBe(true);
    });

    it("rejects over-long prompts with PROMPT_TOO_LONG", async () => {
      await expect(
        vercelProvider({
          model: fakeModel,
          maxPromptLength: 3,
        }).generateStructured(input)
      ).rejects.toMatchObject({ code: "PROMPT_TOO_LONG" });
    });
  });
});

describe("vercelProvider output limits (review fixes)", () => {
  beforeEach(() => {
    mockGenerateObject.mockReset();
  });

  it("passes maxTokens, defaulting to 2048", async () => {
    mockGenerateObject.mockResolvedValue(makeResult(validObject));
    await vercelProvider({ model: fakeModel }).generateStructured(input);
    expect(mockGenerateObject.mock.calls[0]?.[0]).toMatchObject({
      maxTokens: 2048,
    });
    await vercelProvider({
      model: fakeModel,
      maxOutputTokens: 99,
    }).generateStructured(input);
    expect(mockGenerateObject.mock.calls[1]?.[0]).toMatchObject({
      maxTokens: 99,
    });
  });

  it("maps finishReason length to PARSE and content-filter to PROVIDER", async () => {
    mockGenerateObject.mockResolvedValue(
      makeResult(validObject, { finishReason: "length" })
    );
    await expect(
      vercelProvider({ model: fakeModel }).generateStructured(input)
    ).rejects.toMatchObject({ code: "PARSE" });
    mockGenerateObject.mockResolvedValue(
      makeResult(validObject, { finishReason: "content-filter" })
    );
    await expect(
      vercelProvider({ model: fakeModel }).generateStructured(input)
    ).rejects.toMatchObject({ code: "PROVIDER" });
  });

  it("uses the shared envelope, not the first model's schema, with several models", async () => {
    mockGenerateObject.mockResolvedValue(makeResult(validObject));
    const toJSONSchema = vi.fn((m: Model) => ({ per: m.id }));
    const second = { ...input.models[0], id: "other" } as Model;
    const provider = vercelProvider({ model: fakeModel, toJSONSchema });
    await provider.generateStructured({
      ...input,
      models: [...input.models, second],
    });
    expect(toJSONSchema).not.toHaveBeenCalled();
    const used = mockGenerateObject.mock.calls[0]?.[0] as {
      schema: { schema: { required?: string[] } };
    };
    expect(used.schema.schema.required).toContain("fieldRelevance");
  });
});
