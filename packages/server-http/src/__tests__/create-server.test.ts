import { connect } from "node:net";
import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConstrueFormServer } from "../create-server.js";
import { createServer } from "../create-server.js";

function makeResolution(): IntentResolution {
  return {
    modelId: "testModel",
    values: { name: "Alice" },
    confidence: 0.95,
    fieldRelevance: { name: 1 },
    hiddenFields: new Set<string>(),
    requiredFields: new Set<string>(),
    latencyMs: 50,
  };
}

function makeEngine(
  overrides?: Partial<ConstrueFormEngine>
): ConstrueFormEngine {
  return {
    config: { models: [], provider: { generateStructured: vi.fn() } },
    getComponents: vi.fn().mockReturnValue({}),
    getModels: vi.fn().mockReturnValue([
      {
        id: "testModel",
        label: "Test",
        description: "",
        useCases: [],
        fields: [],
        rules: [],
      },
    ]),
    resolveIntent: vi.fn().mockResolvedValue(makeResolution()),
    ...overrides,
  };
}

describe("createServer integration", () => {
  let server: ConstrueFormServer;

  afterEach(async () => {
    if (server) {
      await server.close();
    }
  });

  it("GET /health returns 200 with only status ok", async () => {
    const engine = makeEngine();
    server = createServer({ engine, port: 0 });
    await server.listen();

    const res = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    // Changed: health no longer discloses model ids or uptime.
    expect(json).toEqual({ status: "ok" });
  });

  it("POST /api/intent with valid auth returns resolved intent", async () => {
    const engine = makeEngine();
    server = createServer({
      engine,
      port: 0,
      auth: { type: "bearer", token: "mytoken" },
    });
    await server.listen();

    const res = await fetch(`http://127.0.0.1:${server.port}/api/intent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer mytoken",
      },
      body: JSON.stringify({ prompt: "test intent" }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.modelId).toBe("testModel");
    expect(json.confidence).toBe(0.95);
    expect(Array.isArray(json.hiddenFields)).toBe(true);
    expect(Array.isArray(json.requiredFields)).toBe(true);
  });

  it("POST /api/intent without auth token returns 401", async () => {
    const engine = makeEngine();
    server = createServer({
      engine,
      port: 0,
      auth: { type: "bearer", token: "mytoken" },
    });
    await server.listen();

    const res = await fetch(`http://127.0.0.1:${server.port}/api/intent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "test" }),
    });
    expect(res.status).toBe(401);
    const json = (await res.json()) as Record<string, unknown>;
    // Changed: error body is { error: { code, message } } everywhere.
    expect(json.error).toEqual({
      code: "UNAUTHORIZED",
      message: "Unauthorized",
    });
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
  });

  it("OPTIONS /api/intent returns 204 with CORS headers", async () => {
    const engine = makeEngine();
    server = createServer({
      engine,
      port: 0,
      cors: { origin: ["https://example.com"] },
    });
    await server.listen();

    const res = await fetch(`http://127.0.0.1:${server.port}/api/intent`, {
      method: "OPTIONS",
      headers: { Origin: "https://example.com" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://example.com"
    );
  });

  it("unknown path returns 404", async () => {
    const engine = makeEngine();
    server = createServer({ engine, port: 0 });
    await server.listen();

    const res = await fetch(`http://127.0.0.1:${server.port}/unknown/path`);
    expect(res.status).toBe(404);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.error).toEqual({ code: "NOT_FOUND", message: "Not found" });
  });

  const url = () => `http://127.0.0.1:${server.port}/api/intent`;
  const jsonHeaders = { "Content-Type": "application/json" };

  it("returns 413 for a body over the limit without calling the engine", async () => {
    const engine = makeEngine();
    server = createServer({ engine, route: { maxBodyBytes: 64 } });
    await server.listen();
    const res = await fetch(url(), {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ prompt: "a".repeat(500) }),
    });
    expect(res.status).toBe(413);
    expect(engine.resolveIntent).not.toHaveBeenCalled();
  });

  it("returns 405 for GET on the intent path and 415 for wrong content type", async () => {
    server = createServer({ engine: makeEngine() });
    await server.listen();
    expect((await fetch(url())).status).toBe(405);
    const res = await fetch(url(), {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "x",
    });
    expect(res.status).toBe(415);
  });

  it("does not leak engine error text or stack and reports it via onError", async () => {
    const boom = new Error("sk-live-123 provider exploded");
    const onError = vi.fn();
    server = createServer({
      engine: makeEngine({ resolveIntent: vi.fn().mockRejectedValue(boom) }),
      onError,
    });
    await server.listen();
    const res = await fetch(url(), {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ prompt: "x" }),
    });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("sk-live");
    expect(text).not.toContain("at ");
    expect(onError).toHaveBeenCalledWith(boom);
  });

  it("returns 400 for a malformed Host header instead of crashing", async () => {
    server = createServer({ engine: makeEngine() });
    await server.listen();
    const status = await new Promise<number>((resolve, reject) => {
      const sock = connect(server.port, "127.0.0.1", () => {
        sock.write("GET /health HTTP/1.1\r\nHost: bad host/\\\r\n\r\n");
      });
      sock.on("data", (d) => {
        resolve(Number(d.toString().split(" ")[1]));
        sock.destroy();
      });
      sock.on("error", reject);
    });
    expect(status).toBe(400);
  });

  it("aborts the engine signal when the client disconnects", async () => {
    let seen: AbortSignal | undefined;
    const resolveIntent = vi.fn(
      (_p: string, o?: { signal?: AbortSignal }) =>
        new Promise<IntentResolution>(() => {
          seen = o?.signal;
        })
    );
    server = createServer({
      engine: makeEngine({
        resolveIntent:
          resolveIntent as unknown as ConstrueFormEngine["resolveIntent"],
      }),
    });
    await server.listen();
    const ac = new AbortController();
    fetch(url(), {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ prompt: "x" }),
      signal: ac.signal,
    }).catch(() => undefined);
    await vi.waitFor(() => expect(seen).toBeDefined());
    ac.abort();
    await vi.waitFor(() => expect(seen?.aborted).toBe(true));
  });

  it("binds to loopback by default", async () => {
    server = createServer({ engine: makeEngine() });
    await server.listen();
    const res = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(res.status).toBe(200);
  });

  it("close() resolves even with an open keep-alive connection", async () => {
    server = createServer({ engine: makeEngine() });
    await server.listen();
    await fetch(`http://127.0.0.1:${server.port}/health`);
    await expect(server.close(500)).resolves.toBeUndefined();
    server = createServer({ engine: makeEngine() }); // keep afterEach valid
    await server.listen();
  });

  it("CORS: disallowed origin gets no allow-origin header, allowed one does", async () => {
    server = createServer({
      engine: makeEngine(),
      cors: { origin: ["https://ok.example"] },
    });
    await server.listen();
    const bad = await fetch(url(), {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    });
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
    const ok = await fetch(url(), {
      method: "OPTIONS",
      headers: { Origin: "https://ok.example" },
    });
    expect(ok.headers.get("access-control-allow-origin")).toBe(
      "https://ok.example"
    );
    expect(ok.headers.get("access-control-allow-credentials")).toBeNull();
  });
});

describe("createServer guards", () => {
  let server: ConstrueFormServer | undefined;
  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  it("refuses unauthenticated non-loopback hosts unless explicitly allowed", () => {
    expect(() =>
      createServer({ engine: makeEngine(), host: "0.0.0.0", port: 0 })
    ).toThrow("without authentication");
    expect(() =>
      createServer({
        allowUnauthenticatedNonLoopback: true,
        engine: makeEngine(),
        host: "0.0.0.0",
        port: 0,
      })
    ).not.toThrow();
  });

  it("answers 503 OVERLOADED with Retry-After beyond maxConcurrent, not counting health", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const engine = makeEngine({
      resolveIntent: vi.fn().mockImplementation(async () => {
        await gate;
        return makeResolution();
      }),
    });
    server = createServer({ engine, maxConcurrent: 1, port: 0 });
    await server.listen();
    const url = `http://127.0.0.1:${server.port}`;
    const post = () =>
      fetch(`${url}/api/intent`, {
        body: JSON.stringify({ prompt: "x" }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

    const first = post();
    await vi.waitFor(() =>
      expect(engine.resolveIntent).toHaveBeenCalledTimes(1)
    );
    const second = await post();
    expect(second.status).toBe(503);
    expect(second.headers.get("retry-after")).toBe("1");
    expect(
      ((await second.json()) as { error: { code: string } }).error.code
    ).toBe("OVERLOADED");
    expect((await fetch(`${url}/health`)).status).toBe(200);

    release();
    expect((await first).status).toBe(200);
    expect((await post()).status).toBe(200);
  });
});
