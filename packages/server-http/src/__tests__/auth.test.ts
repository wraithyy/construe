import { timingSafeEqual } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) };
});

import type { AuthConfig } from "../auth.js";
import { checkAuth } from "../auth.js";

function makeRequest(authHeader?: string): Request {
  const headers: HeadersInit = {};
  if (authHeader !== undefined) {
    (headers as Record<string, string>).authorization = authHeader;
  }
  return new Request("http://localhost/api/intent", {
    method: "POST",
    headers,
  });
}

describe("checkAuth", () => {
  it("returns true when auth is false regardless of headers", () => {
    const req = makeRequest();
    expect(checkAuth(req, false)).toBe(true);
  });

  it("returns true when auth is false even with wrong token", () => {
    const req = makeRequest("Bearer wrong");
    expect(checkAuth(req, false)).toBe(true);
  });

  it("returns true for correct bearer token", () => {
    const auth: AuthConfig = { type: "bearer", token: "secret123" };
    const req = makeRequest("Bearer secret123");
    expect(checkAuth(req, auth)).toBe(true);
  });

  it("returns false for wrong bearer token", () => {
    const auth: AuthConfig = { type: "bearer", token: "secret123" };
    const req = makeRequest("Bearer wrongtoken");
    expect(checkAuth(req, auth)).toBe(false);
  });

  it("returns false when Authorization header is missing", () => {
    const auth: AuthConfig = { type: "bearer", token: "secret123" };
    const req = makeRequest();
    expect(checkAuth(req, auth)).toBe(false);
  });

  it("returns false when Authorization header has wrong scheme", () => {
    const auth: AuthConfig = { type: "bearer", token: "secret123" };
    const req = makeRequest("Basic secret123");
    expect(checkAuth(req, auth)).toBe(false);
  });

  it("timing-safe: returns consistent boolean for both true and false paths", () => {
    const auth: AuthConfig = { type: "bearer", token: "abc" };
    const reqCorrect = makeRequest("Bearer abc");
    const reqWrong = makeRequest("Bearer xyz");
    expect(checkAuth(reqCorrect, auth)).toBe(true);
    expect(checkAuth(reqWrong, auth)).toBe(false);
  });

  it("compares fixed-length digests with crypto.timingSafeEqual", () => {
    const spy = vi.mocked(timingSafeEqual);
    spy.mockClear();
    checkAuth(makeRequest("Bearer short"), {
      type: "bearer",
      token: "a-much-longer-secret-token",
    });
    // Differently sized inputs must still reach timingSafeEqual (no early
    // length return) and with equal-length (sha256) buffers.
    expect(spy).toHaveBeenCalledTimes(1);
    const [a, b] = spy.mock.calls[0] as [Buffer, Buffer];
    expect(a.length).toBe(32);
    expect(b.length).toBe(32);
  });

  it("rejects prefixes, extensions and extra whitespace of the token", () => {
    const auth: AuthConfig = { type: "bearer", token: "secret123" };
    for (const h of [
      "Bearer secret12",
      "Bearer secret1234",
      "Bearer  secret123",
      "Bearer secret123 extra",
      "Bearer",
      "",
    ]) {
      expect(checkAuth(makeRequest(h), auth)).toBe(false);
    }
  });

  it("accepts a case-insensitive scheme", () => {
    const auth: AuthConfig = { type: "bearer", token: "secret123" };
    expect(checkAuth(makeRequest("bearer secret123"), auth)).toBe(true);
  });

  it("never authenticates against an empty configured token", () => {
    const auth: AuthConfig = { type: "bearer", token: "" };
    expect(checkAuth(makeRequest("Bearer "), auth)).toBe(false);
  });
});
