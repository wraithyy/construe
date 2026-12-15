import type { ConstrueFormEngine } from "@construe/engine";
import { describe, expect, it, vi } from "vitest";
import { createConstrueFormHonoRoute } from "./hono.js";
import { createConstrueFormNextHandler } from "./next.js";

const engine = {
  resolveIntent: vi.fn().mockRejectedValue(new Error("internal detail")),
} as unknown as ConstrueFormEngine;

const req = () =>
  new Request("http://localhost/x", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "x" }),
  });

describe("wrappers share the hardened route", () => {
  it("Next passes options through and sanitizes errors", async () => {
    const onError = vi.fn();
    const res = await createConstrueFormNextHandler(engine, { onError }).POST(
      req()
    );
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("internal detail");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("Hono uses c.req.raw and enforces authorize", async () => {
    const handler = createConstrueFormHonoRoute(engine, {
      authorize: () => false,
    });
    const res = await handler({ req: { raw: req() } });
    expect(res.status).toBe(401);
  });
});
