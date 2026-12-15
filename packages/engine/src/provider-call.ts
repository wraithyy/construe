import { ConstrueFormError } from "@construe/shared";
import type { AiProviderInput, AiProviderOutput } from "./model.js";
import { buildSystemPrompt } from "./prompt.js";
import {
  parseModelText,
  parseStructuredOutput,
  StructuredOutputParseError,
} from "./structured-output-parser.js";

/** Prices per million tokens, used to fill in `usage.cost` when the SDK reports none. */
export interface ProviderPricing {
  inputPerMTok: number;
  outputPerMTok: number;
}

export interface ProviderCallOptions {
  /** Base delay of the exponential backoff between retries. Default 500 ms. */
  backoffMs?: number;
  /** Rejects prompts longer than this many characters. Default 2000. */
  maxPromptLength?: number;
  /** Display name used in error messages, e.g. "OpenAI". */
  name: string;
  /** Computes `usage.cost` from token counts when the SDK does not report one. */
  pricing?: ProviderPricing;
  /** Extra attempts after the first one, for transient failures only. Default 0. */
  retries?: number;
  /** Literal secrets (API keys) to scrub from error messages. */
  secrets?: string[];
  /** Total time budget across all attempts. The in-flight request is aborted. */
  timeoutMs?: number;
}

/** What the SDK-specific callback hands back: reply text or an already-parsed object. */
export interface ProviderCallResult {
  /** Overrides the envelope's own confidence (used when the SDK derives one). */
  confidence?: number;
  data?: unknown;
  /** The model declined to answer; surfaces as a non-retried PROVIDER error. */
  refused?: boolean;
  text?: string;
  /** The reply hit the output-token limit; surfaces as a non-retried PARSE error. */
  truncated?: boolean;
  usage?: AiProviderOutput["usage"];
}

export interface ProviderCallContext {
  signal: AbortSignal;
  systemPrompt: string;
}

/** Output-token cap providers apply when `maxOutputTokens` is not set. */
export const DEFAULT_MAX_OUTPUT_TOKENS = 2048;

const MAX_BACKOFF_MS = 8000;
const TRANSIENT_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "EPIPE",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
]);
const KEY_PATTERN =
  /(sk-[\w-]{8,}|AIza[\w-]{16,}|Bearer\s+[\w.~+/-]{8,}|(?:api[_-]?key|key)=[^\s&"']+|(?:x-api-key|authorization)["']?\s*[:=]\s*["']?(?:bearer\s+)?[^\s,;"'}]+)/gi;

function statusOf(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) {
    return;
  }
  const e = err as { status?: unknown; statusCode?: unknown };
  const status = e.status ?? e.statusCode;
  return typeof status === "number" ? status : undefined;
}

/**
 * True for failures worth retrying: network errors and HTTP 408/409/429/5xx.
 * Everything else (4xx auth/validation, bugs) is permanent.
 */
export function isTransientError(err: unknown): boolean {
  const status = statusOf(err);
  if (status !== undefined) {
    return status === 408 || status === 409 || status === 429 || status >= 500;
  }
  if (err instanceof ConstrueFormError) {
    return false;
  }
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const e = err as { code?: unknown; cause?: unknown; name?: unknown };
  if (typeof e.code === "string" && TRANSIENT_CODES.has(e.code)) {
    return true;
  }
  if (
    e.name === "APIConnectionError" ||
    e.name === "APIConnectionTimeoutError"
  ) {
    return true;
  }
  // fetch() rejects with TypeError("fetch failed") on network failure.
  if (err instanceof TypeError) {
    return err.message === "fetch failed" || isTransientError(e.cause);
  }
  return false;
}

/** Removes API keys from text that may end up in an error message. */
export function redactSecrets(text: string, secrets: string[] = []): string {
  // Literal secrets first so a partial pattern match cannot leave a fragment behind.
  let out = text;
  for (const secret of secrets) {
    if (secret) {
      out = out.split(secret).join("[redacted]");
      out = out.split(encodeURIComponent(secret)).join("[redacted]");
    }
  }
  return out.replace(KEY_PATTERN, "[redacted]");
}

/**
 * Rejects as soon as `signal` aborts, even when the wrapped call ignores the
 * signal. The original promise is left to settle on its own.
 */
export function abortable<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
  makeError: () => Error
): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(makeError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(makeError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      }
    );
  });
}

function backoffDelay(attempt: number, baseMs: number): number {
  const ceiling = Math.min(MAX_BACKOFF_MS, baseMs * 2 ** attempt);
  // Full jitter keeps concurrent callers from retrying in lockstep.
  return Math.random() * ceiling;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(id);
      reject(new Error("aborted"));
    };
    const id = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Runs one provider request with the policy every provider needs: prompt-length
 * guard, prompt building, retry of transient failures with jittered exponential
 * backoff, a total timeout that aborts the in-flight request, caller abort,
 * error wrapping into {@link ConstrueFormError} and envelope parsing.
 * The SDK-specific part is `call`, which must pass `signal` to the SDK.
 */
export async function runProviderCall(
  options: ProviderCallOptions,
  input: AiProviderInput,
  call: (ctx: ProviderCallContext) => Promise<ProviderCallResult>
): Promise<AiProviderOutput> {
  const { name } = options;
  const maxPromptLength = options.maxPromptLength ?? 2000;
  if (input.prompt.length > maxPromptLength) {
    throw new ConstrueFormError(
      "PROMPT_TOO_LONG",
      `${name} provider: prompt exceeds maxPromptLength (${input.prompt.length} > ${maxPromptLength})`
    );
  }

  const controller = new AbortController();
  let timedOut = false;
  const abortedError = () =>
    new ConstrueFormError("ABORTED", `${name} provider: request aborted`);
  const timeoutError = () =>
    new ConstrueFormError(
      "TIMEOUT",
      `${name} provider error: Request timed out after ${options.timeoutMs}ms`
    );
  const onCallerAbort = () => controller.abort();
  if (input.signal?.aborted) {
    throw abortedError();
  }
  input.signal?.addEventListener("abort", onCallerAbort, { once: true });
  const timer =
    options.timeoutMs === undefined
      ? undefined
      : setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, options.timeoutMs);

  const stopError = () => (timedOut ? timeoutError() : abortedError());
  const systemPrompt = buildSystemPrompt(input.models, input.context, {
    ...(input.extras !== undefined && { extras: input.extras }),
    ...(input.maxContextChars !== undefined && {
      maxContextChars: input.maxContextChars,
    }),
    ...(input.serverContext !== undefined && {
      serverContext: input.serverContext,
    }),
    ...(input.task !== undefined && { task: input.task }),
  });

  try {
    const result = await callWithRetry(
      options,
      controller.signal,
      stopError,
      () => call({ signal: controller.signal, systemPrompt })
    );
    return parseResult(name, result, options.pricing);
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onCallerAbort);
  }
}

function wrapProviderError(
  options: ProviderCallOptions,
  err: unknown
): ConstrueFormError {
  const message = err instanceof Error ? err.message : String(err);
  return new ConstrueFormError(
    "PROVIDER",
    `${options.name} provider error: ${redactSecrets(message, options.secrets)}`,
    { cause: err }
  );
}

async function callWithRetry(
  options: ProviderCallOptions,
  signal: AbortSignal,
  stopError: () => Error,
  attemptCall: () => Promise<ProviderCallResult>
): Promise<ProviderCallResult> {
  const retries = options.retries ?? 0;
  const backoffMs = options.backoffMs ?? 500;
  for (let attempt = 0; ; attempt++) {
    try {
      return await abortable(attemptCall(), signal, stopError);
    } catch (err) {
      if (signal.aborted) {
        throw stopError();
      }
      if (err instanceof ConstrueFormError) {
        throw err;
      }
      if (attempt >= retries || !isTransientError(err)) {
        throw wrapProviderError(options, err);
      }
      try {
        await sleep(backoffDelay(attempt, backoffMs), signal);
      } catch {
        throw stopError();
      }
    }
  }
}

function parseResult(
  name: string,
  result: ProviderCallResult,
  pricing: ProviderPricing | undefined
): AiProviderOutput {
  if (result.refused) {
    throw new ConstrueFormError(
      "PROVIDER",
      `${name} provider refused the request`
    );
  }
  if (result.truncated) {
    throw new ConstrueFormError(
      "PARSE",
      `${name} provider output was truncated (raise maxOutputTokens)`
    );
  }
  let raw: unknown = result.data;
  if (result.text !== undefined) {
    try {
      raw = parseModelText(result.text);
    } catch (err) {
      throw new ConstrueFormError(
        "PARSE",
        `${name} provider returned invalid JSON`,
        { cause: err }
      );
    }
  }
  let confidence: number;
  try {
    confidence = parseStructuredOutput(raw).confidence;
  } catch (err) {
    if (err instanceof StructuredOutputParseError) {
      throw new ConstrueFormError(
        "PARSE",
        `${name} provider returned malformed structured output: ${err.message}`,
        { cause: err }
      );
    }
    throw err;
  }
  return {
    confidence: result.confidence ?? confidence,
    data: raw,
    ...(result.usage !== undefined && {
      usage: withPricedCost(result.usage, pricing),
    }),
  };
}

function withPricedCost(
  usage: NonNullable<AiProviderOutput["usage"]>,
  pricing: ProviderPricing | undefined
): NonNullable<AiProviderOutput["usage"]> {
  if (pricing === undefined || usage.cost !== undefined) {
    return usage;
  }
  return {
    ...usage,
    cost:
      (usage.tokensIn / 1e6) * pricing.inputPerMTok +
      (usage.tokensOut / 1e6) * pricing.outputPerMTok,
  };
}
