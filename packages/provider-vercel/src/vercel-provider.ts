import type {
  AiProvider,
  AiProviderInput,
  Model,
  ProviderPricing,
} from "@construe/engine";
import {
  DEFAULT_MAX_OUTPUT_TOKENS,
  ENVELOPE_JSON_SCHEMA,
  runProviderCall,
} from "@construe/engine";
import type { StandardSchemaV1 } from "@construe/shared";
import { isStandardSchema } from "@construe/shared";
import {
  generateObject,
  jsonSchema,
  type LanguageModel,
  type Schema,
} from "ai";

/**
 * A JSON Schema 7 fragment. We keep this minimal and structural rather than
 * pulling a JSON-Schema type dependency.
 */
export type JSONSchema = Record<string, unknown>;

export interface VercelProviderOptions {
  /**
   * Optional confidence used when the AI SDK result does not let us derive one
   * (the SDK does not return a calibrated confidence). Defaults to 0.8 on a
   * clean parse. See the confidence heuristic note below.
   */
  defaultConfidence?: number;
  /** Output-token cap sent as the AI SDK's `maxTokens`. Default 2048. */
  maxOutputTokens?: number;
  maxPromptLength?: number;
  /**
   * A Vercel AI SDK language model instance, e.g. `openai("gpt-4o-mini")` from
   * `@ai-sdk/openai`. The caller supplies it so this package stays
   * model-provider agnostic.
   */
  model: LanguageModel;
  /**
   * Price per million tokens. When set, `usage.cost` is filled from the token
   * counts the API reports.
   */
  pricing?: ProviderPricing;
  /** Total time budget; the in-flight request is aborted. The AI SDK keeps its own retry policy. */
  timeoutMs?: number;
  /**
   * Standard-Schema → AI-SDK bridge override.
   *
   * `generateObject` accepts a Zod schema (Zod implements Standard Schema) or a
   * JSON Schema via the SDK's `jsonSchema()` helper — not an arbitrary Standard
   * Schema, which is intentionally NOT introspectable in V1. When you want the
   * SDK to validate against your `Model.schema`, provide this function to derive
   * a JSON Schema for a given model. If omitted, the provider uses a built-in
   * JSON Schema describing the structured-output envelope
   * (`{ model, values, fieldRelevance, confidence }`).
   */
  toJSONSchema?: (model: Model) => JSONSchema;
}

interface StructuredOutput {
  confidence: number;
  fieldRelevance: Record<string, number>;
  model: string;
  values: Record<string, unknown>;
}

/**
 * Standard-Schema ↔ AI-SDK bridge.
 *
 * If the caller supplies `toJSONSchema`, derive a JSON Schema from the chosen
 * model and wrap it with `jsonSchema()`. Otherwise default to the envelope
 * schema. (A Standard Schema that also happens to be a Zod schema could be
 * passed straight to `generateObject`, but `Model.schema` validates form
 * values (not the structured-output envelope), so we never pass it directly.)
 */
function resolveSchema(
  model: Model | undefined,
  toJSONSchema: VercelProviderOptions["toJSONSchema"]
): Schema<StructuredOutput> {
  if (model && toJSONSchema) {
    const schema = toJSONSchema(model);
    // Touch the model schema to keep Standard Schema in the type graph and to
    // assert the engine contract holds for callers relying on it.
    if (model.schema && !isStandardSchema(model.schema as StandardSchemaV1)) {
      throw new Error("Vercel provider: model.schema is not a Standard Schema");
    }
    return jsonSchema<StructuredOutput>(schema);
  }
  return jsonSchema<StructuredOutput>(ENVELOPE_JSON_SCHEMA);
}

/**
 * Confidence heuristic. The AI SDK does not return a calibrated confidence, so
 * we derive one. Strategy:
 *   - Base confidence is the numeric `confidence` the model emitted (the engine
 *     parser guarantees it is present and within [0, 1]); if it is somehow
 *     missing/non-numeric we fall back to `defaultConfidence` (0.8).
 *   - We then penalise generation problems the SDK *does* surface:
 *       - a non-"stop" finishReason (e.g. "length", "content-filter") → ×0.5,
 *       - any warnings present → ×0.9.
 *   - The result is clamped to [0, 1].
 */
function deriveConfidence(
  parsed: StructuredOutput,
  finishReason: string | undefined,
  warnings: unknown[] | undefined,
  defaultConfidence: number
): number {
  let confidence =
    typeof parsed.confidence === "number"
      ? parsed.confidence
      : defaultConfidence;
  if (finishReason !== undefined && finishReason !== "stop") {
    confidence *= 0.5;
  }
  if (warnings && warnings.length > 0) {
    confidence *= 0.9;
  }
  return Math.max(0, Math.min(1, confidence));
}

export function vercelProvider(options: VercelProviderOptions): AiProvider {
  const defaultConfidence = options.defaultConfidence ?? 0.8;

  return {
    generateStructured: (input: AiProviderInput) =>
      runProviderCall(
        { ...options, name: "Vercel" },
        input,
        async ({ signal, systemPrompt }) => {
          const result = await generateObject({
            model: options.model,
            schema: resolveSchema(
              // A per-model schema would wrongly constrain `values` when the
              // model may pick any of several.
              input.models.length === 1 ? input.models[0] : undefined,
              options.toJSONSchema
            ),
            system: systemPrompt,
            prompt: input.prompt,
            abortSignal: signal,
            maxTokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
          });
          const parsed = result.object as StructuredOutput;
          // AI SDK v4 exposes usage as { promptTokens, completionTokens }.
          const tokensIn = result.usage?.promptTokens;
          const tokensOut = result.usage?.completionTokens;
          return {
            refused: result.finishReason === "content-filter",
            truncated: result.finishReason === "length",
            data: parsed,
            confidence: deriveConfidence(
              parsed,
              result.finishReason,
              result.warnings,
              defaultConfidence
            ),
            ...(typeof tokensIn === "number" &&
              typeof tokensOut === "number" &&
              (tokensIn > 0 || tokensOut > 0) && {
                usage: { tokensIn, tokensOut },
              }),
          };
        }
      ),
  };
}
