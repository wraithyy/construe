import type { ConstrueFormEngine } from "@construe/engine";
import {
  ConstrueFormError,
  type SerializableResolution,
  serializeResolution,
} from "@construe/shared";
import { createServerFn } from "@tanstack/react-start";
import {
  type ConstrueFormRouteOptions,
  toErrorInfo,
  validateInput,
} from "./route.js";

export interface ConstrueFormServerFnOptions extends ConstrueFormRouteOptions {
  /** Receives the real error; the caller only sees a generic message. */
  onError?: (error: unknown) => void;
}

/**
 * Creates a TanStack Start server function that resolves intent and returns
 * a serialized resolution safe for JSON transport. Auth and rate limiting
 * belong in a TanStack Start middleware; this function has none of its own.
 *
 * Requires `@tanstack/react-start` >= 1 as a peer dependency.
 */
export function createConstrueFormServerFn(
  engine: ConstrueFormEngine,
  options: ConstrueFormServerFnOptions = {}
) {
  function fail(error: unknown): never {
    options.onError?.(error);
    const info = toErrorInfo(error);
    if (error instanceof ConstrueFormError && info.code !== "INTERNAL") {
      throw new ConstrueFormError(error.code, info.message);
    }
    throw new Error(info.message);
  }

  return createServerFn({ method: "POST", strict: false })
    .inputValidator((input: unknown) => {
      const checked = validateInput(input, options);
      if (!checked.ok) {
        throw new Error(checked.message);
      }
      return checked.input;
    })
    .handler(async ({ data }): Promise<SerializableResolution> => {
      try {
        const resolution = await engine.resolveIntent(data.prompt, {
          ...(data.context === undefined ? {} : { context: data.context }),
        });
        return serializeResolution(resolution);
      } catch (error) {
        return fail(error);
      }
    });
}
