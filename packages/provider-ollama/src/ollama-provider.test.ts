import type { AiProviderInput } from "@construe/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ollamaProvider } from "./ollama-provider.js";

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
  confidence: 0.88,
});

function makeOkResponse(body: string, status = 200): Response {
  return new Response(
    JSON.stringify({ message: { content: body }, role: "assistant" }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

function makeOkResponseWithTokens(
  body: string,
  promptEvalCount: number,
  evalCount: number
): Response {
  return new Response(
    JSON.stringify({
      message: { content: body },
      role: "assistant",
      prompt_eval_count: promptEvalCount,
      eval_count: evalCount,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

// Retries only apply to transient failures; zero jitter keeps the backoff instant.
const transient = () => Object.assign(new Error("busy"), { status: 429 });
vi.spyOn(Math, "random").mockReturnValue(0);

describe("ollamaProvider", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns parsed output with correct data and confidence on happy path", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOkResponse(validContent));
    const provider = ollamaProvider({ model: "llama3" });
    const result = await provider.generateStructured(input);
    expect(result.confidence).toBe(0.88);
    expect((result.data as { model: string }).model).toBe("claim");
    expect(result.usage).toBeUndefined();
  });

  it("includes usage when prompt_eval_count and eval_count are present", async () => {
    vi.mocked(fetch).mockResolvedValue(
      makeOkResponseWithTokens(validContent, 42, 18)
    );
    const provider = ollamaProvider({ model: "llama3" });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeDefined();
    expect(result.usage?.tokensIn).toBe(42);
    expect(result.usage?.tokensOut).toBe(18);
  });

  it("omits usage when token counts are absent", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOkResponse(validContent));
    const provider = ollamaProvider({ model: "llama3" });
    const result = await provider.generateStructured(input);
    expect(result.usage).toBeUndefined();
  });

  it("throws with HTTP status message on non-ok response", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 500 }));
    const provider = ollamaProvider({ model: "llama3" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Ollama provider error: HTTP 500"
    );
  });

  it("throws on network error when fetch rejects", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("ECONNREFUSED"));
    const provider = ollamaProvider({ model: "llama3" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Ollama provider error: ECONNREFUSED"
    );
  });

  it("throws on invalid JSON in content", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOkResponse("not-valid-json"));
    const provider = ollamaProvider({ model: "llama3" });
    await expect(provider.generateStructured(input)).rejects.toThrow(
      "Ollama provider returned invalid JSON"
    );
  });

  it("uses the provided baseUrl instead of the default", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOkResponse(validContent));
    const provider = ollamaProvider({
      model: "llama3",
      baseUrl: "http://custom:9999",
    });
    await provider.generateStructured(input);
    const [url] = vi.mocked(fetch).mock.calls[0] as [string, ...unknown[]];
    expect(url).toBe("http://custom:9999/api/chat");
  });

  describe("retries and timeout", () => {
    it("retries: succeeds on third attempt when fetch fails twice", async () => {
      vi.mocked(fetch)
        .mockRejectedValueOnce(transient())
        .mockRejectedValueOnce(transient())
        .mockResolvedValueOnce(makeOkResponse(validContent));
      const provider = ollamaProvider({ model: "llama3", retries: 2 });
      const result = await provider.generateStructured(input);
      expect(result.confidence).toBe(0.88);
      expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
    });

    it("timeout: rejects with 'Request timed out' when fetch never resolves", async () => {
      vi.mocked(fetch).mockReturnValue(
        new Promise(() => {
          /* never resolves */
        })
      );
      const provider = ollamaProvider({ model: "llama3", timeoutMs: 10 });
      await expect(provider.generateStructured(input)).rejects.toThrow(
        "Request timed out"
      );
    });
  });

  describe("hardening", () => {
    it("sends the envelope schema as format and an abort signal", async () => {
      vi.mocked(fetch).mockResolvedValue(makeOkResponse(validContent));
      await ollamaProvider({ model: "llama3" }).generateStructured(input);
      const [, init] = vi.mocked(fetch).mock.calls[0] as [
        string,
        { body: string; signal: AbortSignal },
      ];
      expect(JSON.parse(init.body).format.type).toBe("object");
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it("retries 503 but not 404", async () => {
      vi.mocked(fetch)
        .mockResolvedValueOnce(new Response("", { status: 503 }))
        .mockResolvedValueOnce(makeOkResponse(validContent));
      await ollamaProvider({ model: "m", retries: 1 }).generateStructured(
        input
      );
      expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);

      vi.mocked(fetch).mockReset();
      vi.mocked(fetch).mockResolvedValue(new Response("", { status: 404 }));
      await expect(
        ollamaProvider({ model: "m", retries: 2 }).generateStructured(input)
      ).rejects.toThrow("Ollama provider error: HTTP 404");
      expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    });

    it("timeout aborts the fetch", async () => {
      let signal: AbortSignal | undefined;
      vi.mocked(fetch).mockImplementation((_u, init) => {
        signal = init?.signal ?? undefined;
        return new Promise(() => undefined);
      });
      await expect(
        ollamaProvider({ model: "m", timeoutMs: 10 }).generateStructured(input)
      ).rejects.toMatchObject({ code: "TIMEOUT" });
      expect(signal?.aborted).toBe(true);
    });
  });
});

describe("ollamaProvider output limits (review fixes)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends options.num_predict, default 2048", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(makeOkResponse(validContent))
    );
    await ollamaProvider({ model: "m" }).generateStructured(input);
    await ollamaProvider({ model: "m", maxOutputTokens: 3 }).generateStructured(
      input
    );
    const sent = vi
      .mocked(fetch)
      .mock.calls.map(
        (c) =>
          JSON.parse(String((c[1] as RequestInit).body)).options.num_predict
      );
    expect(sent).toEqual([2048, 3]);
  });

  it("maps done_reason length to PARSE", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({ message: { content: "{" }, done_reason: "length" }),
        { status: 200 }
      )
    );
    await expect(
      ollamaProvider({ model: "m" }).generateStructured(input)
    ).rejects.toMatchObject({ code: "PARSE" });
  });
});
