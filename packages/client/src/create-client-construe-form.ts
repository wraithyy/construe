import type {
  ConstrueFormConfig,
  ConstrueFormEngine,
  Model,
  ResolveIntentOptions,
} from "@construe/engine";
import type {
  IntentResolution,
  SerializableResolution,
} from "@construe/shared";
import { ConstrueFormError, deserializeResolution } from "@construe/shared";
import {
  isRecord,
  isStringArray,
  isUsage,
  postJson,
  type TransportOptions,
} from "./post-json.js";

/** Options for creating a client-side ConstrueForm engine that fetches from a server endpoint. */
export interface ClientConstrueFormOptions extends TransportOptions {
  /** Optional field-type → component map forwarded via getComponents(). */
  components?: NonNullable<ConstrueFormConfig["components"]>;
  /** Server endpoint that accepts POST { prompt: string } and returns SerializableResolution. */
  endpoint: string;
  /** Model definitions used for UI rendering. Returned by getModels(). */
  models: Model[];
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
    (value.tierId === undefined || typeof value.tierId === "string") &&
    (value.usage === undefined || isUsage(value.usage)) &&
    (value.extras === undefined ||
      (isRecord(value.extras) &&
        Object.values(value.extras).every((v) => typeof v === "string")))
  );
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
  async function resolveIntent(
    prompt: string,
    resolveOptions: ResolveIntentOptions = {}
  ): Promise<IntentResolution> {
    const { signal, context } = resolveOptions;
    const payload = await postJson(
      options,
      context === undefined ? { prompt } : { prompt, context },
      signal
    );
    if (!isSerializableResolution(payload)) {
      throw new ConstrueFormError(
        "PARSE",
        "Server returned an invalid response"
      );
    }
    return deserializeResolution(payload);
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
