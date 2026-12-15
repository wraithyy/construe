import type { ConstrueFormErrorCode } from "@construe/shared";
import { ConstrueFormError } from "@construe/shared";

type HeadersInput = Record<string, string>;

/** Transport settings shared by every client that posts JSON to a ConstrueForm endpoint. */
export interface TransportOptions {
  /** Forwarded to fetch. Use "include" only for same-site cookie auth. */
  credentials?: RequestCredentials;
  /** Server endpoint that accepts a JSON POST. */
  endpoint: string;
  /** Custom fetch implementation. Defaults to globalThis.fetch. */
  fetch?: typeof globalThis.fetch;
  /**
   * Headers sent with every request (e.g. CSRF token, auth). A function is
   * called before each request so tokens can be fresh.
   */
  headers?: HeadersInput | (() => HeadersInput | Promise<HeadersInput>);
  /** Abort the request after this many ms and throw TIMEOUT. Default 30000. */
  timeoutMs?: number;
  /**
   * Ask the server to include token usage and cost in every response
   * (sends `"usage": true`). Off by default.
   */
  usage?: boolean;
}

/** Shape check for the optional `usage` block of a server response. */
export function isUsage(
  value: unknown
): value is { cost?: number; tokensIn: number; tokensOut: number } {
  return (
    isRecord(value) &&
    typeof value.tokensIn === "number" &&
    typeof value.tokensOut === "number" &&
    (value.cost === undefined || typeof value.cost === "number")
  );
}

const ERROR_CODES: ReadonlySet<string> = new Set<ConstrueFormErrorCode>([
  "ABORTED",
  "CONFIG",
  "PARSE",
  "PROMPT_TOO_LONG",
  "PROVIDER",
  "TIMEOUT",
  "UNKNOWN_MODEL",
  "VALIDATION",
]);

const MAX_MESSAGE_LENGTH = 200;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/** Extracts a code/message from `{ error: { code, message } }` or legacy `{ error: string }`. */
async function toServerError(response: Response): Promise<ConstrueFormError> {
  let code: ConstrueFormErrorCode = "PROVIDER";
  let message = `Intent resolution failed: ${String(response.status)}`;
  try {
    const body: unknown = await response.json();
    const error = isRecord(body) ? body.error : undefined;
    if (typeof error === "string") {
      message = error.slice(0, MAX_MESSAGE_LENGTH);
    } else if (isRecord(error)) {
      if (typeof error.code === "string" && ERROR_CODES.has(error.code)) {
        code = error.code as ConstrueFormErrorCode;
      }
      if (typeof error.message === "string") {
        message = error.message.slice(0, MAX_MESSAGE_LENGTH);
      }
    }
  } catch {
    // Non-JSON body (proxy error page etc.): keep the status-based message.
  }
  return new ConstrueFormError(code, message);
}

function toClientError(
  error: unknown,
  timedOut: boolean,
  aborted: boolean
): ConstrueFormError {
  if (error instanceof ConstrueFormError) {
    return error;
  }
  const options = { cause: error };
  if (timedOut) {
    return new ConstrueFormError("TIMEOUT", "Request timed out", options);
  }
  if (aborted) {
    return new ConstrueFormError("ABORTED", "Request aborted", options);
  }
  return new ConstrueFormError("PROVIDER", "Network request failed", options);
}

/**
 * POSTs `body` as JSON and returns the parsed reply, or `undefined` when the
 * reply is not JSON so callers can reject it with their own shape guard.
 * Every failure is thrown as `ConstrueFormError`.
 */
export async function postJson(
  options: TransportOptions,
  body: Record<string, unknown>,
  signal: AbortSignal | undefined
): Promise<unknown> {
  if (signal?.aborted) {
    throw new ConstrueFormError("ABORTED", "Request aborted");
  }

  const fetchFn = options.fetch ?? globalThis.fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? 30_000);
  const onAbort = (): void => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const extraHeaders =
      typeof options.headers === "function"
        ? await options.headers()
        : options.headers;

    const response = await fetchFn(options.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...extraHeaders },
      body: JSON.stringify(options.usage ? { ...body, usage: true } : body),
      signal: controller.signal,
      ...(options.credentials === undefined
        ? {}
        : { credentials: options.credentials }),
    });

    if (!response.ok) {
      throw await toServerError(response);
    }

    return await response.json().catch(() => undefined);
  } catch (error) {
    throw toClientError(error, timedOut, controller.signal.aborted);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
