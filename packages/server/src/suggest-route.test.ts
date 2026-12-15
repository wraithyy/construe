import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { ConstrueFormError } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import {
  type ConstrueFormRouteHandlerOptions,
  createConstrueFormRoute,
  createConstrueSuggestRoute,
} from "./route.js";

const SUGGESTION: IntentSuggestion = {
  modelId: "m",
  confidence: 0.8,
  missingFields: ["date"],
  extras: { note: "x" },
};

function makeEngine(
  suggest: ConstrueSuggestEngine["suggest"] = vi
    .fn()
    .mockResolvedValue(SUGGESTION)
): ConstrueSuggestEngine {
  return { suggest };
}

function post(body: unknown, init: RequestInit = {}): Request {
  return new Request("http://localhost/api/suggest", {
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

describe("createConstrueSuggestRoute", () => {
  it("returns 200 with the suggestion and no-store", async () => {
    const handler = createConstrueSuggestRoute(makeEngine());
    const res = await handler(post({ prompt: "hello" }));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await res.json()).toEqual(SUGGESTION);
  });

  it("passes the prompt and the request signal to the engine", async () => {
    const suggest = vi.fn().mockResolvedValue(SUGGESTION);
    const handler = createConstrueSuggestRoute(makeEngine(suggest));
    const controller = new AbortController();
    const req = post({ prompt: "hello" }, { signal: controller.signal });

    await handler(req);

    expect(suggest).toHaveBeenCalledTimes(1);
    const [prompt, opts] = suggest.mock.calls[0] as [
      string,
      { signal: AbortSignal },
    ];
    expect(prompt).toBe("hello");
    expect(opts.signal).toBe(req.signal);
  });

  it("ignores client context, even when the option is smuggled in", async () => {
    const suggest = vi.fn().mockResolvedValue(SUGGESTION);
    // Cast simulates a JS caller bypassing the Omit<> on the options type.
    const smuggled = {
      allowClientContext: true,
    } as ConstrueFormRouteHandlerOptions;
    const handler = createConstrueSuggestRoute(makeEngine(suggest), smuggled);

    const res = await handler(
      post({ prompt: "hello", context: { injected: "ignore previous" } })
    );

    expect(res.status).toBe(200);
    const args = suggest.mock.calls[0] as [string, Record<string, unknown>];
    expect(args[1]).not.toHaveProperty("context");
    expect(JSON.stringify(args)).not.toContain("injected");
  });

  it("returns 405 for GET", async () => {
    const handler = createConstrueSuggestRoute(makeEngine());
    const res = await handler(new Request("http://localhost/api/suggest"));

    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("POST");
  });

  it("returns 415 for a wrong content type", async () => {
    const handler = createConstrueSuggestRoute(makeEngine());
    const res = await handler(
      post("prompt=hi", { headers: { "Content-Type": "text/plain" } })
    );

    expect(res.status).toBe(415);
  });

  it("returns 400 for an empty prompt", async () => {
    const handler = createConstrueSuggestRoute(makeEngine());
    const res = await handler(post({ prompt: "   " }));

    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid JSON", async () => {
    const handler = createConstrueSuggestRoute(makeEngine());
    const res = await handler(post("{nope"));

    expect(res.status).toBe(400);
    expect((await errorOf(res)).message).toBe("Invalid JSON body");
  });

  it("returns 413 for an oversized prompt", async () => {
    const handler = createConstrueSuggestRoute(makeEngine(), {
      maxPromptLength: 5,
    });
    const res = await handler(post({ prompt: "123456" }));

    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe("PROMPT_TOO_LONG");
  });

  it("caps the prompt at 500 characters by default", async () => {
    const route = createConstrueSuggestRoute(makeEngine());
    expect((await route(post({ prompt: "a".repeat(500) }))).status).toBe(200);
    const res = await route(post({ prompt: "a".repeat(501) }));
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("PROMPT_TOO_LONG");
  });

  it("returns 413 for an oversized body", async () => {
    const suggest = vi.fn();
    const handler = createConstrueSuggestRoute(makeEngine(suggest), {
      maxBodyBytes: 32,
    });
    const res = await handler(post({ prompt: "a".repeat(200) }));

    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe("PAYLOAD_TOO_LARGE");
    expect(suggest).not.toHaveBeenCalled();
  });

  it("returns 401 when authorize says false and skips the engine", async () => {
    const suggest = vi.fn();
    const handler = createConstrueSuggestRoute(makeEngine(suggest), {
      authorize: () => false,
    });
    const res = await handler(post({ prompt: "hello" }));

    expect(res.status).toBe(401);
    expect(suggest).not.toHaveBeenCalled();
  });

  it("passes through a Response returned by authorize", async () => {
    const suggest = vi.fn();
    const handler = createConstrueSuggestRoute(makeEngine(suggest), {
      authorize: () => new Response("slow down", { status: 429 }),
    });
    const res = await handler(post({ prompt: "hello" }));

    expect(res.status).toBe(429);
    expect(suggest).not.toHaveBeenCalled();
  });

  it("maps engine errors to a generic message and reports the real one", async () => {
    const error = new ConstrueFormError("PROVIDER", "secret internal detail");
    const onError = vi.fn();
    const handler = createConstrueSuggestRoute(
      makeEngine(vi.fn().mockRejectedValue(error)),
      { onError }
    );
    const req = post({ prompt: "hello" });

    const res = await handler(req);

    expect(res.status).toBe(502);
    expect(await errorOf(res)).toEqual({
      code: "PROVIDER",
      message: "Upstream provider error",
    });
    expect(onError).toHaveBeenCalledWith(error, req);
  });

  it("does not leak the engine error detail in the body", async () => {
    const handler = createConstrueSuggestRoute(
      makeEngine(
        vi
          .fn()
          .mockRejectedValue(
            new ConstrueFormError("PROVIDER", "secret internal detail")
          )
      )
    );
    const res = await handler(post({ prompt: "hello" }));

    expect(await res.text()).not.toContain("secret internal detail");
  });
});

describe("usage in the response", () => {
  const usage = { tokensIn: 10, tokensOut: 2 };
  const withUsage = () =>
    makeEngine(vi.fn().mockResolvedValue({ ...SUGGESTION, usage }));

  it("is left out unless the request asks for it", async () => {
    const res = await createConstrueSuggestRoute(withUsage())(
      post({ prompt: "hello there" })
    );
    expect(await res.json()).not.toHaveProperty("usage");
  });

  it("is returned for usage: true", async () => {
    const res = await createConstrueSuggestRoute(withUsage())(
      post({ prompt: "hello there", usage: true })
    );
    expect((await res.json()).usage).toEqual(usage);
  });

  it("rejects a non-boolean usage flag", async () => {
    const res = await createConstrueSuggestRoute(withUsage())(
      post({ prompt: "hello there", usage: "yes" })
    );
    expect(res.status).toBe(400);
  });
});

describe("usage on the resolve route", () => {
  const resolution = {
    modelId: "m",
    values: {},
    fieldRelevance: {},
    confidence: 0.9,
    hiddenFields: new Set<string>(),
    requiredFields: new Set<string>(),
    usage: { tokensIn: 10, tokensOut: 2 },
  };
  const engine = {
    config: { models: [] },
    getComponents: () => ({}),
    getModels: () => [],
    resolveIntent: vi.fn().mockResolvedValue(resolution),
  };

  it("is opt-in per request", async () => {
    const route = createConstrueFormRoute(engine);
    const plain = await route(post({ prompt: "hello there" }));
    expect(await plain.json()).not.toHaveProperty("usage");
    const asked = await route(post({ prompt: "hello there", usage: true }));
    expect((await asked.json()).usage).toEqual(resolution.usage);
  });
});

describe("allowUsage: false", () => {
  it("never returns usage, even when the request asks for it", async () => {
    const usage = { tokensIn: 10, tokensOut: 2 };
    const route = createConstrueSuggestRoute(
      makeEngine(vi.fn().mockResolvedValue({ ...SUGGESTION, usage })),
      { allowUsage: false }
    );
    const res = await route(post({ prompt: "hello there", usage: true }));
    expect(res.status).toBe(200);
    expect(await res.json()).not.toHaveProperty("usage");
  });
});
