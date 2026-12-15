import type { AiProviderInput } from "@construe/engine";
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

// Retries only apply to transient failures; zero jitter keeps the backoff instant.
const transient = () => Object.assign(new Error("busy"), { status: 429 });
vi.spyOn(Math, "random").mockReturnValue(0);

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
        .mockRejectedValueOnce(transient())
        .mockRejectedValueOnce(transient())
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

  describe("hardening", () => {
    it("passes an abort signal to generateContent and aborts on timeout", async () => {
      let signal: AbortSignal | undefined;
      mockGenerateContent.mockImplementation(
        (_p: unknown, o: { signal: AbortSignal }) => {
          signal = o.signal;
          return new Promise(() => undefined);
        }
      );
      await expect(
        googleProvider({ apiKey: "k", timeoutMs: 10 }).generateStructured(input)
      ).rejects.toMatchObject({ code: "TIMEOUT" });
      expect(signal?.aborted).toBe(true);
    });

    it("does not retry a 400", async () => {
      mockGenerateContent.mockRejectedValue(
        Object.assign(new Error("bad"), { status: 400 })
      );
      await expect(
        googleProvider({ apiKey: "k", retries: 2 }).generateStructured(input)
      ).rejects.toMatchObject({ code: "PROVIDER" });
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it("accepts fenced JSON", async () => {
      mockGenerateContent.mockResolvedValue(
        makeResult(`\`\`\`json\n${validContent}\n\`\`\``)
      );
      const result = await googleProvider({ apiKey: "k" }).generateStructured(
        input
      );
      expect(result.confidence).toBe(0.9);
    });
  });
});

describe("googleProvider output limits (review fixes)", () => {
  beforeEach(() => {
    mockGenerateContent.mockReset();
    mockGetGenerativeModel.mockClear();
  });

  it("sets generationConfig.maxOutputTokens, default 2048", async () => {
    mockGenerateContent.mockResolvedValue(makeResult(validContent));
    await googleProvider({ apiKey: "k" }).generateStructured(input);
    await googleProvider({
      apiKey: "k",
      maxOutputTokens: 9,
    }).generateStructured(input);
    const configs = mockGetGenerativeModel.mock.calls.map(
      (c) =>
        (c as unknown as [{ generationConfig: { maxOutputTokens: number } }])[0]
          .generationConfig.maxOutputTokens
    );
    expect(configs).toEqual([2048, 9]);
  });

  it("maps MAX_TOKENS to PARSE and SAFETY to PROVIDER", async () => {
    mockGenerateContent.mockResolvedValue({
      response: {
        text: () => "{",
        candidates: [{ finishReason: "MAX_TOKENS" }],
      },
    });
    await expect(
      googleProvider({ apiKey: "k" }).generateStructured(input)
    ).rejects.toMatchObject({ code: "PARSE" });
    mockGenerateContent.mockResolvedValue({
      response: {
        text: () => {
          throw new Error("blocked");
        },
        candidates: [{ finishReason: "SAFETY" }],
      },
    });
    await expect(
      googleProvider({ apiKey: "k" }).generateStructured(input)
    ).rejects.toMatchObject({ code: "PROVIDER" });
  });
});
