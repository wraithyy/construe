import type { ConstrueFormEngine } from "@construe/engine";
import { createServerFn } from "@tanstack/react-start";
import {
  type ConstrueFormServerFnOptions,
  createConstrueFormServerFnHandlers,
} from "./server-fn-handlers.js";

/**
 * Creates a TanStack Start server function that resolves intent and returns
 * a serialized resolution safe for JSON transport.
 *
 * @deprecated Start's compiler only splits `createServerFn(...).handler(...)`
 * calls written in application source. A server function created here, inside
 * a library, is not split, so importing it from a module the client can reach
 * pulls the handler and everything it imports (engine, provider SDK) into the
 * browser bundle. Use `createConstrueFormServerFnHandlers` and call
 * `createServerFn` in your own file, or use `createConstrueFormRoute`.
 *
 * Requires `@tanstack/react-start` >= 1 as a peer dependency.
 */
export function createConstrueFormServerFn(
  engine: ConstrueFormEngine,
  options: ConstrueFormServerFnOptions = {}
) {
  const { inputValidator, handler } = createConstrueFormServerFnHandlers(
    engine,
    options
  );
  return createServerFn({ method: "POST", strict: false })
    .inputValidator(inputValidator)
    .handler(handler);
}
