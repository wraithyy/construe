import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { ConstrueFormError } from "@construe/shared";
import {
  isRecord,
  isStringArray,
  isUsage,
  postJson,
  type TransportOptions,
} from "./post-json.js";

/** Options for a client-side suggest engine that fetches from a server endpoint. */
export interface ClientConstrueSuggestOptions extends TransportOptions {
  /** Server endpoint that accepts POST { prompt: string } and returns an IntentSuggestion. */
  endpoint: string;
  /** Abort the request after this many ms and throw TIMEOUT. Default 10000. */
  timeoutMs?: number;
}

// A hand-written guard keeps zod out of the browser bundle.
function isIntentSuggestion(value: unknown): value is IntentSuggestion {
  return (
    isRecord(value) &&
    typeof value.modelId === "string" &&
    typeof value.confidence === "number" &&
    isStringArray(value.missingFields) &&
    (value.latencyMs === undefined || typeof value.latencyMs === "number") &&
    (value.usage === undefined || isUsage(value.usage)) &&
    (value.extras === undefined ||
      (isRecord(value.extras) &&
        Object.values(value.extras).every((v) => typeof v === "string")))
  );
}

/**
 * Creates a client-side suggest engine that asks a server endpoint for a cheap
 * early read of the user's intent while they type. Failures are thrown as
 * `ConstrueFormError` (TIMEOUT, ABORTED, PARSE, server code, or PROVIDER).
 */
export function createClientConstrueSuggest(
  options: ClientConstrueSuggestOptions
): ConstrueSuggestEngine {
  const transport: TransportOptions = {
    ...options,
    timeoutMs: options.timeoutMs ?? 10_000,
  };

  return {
    async suggest(text, suggestOptions = {}) {
      const payload = await postJson(
        transport,
        { prompt: text },
        suggestOptions.signal
      );
      if (!isIntentSuggestion(payload)) {
        throw new ConstrueFormError(
          "PARSE",
          "Server returned an invalid response"
        );
      }
      // Rebuilt from known keys so unexpected server fields stay out of app state.
      return {
        confidence: payload.confidence,
        missingFields: payload.missingFields,
        modelId: payload.modelId,
        ...(payload.extras === undefined ? {} : { extras: payload.extras }),
        ...(payload.latencyMs === undefined
          ? {}
          : { latencyMs: payload.latencyMs }),
        ...(payload.usage === undefined ? {} : { usage: payload.usage }),
      };
    },
  };
}
