import type {
  ConstrueFormConfig,
  ConstrueFormEngine,
  Model,
  ResolveIntentOptions,
} from "@construe/engine";
import type {
  ConstrueFormErrorCode,
  IntentResolution,
  SerializableResolution,
} from "@construe/shared";
import { ConstrueFormError, deserializeResolution } from "@construe/shared";

type HeadersInput = Record<string, string>;

/** Options for creating a client-side ConstrueForm engine that fetches from a server endpoint. */
export interface ClientConstrueFormOptions {
  /** Optional field-type → component map forwarded via getComponents(). */
  components?: NonNullable<ConstrueFormConfig["components"]>;
  /** Forwarded to fetch. Use "include" only for same-site cookie auth. */
  credentials?: RequestCredentials;
  /** Server endpoint that accepts POST { prompt: string } and returns SerializableResolution. */
  endpoint: string;
  /** Custom fetch implementation. Defaults to globalThis.fetch. */
  fetch?: typeof globalThis.fetch;
  /**
   * Headers sent with every request (e.g. CSRF token, auth). A function is
   * called before each request so tokens can be fresh.
   */
  headers?: HeadersInput | (() => HeadersInput | Promise<HeadersInput>);
  /** Model definitions used for UI rendering. Returned by getModels(). */
  models: Model[];
  /** Abort the request after this many ms and throw TIMEOUT. Default 30000. */
  timeoutMs?: number;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

// A hand-written guard keeps zod out of the browser bundle.
function isSerializableResolution(
  value: unknown
): value is SerializableResolution {
  return (
    isRecord(value) &&
    typeof value.modelId === "string" &&
    typeof value.confidence === "number" &&
    isRecord(value.values) &&
    isRecord(value.fieldRelevance) &&
    isStringArray(value.hiddenFields) &&
    isStringArray(value.requiredFields) &&
    (value.latencyMs === undefined || typeof value.latencyMs === "number") &&
    (value.tierId === undefined || typeof value.tierId === "string")
  );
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
 * Creates a client-side ConstrueFormEngine that resolves intent by posting to a
 * server endpoint. The API key never leaves the server — only the resolved
 * SerializableResolution is transmitted and deserialized on the client.
 *
 * Failures are thrown as `ConstrueFormError` (TIMEOUT, ABORTED, PARSE, or the
 * code from the server's error body, falling back to PROVIDER).
 */
export function createClientConstrueForm(
  options: ClientConstrueFormOptions
): ConstrueFormEngine {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;

  async function resolveIntent(
    prompt: string,
    resolveOptions: ResolveIntentOptions = {}
  ): Promise<IntentResolution> {
    const { signal, context } = resolveOptions;
    if (signal?.aborted) {
      throw new ConstrueFormError("ABORTED", "Request aborted");
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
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
        body: JSON.stringify(
          context === undefined ? { prompt } : { prompt, context }
        ),
        signal: controller.signal,
        ...(options.credentials === undefined
          ? {}
          : { credentials: options.credentials }),
      });

      if (!response.ok) {
        throw await toServerError(response);
      }

      const payload: unknown = await response.json().catch(() => undefined);
      if (!isSerializableResolution(payload)) {
        throw new ConstrueFormError(
          "PARSE",
          "Server returned an invalid response"
        );
      }
      return deserializeResolution(payload);
    } catch (error) {
      throw toClientError(error, timedOut, controller.signal.aborted);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  const config: ConstrueFormConfig = {
    models: options.models,
    ...(options.components === undefined
      ? {}
      : { components: options.components }),
  };

  return {
    config,
    resolveIntent,
    getModels: () => options.models,
    getComponents: () => options.components ?? {},
  };
}
