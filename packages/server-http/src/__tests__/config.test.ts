import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../config.js";

const base = {
  CONSTRUE_MODELS_PATH: "/m.js",
  OPENAI_API_KEY: "sk-test",
};

function load(env: Record<string, string>) {
  const exit = vi.spyOn(process, "exit").mockImplementation((() => {
    throw new Error("exit");
  }) as never);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  try {
    return { config: loadConfig({ ...base, ...env }), exit };
  } catch {
    return { config: undefined, exit };
  }
}

afterEach(() => vi.restoreAllMocks());

describe("loadConfig security defaults", () => {
  it("refuses to start without a token unless explicitly opted out", () => {
    expect(load({}).exit).toHaveBeenCalledWith(1);
    const ok = load({ CONSTRUE_ALLOW_NO_AUTH: "true" });
    expect(ok.config?.allowNoAuth).toBe(true);
  });

  it("rejects a short or empty token (fails closed)", () => {
    expect(load({ CONSTRUE_AUTH_TOKEN: "" }).exit).toHaveBeenCalledWith(1);
    expect(load({ CONSTRUE_AUTH_TOKEN: "short" }).exit).toHaveBeenCalledWith(1);
    expect(
      load({ CONSTRUE_AUTH_TOKEN: "x".repeat(31) }).exit
    ).toHaveBeenCalledWith(1);
    expect(
      load({ CONSTRUE_AUTH_TOKEN: "x".repeat(32) }).config?.authToken
    ).toHaveLength(32);
  });

  it("parses the public no-auth confirmation and max concurrency", () => {
    const def = load({ CONSTRUE_ALLOW_NO_AUTH: "true" }).config;
    expect(def?.allowPublicNoAuth).toBe(false);
    expect(def?.maxConcurrent).toBe(16);
    const set = load({
      CONSTRUE_ALLOW_NO_AUTH: "true",
      CONSTRUE_ALLOW_PUBLIC_NO_AUTH: "i-understand-the-risk",
      CONSTRUE_MAX_CONCURRENT: "4",
    }).config;
    expect(set?.allowPublicNoAuth).toBe(true);
    expect(set?.maxConcurrent).toBe(4);
    expect(
      load({
        CONSTRUE_ALLOW_NO_AUTH: "true",
        CONSTRUE_ALLOW_PUBLIC_NO_AUTH: "true",
      }).exit
    ).toHaveBeenCalledWith(1);
  });

  it("binds to 127.0.0.1 by default", () => {
    const { config } = load({ CONSTRUE_AUTH_TOKEN: "x".repeat(32) });
    expect(config?.host).toBe("127.0.0.1");
  });

  it("does not print the token or API key on a configuration error", () => {
    load({ CONSTRUE_AUTH_TOKEN: "short-secret", CONSTRUE_PORT: "99999" });
    const written = vi
      .mocked(process.stderr.write)
      .mock.calls.map((c) => String(c[0]))
      .join("");
    expect(written).not.toContain("short-secret");
    expect(written).not.toContain("sk-test");
  });
});
