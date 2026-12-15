import type { AiProviderInput } from "@construe/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { googleProvider } from "./google-provider.js";

const mockGenerateContent = vi.fn();
const mockGetGenerativeModel = vi.fn(() => ({
  generateContent: mockGenerateContent,
}));

vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: mockGetGenerativeModel,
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

function makeResult(
  text: string,
  usageMetadata?: { promptTokenCount: number; candidatesTokenCount: number }
) {
  return {
    response: {
      text: () => text,
      usageMetadata,
    },
  };
}

describe("googleProvider", () => {
  beforeEach(() => {
    mockGenerateContent.mockReset();
    mockGetGenerativeModel.mockClear();
  });

  it("returns parsed output with correct data and confidence on happy path", async () => {
    mockGenerateContent.mockResolvedValue(makeResult(validContent));
    const provider = googleProvider({ apiKey: "test-key" });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBe(0.9);
    expect((result.data as { model: string }).model).toBe("claim");
    expect(result.usage).toBeUndefined();
  });

  it("maps usage from usageMetadata when present", async () => {
    mockGenerateContent.mockResolvedValue(
      makeResult(validContent, {
        promptTokenCount: 100,
        candidatesTokenCount: 50,
      })
    );
    const provider = googleProvider({ apiKey: "test-key" });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeDefined();
    expect(result.usage?.tokensIn).toBe(100);
    expect(result.usage?.tokensOut).toBe(50);
  });

  it("omits usage when usageMetadata is absent", async () => {
    mockGenerateContent.mockResolvedValue(makeResult(validContent));
    const provider = googleProvider({ apiKey: "test-key" });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeUndefined();
  });

  it("throws a wrapped error when the SDK throws", async () => {
    mockGenerateContent.mockRejectedValue(new Error("quota exceeded"));
    const provider = googleProvider({ apiKey: "test-key" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Google provider error: quota exceeded"
    );
  });

  it("throws on invalid JSON in the response content", async () => {
    mockGenerateContent.mockResolvedValue(makeResult("not-valid-json"));
    const provider = googleProvider({ apiKey: "test-key" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Google provider returned invalid JSON"
    );
  });

  describe("retries and timeout", () => {
    it("retries: succeeds on third attempt when generateContent fails twice", async () => {
      mockGenerateContent
        .mockRejectedValueOnce(new Error("quota"))
        .mockRejectedValueOnce(new Error("quota"))
        .mockResolvedValueOnce(makeResult(validContent));
      const provider = googleProvider({ apiKey: "test-key", retries: 2 });
      const result = await provider.generateStructured(input);
      expect(result.confidence).toBe(0.9);
      expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    });

    it("timeout: rejects with 'Request timed out' when call never resolves", async () => {
      mockGenerateContent.mockReturnValue(
        new Promise(() => {
          /* never resolves */
        })
      );
      const provider = googleProvider({ apiKey: "test-key", timeoutMs: 10 });
      await expect(provider.generateStructured(input)).rejects.toThrow(
        "Request timed out"
      );
    });
  });
});
