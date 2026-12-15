import type { AiProviderInput } from "@construe/engine";
import type { ConstrueFormError } from "@construe/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type OpenAiProviderOptions,
  openaiProvider,
} from "./openai-provider.js";

const mockCreate = vi.fn();

vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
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

function makeCompletion(
  content: string,
  usage?: { prompt_tokens: number; completion_tokens: number }
) {
  return {
    choices: [{ message: { content } }],
    usage,
  };
}

// Retries only apply to transient failures; zero jitter keeps the backoff instant.
const transient = () => Object.assign(new Error("busy"), { status: 429 });
vi.spyOn(Math, "random").mockReturnValue(0);

describe("openaiProvider", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("returns parsed output with correct data and confidence on happy path", async () => {
    mockCreate.mockResolvedValue(makeCompletion(validContent));
    const provider = openaiProvider({
      apiKey: "test-key",
      dangerouslyAllowBrowser: true,
    });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBe(0.9);
    expect((result.data as { model: string }).model).toBe("claim");
    expect(result.usage).toBeUndefined();
  });

  it("includes usage when prompt_tokens and completion_tokens are present", async () => {
    mockCreate.mockResolvedValue(
      makeCompletion(validContent, {
        prompt_tokens: 100,
        completion_tokens: 50,
      })
    );
    const provider = openaiProvider({
      apiKey: "test-key",
      dangerouslyAllowBrowser: true,
    });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeDefined();
    expect(result.usage?.tokensIn).toBe(100);
    expect(result.usage?.tokensOut).toBe(50);
  });

  it("omits usage when token counts are absent", async () => {
    mockCreate.mockResolvedValue(makeCompletion(validContent));
    const provider = openaiProvider({
      apiKey: "test-key",
      dangerouslyAllowBrowser: true,
    });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeUndefined();
  });

  it("throws a wrapped error when the SDK throws", async () => {
    mockCreate.mockRejectedValue(new Error("rate limit exceeded"));
    const provider = openaiProvider({
      apiKey: "test-key",
      dangerouslyAllowBrowser: true,
    });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "OpenAI provider error: rate limit exceeded"
    );
  });

  it("throws on invalid JSON in the response content", async () => {
    mockCreate.mockResolvedValue(makeCompletion("not-valid-json"));
    const provider = openaiProvider({
      apiKey: "test-key",
      dangerouslyAllowBrowser: true,
    });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "OpenAI provider returned invalid JSON"
    );
  });

  describe("retries and timeout", () => {
    it("retries: succeeds on third attempt when create fails twice", async () => {
      mockCreate
        .mockRejectedValueOnce(transient())
        .mockRejectedValueOnce(transient())
        .mockResolvedValueOnce(makeCompletion(validContent));
      const provider = openaiProvider({
        apiKey: "test-key",
        dangerouslyAllowBrowser: true,
        retries: 2,
      });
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
      const provider = openaiProvider({
        apiKey: "test-key",
        dangerouslyAllowBrowser: true,
        timeoutMs: 10,
      });
      await expect(provider.generateStructured(input)).rejects.toThrow(
        "Request timed out"
      );
    });
  });

  describe("hardening", () => {
    it("sends the envelope json_schema and passes the abort signal to the SDK", async () => {
      mockCreate.mockResolvedValue(makeCompletion(validContent));
      const provider = openaiProvider({ apiKey: "k" });
      await provider.generateStructured(input);
      const [body, opts] = mockCreate.mock.calls[0] as [
        { response_format: { type: string } },
        { signal: AbortSignal },
      ];
      expect(body.response_format.type).toBe("json_schema");
      expect(opts.signal).toBeInstanceOf(AbortSignal);
    });

    it("accepts fenced JSON replies", async () => {
      mockCreate.mockResolvedValue(
        makeCompletion(`\`\`\`json\n${validContent}\n\`\`\``)
      );
      const result = await openaiProvider({ apiKey: "k" }).generateStructured(
        input
      );
      expect(result.confidence).toBe(0.9);
    });

    it("does not retry auth errors and keeps the SDK error as cause", async () => {
      const sdkError = Object.assign(
        new Error("401 bad key sk-abcdefghijkl1"),
        {
          status: 401,
        }
      );
      mockCreate.mockRejectedValue(sdkError);
      const err = await openaiProvider({ apiKey: "k", retries: 3 })
        .generateStructured(input)
        .catch((e: unknown) => e as ConstrueFormError);
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(err).toMatchObject({ code: "PROVIDER", cause: sdkError });
      expect((err as Error).message).not.toContain("abcdefghijkl1");
    });

    it("aborts the SDK request on timeout", async () => {
      let signal: AbortSignal | undefined;
      mockCreate.mockImplementation(
        (_b: unknown, o: { signal: AbortSignal }) => {
          signal = o.signal;
          return new Promise(() => undefined);
        }
      );
      const provider = openaiProvider({ apiKey: "k", timeoutMs: 10 });
      await expect(provider.generateStructured(input)).rejects.toMatchObject({
        code: "TIMEOUT",
      });
      expect(signal?.aborted).toBe(true);
    });

    it("aborts mid-flight when the caller aborts", async () => {
      mockCreate.mockReturnValue(new Promise(() => undefined));
      const ctl = new AbortController();
      const p = openaiProvider({ apiKey: "k" }).generateStructured({
        ...input,
        signal: ctl.signal,
      });
      ctl.abort();
      await expect(p).rejects.toMatchObject({ code: "ABORTED" });
    });

    it("rejects over-long prompts with PROMPT_TOO_LONG", async () => {
      await expect(
        openaiProvider({ apiKey: "k", maxPromptLength: 3 }).generateStructured(
          input
        )
      ).rejects.toMatchObject({ code: "PROMPT_TOO_LONG" });
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });
});

describe("openaiProvider output limits and defaults (review fixes)", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("sends max_completion_tokens, default 2048 and overridable", async () => {
    mockCreate.mockResolvedValue(makeCompletion(validContent));
    await openaiProvider({ apiKey: "k" }).generateStructured(input);
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({
      max_completion_tokens: 2048,
    });
    await openaiProvider({
      apiKey: "k",
      maxOutputTokens: 7,
    }).generateStructured(input);
    expect(mockCreate.mock.calls[1]?.[0]).toMatchObject({
      max_completion_tokens: 7,
    });
  });

  it("maps a refusal to PROVIDER and finish_reason length to PARSE, without retry", async () => {
    mockCreate.mockResolvedValue({
      choices: [
        { message: { content: null, refusal: "no" }, finish_reason: "stop" },
      ],
    });
    await expect(
      openaiProvider({ apiKey: "k" }).generateStructured(input)
    ).rejects.toMatchObject({
      code: "PROVIDER",
      message: expect.stringContaining("refused"),
    });
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: "{" }, finish_reason: "length" }],
    });
    await expect(
      openaiProvider({ apiKey: "k" }).generateStructured(input)
    ).rejects.toMatchObject({
      code: "PARSE",
      message: expect.stringContaining("truncated"),
    });
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it("explicit retries: undefined still retries by default", async () => {
    mockCreate
      .mockRejectedValueOnce(transient())
      .mockResolvedValue(makeCompletion(validContent));
    const result = await openaiProvider({
      apiKey: "k",
      retries: undefined as unknown as number, // simulates a caller passing undefined at runtime
    }).generateStructured(input);
    expect(result.confidence).toBe(0.9);
  });

  describe("OpenAI-compatible endpoints", () => {
    const run = async (opts: Partial<Parameters<typeof openaiProvider>[0]>) => {
      mockCreate.mockResolvedValue(makeCompletion(validContent));
      await openaiProvider({ apiKey: "k", ...opts }).generateStructured(input);
      return mockCreate.mock.calls[0]?.[0] as Record<string, unknown>;
    };

    it("passes baseURL, fetch and defaultHeaders to the client", async () => {
      const { default: OpenAI } = await import("openai");
      const ctor = vi.mocked(OpenAI);
      ctor.mockClear();
      const fetchFn = vi.fn() as unknown as typeof globalThis.fetch;
      openaiProvider({
        apiKey: "k",
        baseURL: "http://localhost:1234/v1",
        fetch: fetchFn,
        defaultHeaders: { "x-gw": "v" },
      });
      expect(ctor.mock.calls[0]?.[0]).toMatchObject({
        baseURL: "http://localhost:1234/v1",
        fetch: fetchFn,
        defaultHeaders: { "x-gw": "v" },
      });
    });

    it("sends json_schema and max_completion_tokens by default", async () => {
      const body = await run({});
      expect(body.response_format).toMatchObject({ type: "json_schema" });
      expect(body.max_completion_tokens).toBe(2048);
      expect(body).not.toHaveProperty("max_tokens");
    });

    it("sends no temperature by default", async () => {
      const body = await run({});
      expect(body).not.toHaveProperty("temperature");
    });

    it("sends temperature when set, including 0", async () => {
      expect((await run({ temperature: 0.7 })).temperature).toBe(0.7);
      mockCreate.mockReset();
      expect(await run({ temperature: 0 })).toHaveProperty("temperature", 0);
    });

    it("sends json_object", async () => {
      const body = await run({ structuredOutput: "json_object" });
      expect(body.response_format).toEqual({ type: "json_object" });
    });

    it("sends no response_format for none", async () => {
      const body = await run({ structuredOutput: "none" });
      expect(body).not.toHaveProperty("response_format");
    });

    it("uses max_tokens when configured", async () => {
      const body = await run({
        tokenLimitParam: "max_tokens",
        maxOutputTokens: 99,
      });
      expect(body.max_tokens).toBe(99);
      expect(body).not.toHaveProperty("max_completion_tokens");
    });

    it("redacts the key and defaultHeaders values from errors", async () => {
      mockCreate.mockRejectedValue(new Error("bad sk-live-1 and gw-secret-7"));
      const p = openaiProvider({
        apiKey: "sk-live-1",
        defaultHeaders: { "x-gw": "gw-secret-7" },
      });
      const err = await p.generateStructured(input).catch((e: Error) => e);
      expect((err as Error).message).not.toContain("sk-live-1");
      expect((err as Error).message).not.toContain("gw-secret-7");
    });
  });
});

describe("pricing option", () => {
  it("is accepted by the options type", () => {
    const options: OpenAiProviderOptions = {
      apiKey: "k",
      pricing: { inputPerMTok: 0.2, outputPerMTok: 1.25 },
    };
    expect(openaiProvider(options)).toBeDefined();
  });
});
