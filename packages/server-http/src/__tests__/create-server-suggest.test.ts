import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConstrueFormServer } from "../create-server.js";
import { createServer } from "../create-server.js";

const unusedEngine = {
  config: { models: [], provider: { generateStructured: vi.fn() } },
  getComponents: vi.fn().mockReturnValue({}),
  getModels: vi.fn().mockReturnValue([]),
  resolveIntent: vi.fn(),
};

const suggestion = { modelId: "testModel" } as unknown as IntentSuggestion;

function makeSuggestEngine(
  suggest: ConstrueSuggestEngine["suggest"] = vi
    .fn()
    .mockResolvedValue(suggestion)
): ConstrueSuggestEngine {
  return { suggest };
}

const jsonHeaders = { "Content-Type": "application/json" };

describe("createServer suggest path", () => {
  let server: ConstrueFormServer | undefined;
  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  const post = (
    path: string,
    init: { body?: unknown; headers?: Record<string, string> } = {}
  ) =>
    fetch(`http://127.0.0.1:${server?.port}${path}`, {
      body: JSON.stringify(init.body ?? { prompt: "x" }),
      headers: { ...jsonHeaders, ...init.headers },
      method: "POST",
    });

  it("serves the suggestion on the default path", async () => {
    const engine = makeSuggestEngine();
    server = createServer({ engine: unusedEngine, suggest: { engine } });
    await server.listen();
    const res = await post("/api/suggest");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(suggestion);
    expect(engine.suggest).toHaveBeenCalledWith("x", expect.anything());
  });

  it("honours a custom path", async () => {
    server = createServer({
      engine: unusedEngine,
      suggest: { engine: makeSuggestEngine(), path: "/s" },
    });
    await server.listen();
    expect((await post("/s")).status).toBe(200);
    expect((await post("/api/suggest")).status).toBe(404);
  });

  it("requires auth like the intent path", async () => {
    server = createServer({
      auth: { token: "mytoken", type: "bearer" },
      engine: unusedEngine,
      suggest: { engine: makeSuggestEngine() },
    });
    await server.listen();
    const denied = await post("/api/suggest");
    expect(denied.status).toBe(401);
    expect(denied.headers.get("www-authenticate")).toBe("Bearer");
    const ok = await post("/api/suggest", {
      headers: { Authorization: "Bearer mytoken" },
    });
    expect(ok.status).toBe(200);
  });

  it("applies CORS to preflight and responses", async () => {
    server = createServer({
      cors: { origin: ["https://ok.example"] },
      engine: unusedEngine,
      suggest: { engine: makeSuggestEngine() },
    });
    await server.listen();
    const pre = await fetch(`http://127.0.0.1:${server.port}/api/suggest`, {
      headers: { Origin: "https://ok.example" },
      method: "OPTIONS",
    });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe(
      "https://ok.example"
    );
    const res = await post("/api/suggest", {
      headers: { Origin: "https://ok.example" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://ok.example"
    );
  });

  it("limits suggest in-flight requests without starving the intent path", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const suggest = vi.fn().mockImplementation(async () => {
      await gate;
      return suggestion;
    });
    server = createServer({
      engine: unusedEngine,
      maxConcurrent: 1,
      suggest: { engine: makeSuggestEngine(suggest) },
    });
    await server.listen();

    const first = post("/api/suggest");
    await vi.waitFor(() => expect(suggest).toHaveBeenCalledTimes(1));
    const intent = await post("/api/intent");
    expect(intent.status).not.toBe(503);
    const second = await post("/api/suggest");
    expect(second.status).toBe(503);
    expect(second.headers.get("retry-after")).toBe("1");
    release();
    expect((await first).status).toBe(200);
  });

  it("returns 404 when suggest is not configured", async () => {
    server = createServer({ engine: unusedEngine });
    await server.listen();
    expect((await post("/api/suggest")).status).toBe(404);
  });

  it("throws at startup when both paths are equal", () => {
    expect(() =>
      createServer({
        engine: unusedEngine,
        path: "/same",
        suggest: { engine: makeSuggestEngine(), path: "/same" },
      })
    ).toThrow("suggest.path must differ");
    expect(() =>
      createServer({
        engine: unusedEngine,
        suggest: { engine: makeSuggestEngine(), path: "/api/intent" },
      })
    ).toThrow("suggest.path must differ");
  });

  it("does not forward client context even when the intent route allows it", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    server = createServer({
      engine: unusedEngine,
      route: { allowClientContext: true },
      suggest: { engine: makeSuggestEngine(suggest) },
    });
    await server.listen();
    const res = await post("/api/suggest", {
      body: { context: { evil: true }, prompt: "x" },
    });
    expect(res.status).toBe(200);
    expect(suggest).toHaveBeenCalledOnce();
    expect(suggest.mock.calls[0]).toEqual([
      "x",
      { signal: expect.any(AbortSignal) },
    ]);
  });
});
