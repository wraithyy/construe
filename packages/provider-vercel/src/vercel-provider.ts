import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  BaseField,
  Model,
} from "@construe/engine";
import {
  parseStructuredOutput,
  StructuredOutputParseError,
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
  maxPromptLength?: number;
  /**
   * A Vercel AI SDK language model instance, e.g. `openai("gpt-4o-mini")` from
   * `@ai-sdk/openai`. The caller supplies it so this package stays
   * model-provider agnostic.
   */
  model: LanguageModel;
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

function sanitizePromptString(value: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: intentional control-char strip
  return value.replace(/[\r\n\t]/g, " ").replace(/[\u0000-\u001F\u007F]/g, "");
}

function buildFieldDescription(field: BaseField): string {
  const parts: string[] = [`  - id: ${sanitizePromptString(field.id)}`];

  if ("label" in field && typeof field.label === "string") {
    parts.push(`    label: ${sanitizePromptString(field.label)}`);
  }

  if ("type" in field && typeof field.type === "string") {
    parts.push(`    type: ${field.type}`);
  }

  if ("required" in field) {
    parts.push(`    required: ${field.required === true ? "true" : "false"}`);
  }

  if (field.description) {
    parts.push(`    description: ${sanitizePromptString(field.description)}`);
  }

  if ("type" in field && "options" in field) {
    const fieldType = field.type as string;
    if (
      (fieldType === "select" || fieldType === "multiselect") &&
      "options" in field &&
      Array.isArray(field.options)
    ) {
      const opts = field.options as Array<{ value: string }>;
      const optionValues = opts
        .map((o) => sanitizePromptString(o.value))
        .join(", ");
      parts.push(`    options: [${optionValues}]`);
    }
  }

  return parts.join("\n");
}

function buildModelDescription(model: Model): string {
  const fieldLines = model.fields.map(buildFieldDescription).join("\n");
  return [
    `Model id: ${sanitizePromptString(model.id)}`,
    `  label: ${sanitizePromptString(model.label)}`,
    `  description: ${sanitizePromptString(model.description)}`,
    `  useCases: ${model.useCases.map(sanitizePromptString).join(", ")}`,
    "  fields:",
    fieldLines,
  ].join("\n");
}

const DEFAULT_ROLE_LINE =
  "You are a form-selection and data-extraction assistant. Your job is to analyse the user's natural language input and return a JSON object that tells a form system which form to show and what to pre-fill.";

const DEFAULT_VALUES_INSTRUCTION = `extract values from the user's message for every field you can. Keys are field ids. Rules:
    - dates → ISO 8601 string (YYYY-MM-DD)
    - booleans → true or false (not strings)
    - select/multiselect → use exact option values listed above
    - numbers → numeric type, not strings
    - omit a field entirely if you cannot determine its value`;

function buildSystemPrompt(models: Model[]): string {
  const modelDescriptions = models.map(buildModelDescription).join("\n\n");

  const taskModel = models.find((m) => m.task);
  const roleLine = taskModel?.task?.role ?? DEFAULT_ROLE_LINE;
  const valuesInstruction =
    taskModel?.task?.valuesInstruction ?? DEFAULT_VALUES_INSTRUCTION;

  return `${roleLine}

## Available models

${modelDescriptions}

## Output format

Return ONLY valid JSON (no markdown, no explanations) with exactly this shape:
{
  "model": "<model_id>",
  "values": {},
  "fieldRelevance": {},
  "confidence": 0.0
}

## Instructions

- "model": choose the model id whose description and useCases best match the user's intent.
- "values": ${valuesInstruction}
- "fieldRelevance": for every field in the chosen model, assign a relevance score between 0 and 1 indicating how relevant/applicable that field is given the user's input.
- "confidence": a number between 0 and 1 representing your overall confidence in the model selection and extracted values.`;
}

/**
 * The structured-output envelope schema, expressed as a JSON Schema and wrapped
 * with the AI SDK's `jsonSchema()` helper. This is the default schema passed to
 * `generateObject` and matches the shape every Construe provider returns.
 */
function envelopeSchema(): Schema<StructuredOutput> {
  return jsonSchema<StructuredOutput>({
    type: "object",
    properties: {
      model: { type: "string" },
      values: { type: "object", additionalProperties: true },
      fieldRelevance: {
        type: "object",
        additionalProperties: { type: "number" },
      },
      confidence: { type: "number" },
    },
    required: ["model", "values", "fieldRelevance", "confidence"],
    additionalProperties: false,
  });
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
  return envelopeSchema();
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
  const maxPromptLength = options.maxPromptLength ?? 2000;
  const defaultConfidence = options.defaultConfidence ?? 0.8;

  return {
    async generateStructured(
      input: AiProviderInput
    ): Promise<AiProviderOutput> {
      if (input.prompt.length > maxPromptLength) {
        throw new Error(
          `Vercel provider: prompt exceeds maxPromptLength (${input.prompt.length} > ${maxPromptLength})`
        );
      }

      const systemPrompt = buildSystemPrompt(input.models);
      const schema = resolveSchema(input.models[0], options.toJSONSchema);

      let result: {
        object: StructuredOutput;
        usage?:
          | { promptTokens?: number; completionTokens?: number }
          | undefined;
        finishReason?: string | undefined;
        warnings?: unknown[] | undefined;
      };
      try {
        result = await generateObject({
          model: options.model,
          schema,
          system: systemPrompt,
          prompt: input.prompt,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Vercel provider error: ${message}`);
      }

      try {
        parseStructuredOutput(result.object);
      } catch (err) {
        if (err instanceof StructuredOutputParseError) {
          throw new Error(
            `Vercel provider returned malformed structured output: ${err.message}`
          );
        }
        throw err;
      }

      const parsed = result.object;

      const confidence = deriveConfidence(
        parsed,
        result.finishReason,
        result.warnings,
        defaultConfidence
      );

      const baseOutput: AiProviderOutput = {
        confidence,
        data: parsed,
      };

      // AI SDK v4 exposes usage as { promptTokens, completionTokens }.
      const tokensIn = result.usage?.promptTokens;
      const tokensOut = result.usage?.completionTokens;
      if (
        typeof tokensIn === "number" &&
        typeof tokensOut === "number" &&
        (tokensIn > 0 || tokensOut > 0)
      ) {
        return { ...baseOutput, usage: { tokensIn, tokensOut } };
      }

      return baseOutput;
    },
  };
}
