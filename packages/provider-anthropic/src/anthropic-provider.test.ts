import type { AiProviderInput } from "@construe/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { anthropicProvider } from "./anthropic-provider.js";

const mockCreate = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: { create: mockCreate },
  })),
}));

const input: AiProviderInput = {
  prompt: "I need to file a claim",
  models: [
    {
      id: "claim",
      label: "Claim",
      description: "Insurance claim",
      useCases: ["claim"],
      fields: [{ id: "description", label: "Description", type: "textarea" }],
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

  it("throws when no text block is returned", async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: "tool_use" }],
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
        .mockRejectedValueOnce(new Error("rate limit"))
        .mockRejectedValueOnce(new Error("rate limit"))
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
});
