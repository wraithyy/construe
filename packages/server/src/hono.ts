import type { ConstrueFormEngine } from "@construe/engine";
import {
  type ConstrueFormRouteHandlerOptions,
  createConstrueFormRoute,
} from "./route.js";

/**
 * Minimal structural interface compatible with a Hono Context object.
 * Avoids a hard dependency on the `hono` package.
 */
export interface HonoContext {
  readonly req: {
    /** The underlying Web Request (`c.req.raw` in Hono). */
    readonly raw: Request;
  };
}

/** A Hono-compatible route handler function. */
export type HonoRouteHandler = (c: HonoContext) => Promise<Response>;

/**
 * Creates a Hono-compatible POST handler for intent resolution.
 * Unauthenticated by default: pass `authorize` or add Hono middleware.
 *
 * Usage:
 * ```ts
 * import { Hono } from "hono";
 * import { createConstrueFormHonoRoute } from "@construe/server";
 *
 * const app = new Hono();
 * app.post("/api/intent", createConstrueFormHonoRoute(engine, { authorize }));
 * ```
 *
 * Requires `hono` >= 4 as a peer dependency.
 */
export function createConstrueFormHonoRoute(
  engine: ConstrueFormEngine,
  options?: ConstrueFormRouteHandlerOptions
): HonoRouteHandler {
  const route = createConstrueFormRoute(engine, options);
  return (c) => route(c.req.raw);
}
