import { ConstrueFormError } from "@construe/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClientConstrueForm } from "./create-client-construe-form.js";
import { createClientConstrueSuggest } from "./create-client-construe-suggest.js";

const VALID = {
  confidence: 0.8,
  missingFields: ["email"],
  modelId: "contactForm",
};

function okFetch(payload: unknown) {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: "OK",
    json: vi.fn().mockResolvedValue(payload),
  });
}

function asFetch(mock: ReturnType<typeof vi.fn>): typeof fetch {
  // vi.fn mocks are structurally compatible at runtime only.
  return mock as unknown as typeof fetch;
}

async function errorOf(promise: Promise<unknown>): Promise<ConstrueFormError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ConstrueFormError) {
      return error;
    }
    throw error;
  }
  throw new Error("Expected promise to reject");
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createClientConstrueSuggest", () => {
  it("POSTs { prompt } as JSON and returns the suggestion", async () => {
    const fetchMock = okFetch({
      ...VALID,
      extras: { note: "x" },
      latencyMs: 12,
    });
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });

    const result = await engine.suggest("hello");

    expect(result).toEqual({
      ...VALID,
      extras: { note: "x" },
      latencyMs: 12,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/suggest");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json"
    );
    expect(JSON.parse(init.body as string)).toEqual({ prompt: "hello" });
  });

  it("forwards static and async headers and credentials", async () => {
    const fetchMock = okFetch(VALID);
    const engine = createClientConstrueSuggest({
      credentials: "include",
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
      headers: async () => ({ "X-CSRF-Token": "abc" }),
    });

    await engine.suggest("hi");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["X-CSRF-Token"]).toBe(
      "abc"
    );
    expect(init.credentials).toBe("include");

    const staticFetch = okFetch(VALID);
    await createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(staticFetch),
      headers: { "X-A": "1" },
    }).suggest("hi");
    const [, staticInit] = staticFetch.mock.calls[0] as [string, RequestInit];
    expect((staticInit.headers as Record<string, string>)["X-A"]).toBe("1");
  });

  it.each([
    ["missing modelId", { confidence: 1, missingFields: [] }],
    ["numeric missingFields entry", { ...VALID, missingFields: [1] }],
    ["non-string extras value", { ...VALID, extras: { a: 1 } }],
    ["non-numeric confidence", { ...VALID, confidence: "high" }],
    ["non-numeric latencyMs", { ...VALID, latencyMs: "fast" }],
    ["null payload", null],
  ])("throws PARSE for %s", async (_name, payload) => {
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(okFetch(payload)),
    });

    const error = await errorOf(engine.suggest("x"));

    expect(error.code).toBe("PARSE");
    expect(error.message).toBe("Server returned an invalid response");
  });

  it("does not leak unknown server keys", async () => {
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(okFetch({ ...VALID, secret: "nope", usage: undefined })),
    });

    const result = await engine.suggest("x");

    expect(result).toEqual(VALID);
    expect("secret" in result).toBe(false);
  });

  it("maps a server error body to its code", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 413,
      statusText: "Too Large",
      json: vi.fn().mockResolvedValue({
        error: { code: "PROMPT_TOO_LONG", message: "Prompt too long" },
      }),
    });
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });

    const error = await errorOf(engine.suggest("x"));

    expect(error.code).toBe("PROMPT_TOO_LONG");
    expect(error.message).toBe("Prompt too long");
  });

  it("maps a non-ok response without JSON to PROVIDER", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      statusText: "Bad Gateway",
      json: vi.fn().mockRejectedValue(new SyntaxError("not json")),
    });
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });

    const error = await errorOf(engine.suggest("x"));

    expect(error.code).toBe("PROVIDER");
  });

  it("throws TIMEOUT when the server is too slow", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError"))
          );
        })
    );
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
      timeoutMs: 50,
    });

    const pending = errorOf(engine.suggest("x"));
    await vi.advanceTimersByTimeAsync(50);

    expect((await pending).code).toBe("TIMEOUT");
  });

  it("uses a 10s default timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError"))
          );
        })
    );
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });

    const pending = errorOf(engine.suggest("x"));
    await vi.advanceTimersByTimeAsync(9999);
    await vi.advanceTimersByTimeAsync(1);

    expect((await pending).code).toBe("TIMEOUT");
  });

  it("throws ABORTED when the caller aborts mid-flight", async () => {
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError"))
          );
        })
    );
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });
    const controller = new AbortController();

    const pending = errorOf(engine.suggest("x", { signal: controller.signal }));
    controller.abort();

    expect((await pending).code).toBe("ABORTED");
  });

  it("throws ABORTED without calling fetch when already aborted", async () => {
    const fetchMock = okFetch(VALID);
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });
    const controller = new AbortController();
    controller.abort();

    const error = await errorOf(
      engine.suggest("x", { signal: controller.signal })
    );

    expect(error.code).toBe("ABORTED");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("usage option", () => {
  it("asks for usage and returns it", async () => {
    const usage = { tokensIn: 10, tokensOut: 2 };
    const fetchMock = okFetch({ ...VALID, usage });
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
      usage: true,
    });
    expect((await engine.suggest("hello there")).usage).toEqual(usage);
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({
      prompt: "hello there",
      usage: true,
    });
  });

  it("does not send the flag by default", async () => {
    const fetchMock = okFetch(VALID);
    const engine = createClientConstrueSuggest({
      endpoint: "/api/suggest",
      fetch: asFetch(fetchMock),
    });
    await engine.suggest("hello there");
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({
      prompt: "hello there",
    });
  });
});

describe("usage option on the form client", () => {
  it("is accepted by the options type and sent in the body", async () => {
    const fetchMock = okFetch({
      modelId: "m",
      confidence: 0.9,
      values: {},
      fieldRelevance: {},
      hiddenFields: [],
      requiredFields: [],
      usage: { tokensIn: 1, tokensOut: 1 },
    });
    const engine = createClientConstrueForm({
      endpoint: "/api/intent",
      fetch: asFetch(fetchMock),
      models: [],
      usage: true,
    });
    const resolution = await engine.resolveIntent("hello there");
    expect(resolution.usage).toEqual({ tokensIn: 1, tokensOut: 1 });
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({
      prompt: "hello there",
      usage: true,
    });
  });
});
