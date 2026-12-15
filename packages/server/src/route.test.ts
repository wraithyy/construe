import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { ConstrueFormError } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import { createConstrueFormRoute } from "./route.js";

function makeResolution(): IntentResolution {
  return {
    modelId: "m",
    values: {},
    confidence: 0.9,
    fieldRelevance: {},
    hiddenFields: new Set<string>(),
    requiredFields: new Set<string>(),
    latencyMs: 100,
  };
}

function makeEngine(
  overrides?: Partial<ConstrueFormEngine>
): ConstrueFormEngine {
  return {
    config: { models: [], provider: { generateStructured: vi.fn() } },
    getComponents: vi.fn().mockReturnValue({}),
    getModels: vi.fn().mockReturnValue([]),
    resolveIntent: vi.fn().mockResolvedValue(makeResolution()),
    ...overrides,
  };
}

describe("createConstrueFormRoute", () => {
  it("returns 200 with serialized resolution JSON on success", async () => {
    const engine = makeEngine();
    const handler = createConstrueFormRoute(engine);

    const req = new Request("http://localhost/api/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "I need a car insurance claim" }),
    });

    const res = await handler(req);

    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.modelId).toBe("m");
    expect(json.confidence).toBe(0.9);
    // Sets are serialized as arrays
    expect(Array.isArray(json.hiddenFields)).toBe(true);
    expect(Array.isArray(json.requiredFields)).toBe(true);
    // Changed: resolveIntent now also receives { signal } (cancellation).
    expect(engine.resolveIntent).toHaveBeenCalledWith(
      "I need a car insurance claim",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("returns 400 when body is not valid JSON", async () => {
    const engine = makeEngine();
    const handler = createConstrueFormRoute(engine);

    const req = new Request("http://localhost/api/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json{{{",
    });

    const res = await handler(req);

    expect(res.status).toBe(400);
    const json = (await res.json()) as Record<string, unknown>;
    // Changed: error body is now { error: { code, message } }.
    expect(json.error).toEqual({
      code: "BAD_REQUEST",
      message: "Invalid JSON body",
    });
  });

  it("returns 400 when prompt field is missing", async () => {
    const engine = makeEngine();
    const handler = createConstrueFormRoute(engine);

    const req = new Request("http://localhost/api/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notPrompt: "oops" }),
    });

    const res = await handler(req);

    expect(res.status).toBe(400);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.error).toEqual({
      code: "BAD_REQUEST",
      message: "prompt must be a non-empty string",
    });
  });

  it("returns 500 when engine.resolveIntent throws", async () => {
    const engine = makeEngine({
      resolveIntent: vi.fn().mockRejectedValue(new Error("Provider timeout")),
    });
    const handler = createConstrueFormRoute(engine);

    const req = new Request("http://localhost/api/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "test" }),
    });

    const res = await handler(req);

    expect(res.status).toBe(500);
    const json = (await res.json()) as Record<string, unknown>;
    // Changed: the raw error text must no longer reach the client.
    expect(json.error).toEqual({
      code: "INTERNAL",
      message: "Internal server error",
    });
    expect(JSON.stringify(json)).not.toContain("Provider timeout");
  });
});

function post(body: unknown, init: RequestInit = {}): Request {
  return new Request("http://localhost/api/intent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
}

async function errorOf(
  res: Response
): Promise<{ code: string; message: string }> {
  return ((await res.json()) as { error: { code: string; message: string } })
    .error;
}

describe("error status mapping", () => {
  const table: [ConstrueFormError["code"], number][] = [
    ["PROMPT_TOO_LONG", 413],
    ["TIMEOUT", 504],
    ["PROVIDER", 502],
    ["PARSE", 502],
    ["VALIDATION", 502],
    ["UNKNOWN_MODEL", 502],
    ["CONFIG", 500],
  ];
  it.each(
    table
  )("maps %s to %i with a generic message", async (code, status) => {
    const engine = makeEngine({
      resolveIntent: vi
        .fn()
        .mockRejectedValue(new ConstrueFormError(code, "secret sk-123 detail")),
    });
    const res = await createConstrueFormRoute(engine)(post({ prompt: "x" }));
    expect(res.status).toBe(status);
    const text = JSON.stringify(await res.json());
    expect(text).toContain(code);
    expect(text).not.toContain("sk-123");
  });

  it("maps ABORTED to 499 with no body", async () => {
    const engine = makeEngine({
      resolveIntent: vi
        .fn()
        .mockRejectedValue(new ConstrueFormError("ABORTED", "x")),
    });
    const res = await createConstrueFormRoute(engine)(post({ prompt: "x" }));
    expect(res.status).toBe(499);
    expect(await res.text()).toBe("");
  });
});

describe("request limits", () => {
  const handler = () => createConstrueFormRoute(makeEngine());

  it("rejects non-POST with 405 and Allow", async () => {
    const res = await handler()(
      new Request("http://localhost/api/intent", { method: "GET" })
    );
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
    expect((await errorOf(res)).code).toBe("METHOD_NOT_ALLOWED");
  });

  it("rejects wrong content type with 415", async () => {
    const res = await handler()(
      post({ prompt: "x" }, { headers: { "Content-Type": "text/plain" } })
    );
    expect(res.status).toBe(415);
  });

  it("accepts content type with charset", async () => {
    const res = await handler()(
      post(
        { prompt: "x" },
        { headers: { "Content-Type": "application/json; charset=utf-8" } }
      )
    );
    expect(res.status).toBe(200);
  });

  it("rejects body over the limit via content-length with 413", async () => {
    const res = await createConstrueFormRoute(makeEngine(), {
      maxBodyBytes: 20,
    })(post({ prompt: "a".repeat(100) }));
    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("stops reading a stream that exceeds the limit", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(10));
      },
    });
    const req = new Request("http://localhost/api/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    const res = await createConstrueFormRoute(makeEngine(), {
      maxBodyBytes: 25,
    })(req);
    expect(res.status).toBe(413);
    expect(pulled).toBeLessThan(10);
  });

  it("rejects prompt over default 2000 chars with 413 PROMPT_TOO_LONG", async () => {
    const res = await handler()(post({ prompt: "a".repeat(2001) }));
    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe("PROMPT_TOO_LONG");
  });

  it("honours a custom maxPromptLength", async () => {
    const res = await createConstrueFormRoute(makeEngine(), {
      maxPromptLength: 5,
    })(post({ prompt: "abcdef" }));
    expect(res.status).toBe(413);
  });

  it("rejects empty and whitespace prompts with 400", async () => {
    for (const prompt of ["", "   \n"]) {
      const res = await handler()(post({ prompt }));
      expect(res.status).toBe(400);
    }
  });

  it("rejects non-object bodies with 400", async () => {
    expect((await handler()(post("[1]"))).status).toBe(400);
    expect((await handler()(post("null"))).status).toBe(400);
  });
});

describe("context", () => {
  it("ignores client context by default", async () => {
    const engine = makeEngine();
    await createConstrueFormRoute(engine)(
      post({ prompt: "x", context: { role: "admin" } })
    );
    const options = vi.mocked(engine.resolveIntent).mock.calls[0]?.[1];
    expect(options).not.toHaveProperty("context");
  });

  it("forwards context when allowClientContext is on", async () => {
    const engine = makeEngine();
    await createConstrueFormRoute(engine, { allowClientContext: true })(
      post({ prompt: "x", context: { locale: "cs" } })
    );
    expect(vi.mocked(engine.resolveIntent).mock.calls[0]?.[1]).toMatchObject({
      context: { locale: "cs" },
    });
  });

  it("rejects oversized or non-object context", async () => {
    const h = createConstrueFormRoute(makeEngine(), {
      allowClientContext: true,
      maxContextBytes: 10,
    });
    expect(
      (await h(post({ prompt: "x", context: { a: "b".repeat(50) } }))).status
    ).toBe(413);
    expect((await h(post({ prompt: "x", context: "str" }))).status).toBe(400);
  });
});

describe("signal, headers, hooks", () => {
  it("forwards request.signal to the engine", async () => {
    const engine = makeEngine();
    const controller = new AbortController();
    await createConstrueFormRoute(engine)(
      post({ prompt: "x" }, { signal: controller.signal })
    );
    const options = vi.mocked(engine.resolveIntent).mock.calls[0]?.[1];
    controller.abort();
    expect(options?.signal?.aborted).toBe(true);
  });

  it("sets no-store and nosniff on success and error responses", async () => {
    const h = createConstrueFormRoute(makeEngine());
    for (const res of [await h(post({ prompt: "x" })), await h(post("{"))]) {
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  it("calls onError with the real error and request, and survives a throwing hook", async () => {
    const boom = new Error("db password leaked");
    const onError = vi.fn(() => {
      throw new Error("logger down");
    });
    const res = await createConstrueFormRoute(
      makeEngine({ resolveIntent: vi.fn().mockRejectedValue(boom) }),
      { onError }
    )(post({ prompt: "x" }));
    expect(res.status).toBe(500);
    expect(onError).toHaveBeenCalledWith(boom, expect.any(Request));
    expect(JSON.stringify(await res.json())).not.toContain("leaked");
  });
});

describe("authorize", () => {
  it("returns 401 and skips the engine when authorize returns false", async () => {
    const engine = makeEngine();
    const res = await createConstrueFormRoute(engine, {
      authorize: () => false,
    })(post({ prompt: "x" }));
    expect(res.status).toBe(401);
    expect(engine.resolveIntent).not.toHaveBeenCalled();
  });

  it("returns the Response from authorize as-is (e.g. 429)", async () => {
    const engine = makeEngine();
    const res = await createConstrueFormRoute(engine, {
      authorize: async () => new Response("slow down", { status: 429 }),
    })(post({ prompt: "x" }));
    expect(res.status).toBe(429);
    expect(engine.resolveIntent).not.toHaveBeenCalled();
  });

  it("continues when authorize resolves true", async () => {
    const res = await createConstrueFormRoute(makeEngine(), {
      authorize: async () => true,
    })(post({ prompt: "x" }));
    expect(res.status).toBe(200);
  });

  it("fails closed with 500 when authorize throws", async () => {
    const engine = makeEngine();
    const res = await createConstrueFormRoute(engine, {
      authorize: () => {
        throw new Error("jwks down");
      },
    })(post({ prompt: "x" }));
    expect(res.status).toBe(500);
    expect(engine.resolveIntent).not.toHaveBeenCalled();
  });
});
