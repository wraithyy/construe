import type { FormModel } from "@construe/form";
import type { IntentResolution } from "@construe/shared";
import { ConstrueFormError, serializeResolution } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import { createClientConstrueForm } from "./create-client-construe-form.js";

const MODELS: FormModel[] = [
  {
    id: "contactForm",
    label: "Contact Form",
    description: "Contact form",
    useCases: ["contact"],
    fields: [{ id: "name", label: "Name", type: "text" }],
    rules: [],
  },
];

function makeResolution(): IntentResolution {
  return {
    confidence: 0.85,
    fieldRelevance: { name: 0.9 },
    hiddenFields: new Set<string>(),
    modelId: "contactForm",
    requiredFields: new Set(["name"]),
    values: { name: "Bob" },
  };
}

function makeFetch(resolution: IntentResolution) {
  const serialized = serializeResolution(resolution);
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: "OK",
    json: vi.fn().mockResolvedValue(serialized),
  });
}

describe("createClientConstrueForm", () => {
  describe("resolveIntent", () => {
    it("POSTs to the configured endpoint with the prompt", async () => {
      const fetchMock = makeFetch(makeResolution());
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        fetch: fetchMock as unknown as typeof fetch,
      });

      await engine.resolveIntent("I need to contact support");

      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/api/intent");
      expect(init.method).toBe("POST");
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      expect(body.prompt).toBe("I need to contact support");
    });

    it("includes Content-Type header", async () => {
      const fetchMock = makeFetch(makeResolution());
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        fetch: fetchMock as unknown as typeof fetch,
      });

      await engine.resolveIntent("test");

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const headers = init.headers as Record<string, string>;
      expect(headers["Content-Type"]).toBe("application/json");
    });

    it("forwards custom headers", async () => {
      const fetchMock = makeFetch(makeResolution());
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        headers: { "X-CSRF-Token": "abc123" },
        fetch: fetchMock as unknown as typeof fetch,
      });

      await engine.resolveIntent("test");

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const headers = init.headers as Record<string, string>;
      expect(headers["X-CSRF-Token"]).toBe("abc123");
    });

    it("deserializes the response into a full IntentResolution", async () => {
      const resolution = makeResolution();
      const fetchMock = makeFetch(resolution);
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        fetch: fetchMock as unknown as typeof fetch,
      });

      const result = await engine.resolveIntent("test");

      expect(result.hiddenFields).toBeInstanceOf(Set);
      expect(result.requiredFields).toBeInstanceOf(Set);
      expect(result.requiredFields.has("name")).toBe(true);
      expect(result.confidence).toBe(0.85);
      expect(result.values).toStrictEqual({ name: "Bob" });
    });

    it("throws when the server responds with an error status", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
        json: vi.fn().mockResolvedValue({ error: "Provider timeout" }),
      });
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        fetch: fetchMock as unknown as typeof fetch,
      });

      await expect(engine.resolveIntent("test")).rejects.toThrow(
        "Provider timeout"
      );
    });
  });

  describe("hardening", () => {
    const make = (fetchMock: unknown, extra: object = {}) =>
      createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        fetch: fetchMock as typeof fetch,
        ...extra,
      });
    const errorOf = (p: Promise<unknown>) =>
      p.then(
        () => undefined,
        (e: unknown) => e as ConstrueFormError
      );
    const failing = (status: number, body: unknown) =>
      vi.fn().mockResolvedValue({
        ok: false,
        status,
        json: vi.fn().mockResolvedValue(body),
      });

    it("passes the signal through (aborting the in-flight fetch) and maps to ABORTED", async () => {
      const fetchMock = vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_res, rej) => {
            init.signal?.addEventListener("abort", () =>
              rej(new DOMException("aborted", "AbortError"))
            );
          })
      );
      const ac = new AbortController();
      const p = errorOf(
        make(fetchMock).resolveIntent("x", { signal: ac.signal })
      );
      ac.abort();
      const err = await p;
      expect(err).toBeInstanceOf(ConstrueFormError);
      expect(err?.code).toBe("ABORTED");
    });

    it("rejects immediately with ABORTED for an already aborted signal", async () => {
      const fetchMock = vi.fn();
      const err = await errorOf(
        make(fetchMock).resolveIntent("x", { signal: AbortSignal.abort() })
      );
      expect(err?.code).toBe("ABORTED");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("throws TIMEOUT after timeoutMs", async () => {
      vi.useFakeTimers();
      const fetchMock = vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_res, rej) => {
            init.signal?.addEventListener("abort", () => rej(new Error("x")));
          })
      );
      const p = errorOf(make(fetchMock, { timeoutMs: 50 }).resolveIntent("x"));
      await vi.advanceTimersByTimeAsync(60);
      expect((await p)?.code).toBe("TIMEOUT");
      vi.useRealTimers();
    });

    it("sends context only when provided", async () => {
      const fetchMock = makeFetch(makeResolution());
      const engine = make(fetchMock);
      await engine.resolveIntent("a");
      await engine.resolveIntent("b", { context: { locale: "cs" } });
      const bodies = fetchMock.mock.calls.map(
        (c) => JSON.parse((c[1] as RequestInit).body as string) as object
      );
      expect(bodies[0]).toEqual({ prompt: "a" });
      expect(bodies[1]).toEqual({ prompt: "b", context: { locale: "cs" } });
    });

    it("maps the code from the server error body", async () => {
      const err = await errorOf(
        make(
          failing(504, { error: { code: "TIMEOUT", message: "Upstream slow" } })
        ).resolveIntent("x")
      );
      expect(err).toBeInstanceOf(ConstrueFormError);
      expect(err?.code).toBe("TIMEOUT");
      expect(err?.message).toBe("Upstream slow");
    });

    it("falls back to PROVIDER for unknown codes and legacy string bodies", async () => {
      const unknown = await errorOf(
        make(
          failing(400, { error: { code: "BAD_REQUEST", message: "no" } })
        ).resolveIntent("x")
      );
      expect(unknown?.code).toBe("PROVIDER");
      const legacy = await errorOf(
        make(failing(500, { error: "old style" })).resolveIntent("x")
      );
      expect(legacy?.code).toBe("PROVIDER");
      expect(legacy?.message).toBe("old style");
    });

    it("never surfaces a non-JSON response body", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: vi.fn().mockRejectedValue(new SyntaxError("bad")),
        text: vi.fn().mockResolvedValue("<html>secret proxy page</html>"),
      });
      const err = await errorOf(make(fetchMock).resolveIntent("x"));
      expect(err?.code).toBe("PROVIDER");
      expect(err?.message).toBe("Intent resolution failed: 502");
    });

    it("throws PARSE when the success payload has the wrong shape", async () => {
      for (const payload of [
        null,
        {},
        { ...serializeResolution(makeResolution()), hiddenFields: "nope" },
        { ...serializeResolution(makeResolution()), confidence: "high" },
        { ...serializeResolution(makeResolution()), values: [] },
      ]) {
        const fetchMock = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: vi.fn().mockResolvedValue(payload),
        });
        const err = await errorOf(make(fetchMock).resolveIntent("x"));
        expect(err?.code).toBe("PARSE");
      }
    });

    it("returns extras from the response and still accepts payloads without them", async () => {
      const withExtras = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          ...serializeResolution(makeResolution()),
          extras: { hint: "x" },
        }),
      });
      const result = await make(withExtras).resolveIntent("x");
      expect(result.extras).toStrictEqual({ hint: "x" });

      const without = await make(makeFetch(makeResolution())).resolveIntent(
        "x"
      );
      expect(without.extras).toBeUndefined();
    });

    it("throws PARSE when extras is malformed", async () => {
      for (const extras of [{ hint: 1 }, [], 5]) {
        const fetchMock = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: vi.fn().mockResolvedValue({
            ...serializeResolution(makeResolution()),
            extras,
          }),
        });
        const err = await errorOf(make(fetchMock).resolveIntent("x"));
        expect(err?.code).toBe("PARSE");
      }
    });

    it("wraps network failures as PROVIDER without leaking the cause message", async () => {
      const err = await errorOf(
        make(
          vi.fn().mockRejectedValue(new TypeError("fetch failed"))
        ).resolveIntent("x")
      );
      expect(err?.code).toBe("PROVIDER");
      expect(err?.message).toBe("Network request failed");
    });

    it("calls a headers function per request and passes credentials", async () => {
      const fetchMock = makeFetch(makeResolution());
      let n = 0;
      const engine = make(fetchMock, {
        headers: async () => ({ "X-CSRF-Token": `t${String(++n)}` }),
        credentials: "include",
      });
      await engine.resolveIntent("a");
      await engine.resolveIntent("b");
      const [first, second] = fetchMock.mock.calls.map(
        (c) => c[1] as RequestInit
      );
      expect((first?.headers as Record<string, string>)["X-CSRF-Token"]).toBe(
        "t1"
      );
      expect((second?.headers as Record<string, string>)["X-CSRF-Token"]).toBe(
        "t2"
      );
      expect(first?.credentials).toBe("include");
    });
  });

  describe("getModels", () => {
    it("returns the models passed in options", () => {
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
      });
      expect(engine.getModels()).toBe(MODELS);
    });
  });

  describe("getComponents", () => {
    it("returns an empty object when no components are provided", () => {
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
      });
      expect(engine.getComponents()).toStrictEqual({});
    });

    it("returns the components passed in options", () => {
      const components = { text: {} };
      const engine = createClientConstrueForm({
        endpoint: "/api/intent",
        models: MODELS,
        components,
      });
      expect(engine.getComponents()).toBe(components);
    });
  });
});
