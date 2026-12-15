import type { ConstrueFormEngine } from "@construe/engine";
import {
  ConstrueFormError,
  type ConstrueFormErrorCode,
  type ConstrueSuggestEngine,
  serializeResolution,
} from "@construe/shared";

/** JSON-serialisable value; what a server function may return over the wire. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/**
 * The part of a query engine the route needs. Structural on purpose so this
 * package does not depend on `@construe/query`; its `ConstrueQueryEngine`
 * satisfies it.
 */
export interface QueryResolverLike {
  resolve(
    input: string,
    options?: { context?: Record<string, unknown>; signal?: AbortSignal }
  ): Promise<{ modelId: string; spec: unknown; usage?: unknown }>;
}

export type ConstrueFormRouteHandler = (req: Request) => Promise<Response>;

/** Codes produced by the transport layer itself, in addition to engine codes. */
export type RouteErrorCode =
  | ConstrueFormErrorCode
  | "BAD_REQUEST"
  | "INTERNAL"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "UNAUTHORIZED"
  | "UNSUPPORTED_MEDIA_TYPE";

/** Options shared by every wrapper (Web Fetch, Next.js, Hono, TanStack Start). */
export interface ConstrueFormRouteOptions {
  /**
   * Accept an optional `context` object from the request body and forward it
   * to the engine. Off by default: the context ends up in the model prompt,
   * so an untrusted client could use it for prompt injection.
   */
  allowClientContext?: boolean;
  /**
   * Let a request ask for token usage and cost with `"usage": true`. Default
   * true. Set to false to never send usage to callers; the flag is then
   * ignored and server-side hooks still see usage.
   */
  allowUsage?: boolean;
  /** Maximum request body size in bytes, enforced while streaming. Default 16384. */
  maxBodyBytes?: number;
  /** Maximum serialized size of `context` in bytes. Default 4096. */
  maxContextBytes?: number;
  /** Maximum prompt length in characters. Default 2000 (matches the providers). */
  maxPromptLength?: number;
}

export interface ConstrueFormRouteHandlerOptions
  extends ConstrueFormRouteOptions {
  /**
   * Gate every request before the body is read. Return `true` to continue,
   * `false` for a 401, or a `Response` (e.g. 429 from your rate limiter) to
   * send it as-is. THE ROUTE IS UNAUTHENTICATED AND UNLIMITED BY DEFAULT and
   * every call costs LLM tokens: put it behind your auth and rate limiting.
   */
  authorize?: (
    request: Request
  ) => boolean | Response | Promise<boolean | Response>;
  /**
   * Supplies SERVER-TRUSTED context for the model, e.g. the signed-in
   * customer's profile, read from the request's session. Called once per valid
   * request and passed to the engine as `serverContext`.
   *
   * Not to be confused with the `context` field of the request body: that one
   * comes from the client, is forwarded as the engine's `context` only when
   * `allowClientContext` is on, and is never merged with this one. Return only
   * data the server itself produced. If the callback throws, the error goes to
   * `onError` and the client gets a generic 500.
   */
  context?: (
    request: Request
  ) => Record<string, unknown> | Promise<Record<string, unknown>>;
  /**
   * Called with the real error (never sent to the client) so the host app can
   * log it. Exceptions thrown by the hook are swallowed.
   */
  onError?: (error: unknown, request: Request) => void;
}

const DEFAULTS = {
  maxBodyBytes: 16_384,
  maxContextBytes: 4096,
  maxPromptLength: 2000,
} as const;

// Client-facing messages are fixed on purpose: provider/engine error text can
// contain internals (URLs, request ids, model output, even key fragments).
const ENGINE_ERRORS: Record<
  ConstrueFormErrorCode,
  { message: string; status: number }
> = {
  ABORTED: { status: 499, message: "Request aborted" },
  CONFIG: { status: 500, message: "Server is misconfigured" },
  PARSE: { status: 502, message: "Upstream returned an unusable response" },
  PROMPT_TOO_LONG: { status: 413, message: "Prompt is too long" },
  PROVIDER: { status: 502, message: "Upstream provider error" },
  TIMEOUT: { status: 504, message: "Upstream provider timed out" },
  UNKNOWN_MODEL: { status: 502, message: "Upstream selected an unknown model" },
  VALIDATION: { status: 502, message: "Upstream output failed validation" },
};

/** Maps any thrown value to a safe status/code/message triple. */
export function toErrorInfo(error: unknown): {
  code: RouteErrorCode;
  message: string;
  status: number;
} {
  if (error instanceof ConstrueFormError && error.code in ENGINE_ERRORS) {
    return { code: error.code, ...ENGINE_ERRORS[error.code] };
  }
  return { code: "INTERNAL", status: 500, message: "Internal server error" };
}

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function errorResponse(
  status: number,
  code: RouteErrorCode,
  message: string,
  extraHeaders?: Record<string, string>
): Response {
  // 499 is a non-standard "client closed request"; nobody is listening.
  if (code === "ABORTED") {
    return new Response(null, { status, headers: SECURITY_HEADERS });
  }
  return Response.json(
    { error: { code, message } },
    { status, headers: { ...SECURITY_HEADERS, ...extraHeaders } }
  );
}

/** Reads at most `max` bytes; returns null when the body is larger. */
async function readLimited(req: Request, max: number): Promise<string | null> {
  const declared = req.headers.get("content-length");
  if (declared !== null && Number(declared) > max) {
    return null;
  }
  if (!req.body) {
    return "";
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(all);
}

export interface ValidatedInput {
  context?: Record<string, unknown>;
  prompt: string;
  /** Present only when the request asked for token usage in the response. */
  usage?: true;
}

/**
 * Token usage and cost are returned only to a request that asks for them
 * (`"usage": true` in the body): most browsers have no use for the numbers.
 */
export function applyUsage<T extends { usage?: unknown }>(
  body: T,
  input: ValidatedInput
): Omit<T, "usage"> | T {
  if (input.usage) {
    return body;
  }
  const { usage: _dropped, ...rest } = body;
  return rest;
}

type InputResult =
  | { ok: true; input: ValidatedInput }
  | { ok: false; code: RouteErrorCode; message: string; status: number };

/** Shared by every wrapper so limits cannot drift between them. */
export function validateInput(
  body: unknown,
  options: ConstrueFormRouteOptions
): InputResult {
  const bad = (
    message: string,
    code: RouteErrorCode = "BAD_REQUEST",
    status = 400
  ): InputResult => ({ ok: false, code, message, status });

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return bad("Body must be a JSON object");
  }
  const { prompt, context, usage } = body as Record<string, unknown>;
  if (usage !== undefined && typeof usage !== "boolean") {
    return bad("usage must be a boolean");
  }
  const wantsUsage =
    usage === true && options.allowUsage !== false
      ? { usage: true as const }
      : {};
  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    return bad("prompt must be a non-empty string");
  }
  const maxPrompt = options.maxPromptLength ?? DEFAULTS.maxPromptLength;
  if (prompt.length > maxPrompt) {
    return bad("Prompt is too long", "PROMPT_TOO_LONG", 413);
  }

  if (options.allowClientContext !== true || context === undefined) {
    return { ok: true, input: { prompt, ...wantsUsage } };
  }
  if (
    typeof context !== "object" ||
    context === null ||
    Array.isArray(context)
  ) {
    return bad("context must be an object");
  }
  const maxContext = options.maxContextBytes ?? DEFAULTS.maxContextBytes;
  if (new TextEncoder().encode(JSON.stringify(context)).length > maxContext) {
    return bad("context is too large", "PAYLOAD_TOO_LARGE", 413);
  }
  return {
    ok: true,
    input: {
      prompt,
      context: context as Record<string, unknown>,
      ...wantsUsage,
    },
  };
}

function report(
  options: ConstrueFormRouteHandlerOptions,
  error: unknown,
  request: Request
): void {
  try {
    options.onError?.(error, request);
  } catch {
    // A failing logger must not change the response.
  }
}

const JSON_CONTENT_TYPE = /^application\/json\s*(;|$)/i;

/** Returns a Response to send when the request is rejected, otherwise undefined. */
async function runAuthorize(
  options: ConstrueFormRouteHandlerOptions,
  req: Request
): Promise<Response | undefined> {
  if (!options.authorize) {
    return;
  }
  try {
    const verdict = await options.authorize(req);
    if (verdict instanceof Response) {
      return verdict;
    }
    if (!verdict) {
      return errorResponse(401, "UNAUTHORIZED", "Unauthorized");
    }
  } catch (error) {
    report(options, error, req);
    return errorResponse(500, "INTERNAL", "Internal server error");
  }
}

async function parseBody(
  req: Request,
  max: number
): Promise<{ body: unknown } | Response> {
  try {
    const text = await readLimited(req, max);
    if (text === null) {
      return errorResponse(413, "PAYLOAD_TOO_LARGE", "Request body too large");
    }
    return { body: JSON.parse(text) as unknown };
  } catch {
    return errorResponse(400, "BAD_REQUEST", "Invalid JSON body");
  }
}

/**
 * Everything except the engine call: method, auth, content type, body limit,
 * input validation, error mapping and headers. Shared so the resolve and
 * suggest routes cannot drift apart on hardening.
 */
function createJsonPostRoute(
  options: ConstrueFormRouteHandlerOptions,
  run: (input: ValidatedInput, request: Request) => Promise<{ usage?: unknown }>
): ConstrueFormRouteHandler {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") {
      return errorResponse(405, "METHOD_NOT_ALLOWED", "Method not allowed", {
        Allow: "POST",
      });
    }

    const denied = await runAuthorize(options, req);
    if (denied) {
      return denied;
    }

    if (!JSON_CONTENT_TYPE.test(req.headers.get("content-type") ?? "")) {
      return errorResponse(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Content-Type must be application/json"
      );
    }

    const parsed = await parseBody(
      req,
      options.maxBodyBytes ?? DEFAULTS.maxBodyBytes
    );
    if (parsed instanceof Response) {
      return parsed;
    }

    const checked = validateInput(parsed.body, options);
    if (!checked.ok) {
      return errorResponse(checked.status, checked.code, checked.message);
    }

    try {
      const body = applyUsage(await run(checked.input, req), checked.input);
      return Response.json(body, {
        headers: SECURITY_HEADERS,
      });
    } catch (error) {
      report(options, error, req);
      const info = toErrorInfo(error);
      return errorResponse(info.status, info.code, info.message);
    }
  };
}

/**
 * Creates a Web Fetch API handler for server-side intent resolution.
 *
 * Request: `POST` with `Content-Type: application/json` and body
 * `{ "prompt": string, "context"?: object, "usage"?: boolean }`. Token usage
 * is left out of the response unless `usage` is `true`.
 * Errors: `{ "error": { "code": string, "message": string } }` with a fixed,
 * generic message; see the package README for the status mapping.
 *
 * The handler does no authentication or rate limiting of its own. Use
 * `authorize` or put it behind your framework's middleware.
 */
export function createConstrueFormRoute(
  engine: ConstrueFormEngine,
  options: ConstrueFormRouteHandlerOptions = {}
): ConstrueFormRouteHandler {
  return createJsonPostRoute(options, async ({ prompt, context }, req) => {
    const serverContext = await readServerContext(options, req);
    return serializeResolution(
      await engine.resolveIntent(prompt, {
        signal: req.signal,
        ...(context === undefined ? {} : { context }),
        ...(serverContext === undefined ? {} : { serverContext }),
      })
    );
  });
}

/** Query options: the query resolver takes no server context, so that knob is gone. */
export type ConstrueQueryRouteHandlerOptions = Omit<
  ConstrueFormRouteHandlerOptions,
  "context"
>;

/**
 * Creates a Web Fetch API handler for natural-language query resolution.
 *
 * Same request shape, limits, auth and error mapping as
 * `createConstrueFormRoute`; the response is `{ modelId, spec, usage? }` with
 * `usage` only when the request asked for it. Client `context` is forwarded
 * only when `allowClientContext` is on.
 */
export function createConstrueQueryRoute(
  engine: QueryResolverLike,
  options: ConstrueQueryRouteHandlerOptions = {}
): ConstrueFormRouteHandler {
  return createJsonPostRoute(options, ({ prompt, context }, req) =>
    engine.resolve(prompt, {
      signal: req.signal,
      ...(context === undefined ? {} : { context }),
    })
  );
}

async function readServerContext(
  options: ConstrueFormRouteHandlerOptions,
  req: Request
): Promise<Record<string, unknown> | undefined> {
  if (!options.context) {
    return;
  }
  try {
    return await options.context(req);
  } catch (error) {
    // Wrapped so a ConstrueFormError thrown by the callback cannot leak its
    // code to the client; the original stays reachable through `cause`.
    throw new Error("Server context callback failed", { cause: error });
  }
}

// Lower than the resolve default: this route is hit on every typing pause, so
// the prompt size is the main lever on what one anonymous request can cost.
const DEFAULT_SUGGEST_MAX_PROMPT_LENGTH = 500;

/**
 * Suggest options: client context is never accepted, so its knobs are gone.
 * `maxPromptLength` defaults to 500 here; longer text gets a 413.
 */
export type ConstrueSuggestRouteHandlerOptions = Omit<
  ConstrueFormRouteHandlerOptions,
  "allowClientContext" | "context" | "maxContextBytes"
>;

/**
 * Creates a Web Fetch API handler for live suggestions while the user types.
 *
 * Same request shape and error mapping as `createConstrueFormRoute`, but the
 * body is only `{ "prompt": string, "usage"?: boolean }`; any `context` is
 * ignored. The response is the `IntentSuggestion` as JSON, without `usage`
 * unless the request asked for it.
 *
 * This endpoint is hit on every typing pause, so `authorize` with rate
 * limiting matters even more here than on the resolve route: each call costs
 * LLM tokens and there is no built-in throttle.
 */
export function createConstrueSuggestRoute(
  engine: ConstrueSuggestEngine,
  options: ConstrueSuggestRouteHandlerOptions = {}
): ConstrueFormRouteHandler {
  // Forced off after the spread so a cast-in option cannot re-enable it.
  return createJsonPostRoute(
    {
      ...options,
      allowClientContext: false,
      maxPromptLength:
        options.maxPromptLength ?? DEFAULT_SUGGEST_MAX_PROMPT_LENGTH,
    },
    ({ prompt }, req) => engine.suggest(prompt, { signal: req.signal })
  );
}
