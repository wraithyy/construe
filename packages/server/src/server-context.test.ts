import type { ConstrueFormEngine } from "@construe/engine";
import { ConstrueFormError } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import {
  type ConstrueFormRouteHandlerOptions,
  createConstrueFormRoute,
  createConstrueQueryRoute,
  type QueryResolverLike,
} from "./route.js";

const RESOLUTION = {
  modelId: "m",
  values: {},
  fieldRelevance: {},
  confidence: 0.9,
  hiddenFields: new Set<string>(),
  requiredFields: new Set<string>(),
  latencyMs: 1,
};

function makeEngine(): {
  engine: ConstrueFormEngine;
  resolveIntent: ReturnType<typeof vi.fn>;
} {
  const resolveIntent = vi.fn().mockResolvedValue(RESOLUTION);
  // Only resolveIntent is used by the route.
  const engine = { resolveIntent } as unknown as ConstrueFormEngine;
  return { engine, resolveIntent };
}

function post(body: unknown): Request {
  return new Request("http://localhost/api/intent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("createConstrueFormRoute server context option", () => {
  it("passes the callback result as serverContext, apart from client context", async () => {
    const { engine, resolveIntent } = makeEngine();
    const context = vi.fn().mockResolvedValue({ tier: "gold" });
    const handler = createConstrueFormRoute(engine, {
      allowClientContext: true,
      context,
    });
    const req = post({ prompt: "hi", context: { locale: "cs" } });

    const res = await handler(req);

    expect(res.status).toBe(200);
    expect(context).toHaveBeenCalledWith(req);
    expect(resolveIntent.mock.calls[0]?.[1]).toMatchObject({
      context: { locale: "cs" },
      serverContext: { tier: "gold" },
    });
  });

  it("accepts a synchronous callback and sends no client context by default", async () => {
    const { engine, resolveIntent } = makeEngine();
    const handler = createConstrueFormRoute(engine, {
      context: () => ({ tier: "gold" }),
    });
    await handler(post({ prompt: "hi", context: { locale: "cs" } }));
    const options = resolveIntent.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(options.serverContext).toEqual({ tier: "gold" });
    expect("context" in options).toBe(false);
  });

  it("does not call the callback for a rejected request", async () => {
    const { engine } = makeEngine();
    const context = vi.fn().mockReturnValue({});
    const handler = createConstrueFormRoute(engine, { context });
    const res = await handler(post({ prompt: "" }));
    expect(res.status).toBe(400);
    expect(context).not.toHaveBeenCalled();
  });

  it("answers 500 INTERNAL and reports when the callback throws", async () => {
    const { engine, resolveIntent } = makeEngine();
    const onError = vi.fn();
    const secret = new ConstrueFormError("PROVIDER", "db password hunter2");
    const handler = createConstrueFormRoute(engine, {
      context: () => {
        throw secret;
      },
      onError,
    });

    const res = await handler(post({ prompt: "hi" }));
    const body = (await res.json()) as {
      error: { code: string; message: string };
    };

    expect(res.status).toBe(500);
    expect(body.error).toEqual({
      code: "INTERNAL",
      message: "Internal server error",
    });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(resolveIntent).not.toHaveBeenCalled();
  });

  it("is not sent when the option is absent", async () => {
    const { engine, resolveIntent } = makeEngine();
    await createConstrueFormRoute(engine)(post({ prompt: "hi" }));
    const options = resolveIntent.mock.calls[0]?.[1] as Record<string, unknown>;
    expect("serverContext" in options).toBe(false);
  });
});

describe("createConstrueQueryRoute", () => {
  const RESULT = {
    modelId: "orders",
    spec: { filters: [], confidence: 0.8 },
    usage: { tokensIn: 1, tokensOut: 2 },
  };

  function makeResolver(): {
    resolve: ReturnType<typeof vi.fn>;
    resolver: QueryResolverLike;
  } {
    const resolve = vi.fn().mockResolvedValue(RESULT);
    return { resolve, resolver: { resolve } };
  }

  it("returns the resolution without usage unless asked", async () => {
    const { resolver } = makeResolver();
    const handler = createConstrueQueryRoute(resolver);

    const plain = await handler(post({ prompt: "big orders" }));
    expect(plain.status).toBe(200);
    expect(plain.headers.get("Cache-Control")).toBe("no-store");
    expect(await plain.json()).toEqual({
      modelId: "orders",
      spec: RESULT.spec,
    });

    const withUsage = await handler(post({ prompt: "x", usage: true }));
    expect(await withUsage.json()).toEqual(RESULT);
  });

  it("passes the prompt and the request signal", async () => {
    const { resolve, resolver } = makeResolver();
    const controller = new AbortController();
    const req = new Request("http://localhost/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "big orders" }),
      signal: controller.signal,
    });
    await createConstrueQueryRoute(resolver)(req);
    expect(resolve.mock.calls[0]?.[0]).toBe("big orders");
    expect(resolve.mock.calls[0]?.[1]?.signal).toBe(req.signal);
  });

  it("forwards client context only when allowed", async () => {
    const { resolve, resolver } = makeResolver();
    const body = { prompt: "x", context: { a: 1 } };

    await createConstrueQueryRoute(resolver)(post(body));
    expect(resolve.mock.calls[0]?.[1]?.context).toBeUndefined();

    await createConstrueQueryRoute(resolver, { allowClientContext: true })(
      post(body)
    );
    expect(resolve.mock.calls[1]?.[1]?.context).toEqual({ a: 1 });
  });

  it("shares method, auth and error mapping with the other routes", async () => {
    const resolve = vi
      .fn()
      .mockRejectedValue(new ConstrueFormError("PROVIDER", "secret detail"));
    const options: ConstrueFormRouteHandlerOptions = {
      authorize: (r) => r.headers.has("x-ok"),
    };
    const handler = createConstrueQueryRoute({ resolve }, options);

    const get = await handler(
      new Request("http://localhost/q", { method: "GET" })
    );
    expect(get.status).toBe(405);

    expect((await handler(post({ prompt: "x" }))).status).toBe(401);

    const failing = await handler(
      new Request("http://localhost/q", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-ok": "1" },
        body: JSON.stringify({ prompt: "x" }),
      })
    );
    expect(failing.status).toBe(502);
    expect(JSON.stringify(await failing.json())).not.toContain("secret");
  });
});
