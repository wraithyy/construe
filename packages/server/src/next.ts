import type { ConstrueFormEngine } from "@construe/engine";
import {
  type ConstrueFormRouteHandlerOptions,
  createConstrueFormRoute,
} from "./route.js";

/** Next.js App Router API route handler shape (POST only). */
export interface NextRouteHandlers {
  POST: (req: Request) => Promise<Response>;
}

/**
 * Creates a Next.js App Router compatible API route handler for intent resolution.
 * Unauthenticated by default: pass `authorize` or guard it in middleware.
 *
 * Usage in `app/api/intent/route.ts`:
 * ```ts
 * import { createConstrueFormNextHandler } from "@construe/server/next";
 * export const { POST } = createConstrueFormNextHandler(engine, { authorize });
 * ```
 *
 * Requires `next` >= 14 as a peer dependency.
 */
export function createConstrueFormNextHandler(
  engine: ConstrueFormEngine,
  options?: ConstrueFormRouteHandlerOptions
): NextRouteHandlers {
  return { POST: createConstrueFormRoute(engine, options) };
}
