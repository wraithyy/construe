import type { AiProviderInput } from "@construe/engine";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { anthropicProvider } from "./anthropic-provider.js";

const mockCreate = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: { create: mockCreate },
  })),
}));

// Extra form-specific keys on a field are legal at runtime; a variable avoids the literal excess-property check.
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
  ],
};

const validContent = JSON.stringify({
  model: "claim",
  values: { description: "car accident" },
  fieldRelevance: { description: 0.95 },
  confidence: 0.9,
});

function makeMessage(
  text: string,
  usage: { input_tokens: number; output_tokens: number } = {
    input_tokens: 0,
    output_tokens: 0,
  }
) {
  return {
    content: [{ type: "text", text }],
    usage,
  };
}

// Retries only apply to transient failures; zero jitter keeps the backoff instant.
const transient = () => Object.assign(new Error("busy"), { status: 429 });
vi.spyOn(Math, "random").mockReturnValue(0);

describe("anthropicProvider", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("returns parsed output with correct data and confidence on happy path", async () => {
    mockCreate.mockResolvedValue(makeMessage(validContent));
    const provider = anthropicProvider({ apiKey: "test-key" });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBe(0.9);
    expect((result.data as { model: string }).model).toBe("claim");
  });

  it("maps usage from input_tokens and output_tokens", async () => {
    mockCreate.mockResolvedValue(
      makeMessage(validContent, { input_tokens: 100, output_tokens: 50 })
    );
    const provider = anthropicProvider({ apiKey: "test-key" });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeDefined();
    expect(result.usage?.tokensIn).toBe(100);
    expect(result.usage?.tokensOut).toBe(50);
  });

  it("throws a wrapped error when the SDK throws", async () => {
    mockCreate.mockRejectedValue(new Error("rate limit exceeded"));
    const provider = anthropicProvider({ apiKey: "test-key" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Anthropic provider error: rate limit exceeded"
    );
  });

  // Changed: a tool_use block is now the normal (forced tool) reply; the
  // "no usable content" case is any other block type.
  it("throws when no text block is returned", async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: "thinking" }],
      usage: { input_tokens: 1, output_tokens: 1 },
    });
    const provider = anthropicProvider({ apiKey: "test-key" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Anthropic provider returned no text content"
    );
  });

  it("throws on invalid JSON in the response content", async () => {
    mockCreate.mockResolvedValue(makeMessage("not-valid-json"));
    const provider = anthropicProvider({ apiKey: "test-key" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Anthropic provider returned invalid JSON"
    );
  });

  describe("retries and timeout", () => {
    it("retries: succeeds on third attempt when create fails twice", async () => {
      mockCreate
        .mockRejectedValueOnce(transient())
        .mockRejectedValueOnce(transient())
        .mockResolvedValueOnce(makeMessage(validContent));
      const provider = anthropicProvider({ apiKey: "test-key", retries: 2 });
      const result = await provider.generateStructured(input);
      expect(result.confidence).toBe(0.9);
      expect(mockCreate).toHaveBeenCalledTimes(3);
    });

    it("timeout: rejects with 'Request timed out' when create never resolves", async () => {
      mockCreate.mockReturnValue(
        new Promise(() => {
          /* never resolves */
        })
      );
      const provider = anthropicProvider({
        apiKey: "test-key",
        timeoutMs: 10,
      });
      await expect(provider.generateStructured(input)).rejects.toThrow(
        "Request timed out"
      );
    });
  });

  describe("hardening", () => {
    it("forces tool use and reads the tool_use input as the envelope", async () => {
      mockCreate.mockResolvedValue({
        content: [{ type: "tool_use", input: JSON.parse(validContent) }],
        usage: { input_tokens: 4, output_tokens: 2 },
      });
      const result = await anthropicProvider({
        apiKey: "k",
      }).generateStructured(input);
      const [body, opts] = mockCreate.mock.calls[0] as [
        { tool_choice: { type: string } },
        { signal: AbortSignal },
      ];
      expect(body.tool_choice.type).toBe("tool");
      expect(opts.signal).toBeInstanceOf(AbortSignal);
      expect(result.confidence).toBe(0.9);
      expect(result.usage).toEqual({ tokensIn: 4, tokensOut: 2 });
    });

    it("accepts fenced JSON text replies", async () => {
      mockCreate.mockResolvedValue(
        makeMessage(`\`\`\`json\n${validContent}\n\`\`\``)
      );
      const result = await anthropicProvider({
        apiKey: "k",
      }).generateStructured(input);
      expect(result.confidence).toBe(0.9);
    });

    it("does not retry 400 errors", async () => {
      mockCreate.mockRejectedValue(
        Object.assign(new Error("invalid"), { status: 400 })
      );
      await expect(
        anthropicProvider({ apiKey: "k", retries: 3 }).generateStructured(input)
      ).rejects.toMatchObject({ code: "PROVIDER" });
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("timeout aborts the SDK request", async () => {
      let signal: AbortSignal | undefined;
      mockCreate.mockImplementation(
        (_b: unknown, o: { signal: AbortSignal }) => {
          signal = o.signal;
          return new Promise(() => undefined);
        }
      );
      await expect(
        anthropicProvider({ apiKey: "k", timeoutMs: 10 }).generateStructured(
          input
        )
      ).rejects.toMatchObject({ code: "TIMEOUT" });
      expect(signal?.aborted).toBe(true);
    });
  });
});

describe("anthropicProvider output limits and defaults (review fixes)", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("uses maxOutputTokens for max_tokens, default 2048", async () => {
    mockCreate.mockResolvedValue(makeMessage(validContent));
    await anthropicProvider({ apiKey: "k" }).generateStructured(input);
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ max_tokens: 2048 });
    await anthropicProvider({
      apiKey: "k",
      maxOutputTokens: 5,
    }).generateStructured(input);
    expect(mockCreate.mock.calls[1]?.[0]).toMatchObject({ max_tokens: 5 });
  });

  it("maps stop_reason max_tokens to PARSE without retry", async () => {
    mockCreate.mockResolvedValue({
      ...makeMessage("{"),
      stop_reason: "max_tokens",
    });
    await expect(
      anthropicProvider({ apiKey: "k" }).generateStructured(input)
    ).rejects.toMatchObject({
      code: "PARSE",
      message: expect.stringContaining("truncated"),
    });
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it("explicit retries: undefined still retries by default", async () => {
    mockCreate
      .mockRejectedValueOnce(transient())
      .mockResolvedValue(makeMessage(validContent));
    const result = await anthropicProvider({
      apiKey: "k",
      retries: undefined as unknown as number, // simulates a caller passing undefined at runtime
    }).generateStructured(input);
    expect(result.confidence).toBe(0.9);
  });
});
