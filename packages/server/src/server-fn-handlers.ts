import type { ConstrueFormEngine } from "@construe/engine";
import {
  ConstrueFormError,
  type ConstrueSuggestEngine,
  type IntentSuggestion,
  type SerializableResolution,
  serializeResolution,
} from "@construe/shared";
import {
  applyUsage,
  type ConstrueFormRouteOptions,
  type JsonValue,
  type QueryResolverLike,
  toErrorInfo,
  type ValidatedInput,
  validateInput,
} from "./route.js";

export interface ConstrueFormServerFnOptions extends ConstrueFormRouteOptions {
  /**
   * Supplies SERVER-TRUSTED context for the model (e.g. the signed-in
   * customer's profile), passed to the engine as `serverContext`. Unrelated to
   * the client `context` of the input, which is never merged with it. Return
   * only data the server produced. A throw is reported to `onError` and the
   * caller sees a generic error.
   */
  context?: () => Record<string, unknown> | Promise<Record<string, unknown>>;
  /** Receives the real error; the caller only sees a generic message. */
  onError?: (error: unknown) => void;
}

/** Suggest options: client context is never accepted, so its knobs are gone. */
export type ConstrueSuggestServerFnOptions = Omit<
  ConstrueFormServerFnOptions,
  "allowClientContext" | "context" | "maxContextBytes"
>;

/** Query options: the query resolver takes no server context, so that knob is gone. */
export type ConstrueQueryServerFnOptions = Omit<
  ConstrueFormServerFnOptions,
  "context"
>;

function failWith(
  onError: ((error: unknown) => void) | undefined,
  error: unknown
): never {
  onError?.(error);
  const info = toErrorInfo(error);
  if (error instanceof ConstrueFormError && info.code !== "INTERNAL") {
    throw new ConstrueFormError(error.code, info.message);
  }
  throw new Error(info.message);
}

/**
 * The two halves of a server function. Pass them to the framework yourself so
 * its compiler sees the `createServerFn` call in your source and keeps the
 * handler, the engine and the provider SDK out of the browser bundle:
 *
 * ```ts
 * const h = createConstrueFormServerFnHandlers(engine, options);
 * export const resolveIntent = createServerFn({ method: "POST" })
 *   .inputValidator(h.inputValidator)
 *   .handler(h.handler);
 * ```
 */
export interface ServerFnHandlers<TInput, TOutput> {
  handler(ctx: { data: TInput }): Promise<TOutput>;
  inputValidator(input: unknown): TInput;
}

function validatorFor(options: ConstrueFormRouteOptions) {
  return (input: unknown): ValidatedInput => {
    const checked = validateInput(input, options);
    if (!checked.ok) {
      throw new Error(checked.message);
    }
    return checked.input;
  };
}

/**
 * Handlers for a TanStack Start server function that resolves intent and
 * returns a serialized resolution. Auth and rate limiting belong in a
 * TanStack Start middleware; these handlers have none of their own.
 */
export function createConstrueFormServerFnHandlers(
  engine: ConstrueFormEngine,
  options: ConstrueFormServerFnOptions = {}
): ServerFnHandlers<ValidatedInput, SerializableResolution> {
  return {
    inputValidator: validatorFor(options),
    handler: async ({ data }) => {
      try {
        const serverContext = await options.context?.();
        const resolution = await engine.resolveIntent(data.prompt, {
          ...(data.context === undefined ? {} : { context: data.context }),
          ...(serverContext === undefined ? {} : { serverContext }),
        });
        return applyUsage(serializeResolution(resolution), data);
      } catch (error) {
        return failWith(options.onError, error);
      }
    },
  };
}

/**
 * Handlers for live suggestions while the user types. Client context is never
 * accepted. Auth and rate limiting matter more here because every typing
 * pause costs LLM tokens.
 */
export function createConstrueSuggestServerFnHandlers(
  engine: ConstrueSuggestEngine,
  options: ConstrueSuggestServerFnOptions = {}
): ServerFnHandlers<ValidatedInput, IntentSuggestion> {
  return {
    // Forced off after the spread so a cast-in option cannot re-enable it.
    inputValidator: validatorFor({ ...options, allowClientContext: false }),
    handler: async ({ data }) => {
      try {
        return applyUsage(await engine.suggest(data.prompt), data);
      } catch (error) {
        return failWith(options.onError, error);
      }
    },
  };
}

/** What the query handlers return; `JsonValue` satisfies the framework's serialisable check. */
export interface QueryServerFnResult {
  modelId: string;
  spec: JsonValue;
  usage?: JsonValue;
}

/**
 * Handlers that resolve a natural-language query into `{ modelId, spec, usage? }`.
 * Client context is forwarded only when `allowClientContext` is on.
 */
export function createConstrueQueryServerFnHandlers(
  engine: QueryResolverLike,
  options: ConstrueQueryServerFnOptions = {}
): ServerFnHandlers<ValidatedInput, QueryServerFnResult> {
  return {
    inputValidator: validatorFor(options),
    handler: async ({ data }) => {
      try {
        const result = await engine.resolve(data.prompt, {
          ...(data.context === undefined ? {} : { context: data.context }),
        });
        // Known keys only, so a custom resolver cannot leak extra fields. The
        // resolver contract is `unknown`; a query spec is plain JSON by
        // construction, and the framework needs a serialisable return type.
        const body: QueryServerFnResult = {
          modelId: result.modelId,
          spec: result.spec as JsonValue,
          ...(result.usage === undefined
            ? {}
            : { usage: result.usage as JsonValue }),
        };
        return applyUsage(body, data);
      } catch (error) {
        return failWith(options.onError, error);
      }
    },
  };
}
