import type { StandardSchemaV1 } from "@construe/shared";

/**
 * Data-level extraction descriptor for a single field. Domain-agnostic: it carries
 * only what an AI provider needs to build a prompt (an identifier and an optional
 * human description). UI concerns (label, type, options) live in downstream packages
 * via types that extend `BaseField`.
 */
export interface BaseField {
  description?: string;
  id: string;
}

export type RuleEffect = "show" | "hide" | "require" | "unrequire";

export interface RuleCondition {
  field: string;
  /**
   * How `value` is compared with the field's current value. Default "eq"
   * (strict equality). For "in" and "notIn", `value` is an array of candidates.
   */
  operator?: "eq" | "in" | "notIn";
  value: unknown;
}

export interface RuleAction {
  effect: RuleEffect;
  target: string;
}

export interface Rule {
  then: RuleAction;
  when: RuleCondition;
}

/**
 * Optional task re-framing for non-form domains. Lets a provider describe a
 * different role and a different meaning for `values` while keeping the output
 * envelope ({ model, values, fieldRelevance, confidence }) unchanged.
 */
export interface ModelTask {
  /** Tells the model to return an empty `fieldRelevance`, for tasks that never read it. */
  omitFieldRelevance?: boolean;
  /** One-line role description, replaces the default assistant role line. e.g. "You are a query-building assistant." */
  role?: string;
  /** Instruction describing the JSON to place in `values` (replaces the default field-extraction instructions). */
  valuesInstruction: string;
}

/**
 * Generic model definition. Domain-agnostic over both its validation schema and its
 * field descriptor type, so consumers such as form packages or query layers
 * can narrow `TField` to a richer shape while reusing the engine kernel.
 */
export interface Model<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
  TField extends BaseField = BaseField,
> {
  description: string;
  fields: TField[];
  id: string;
  label: string;
  rules: Rule[];
  schema?: TSchema;
  /**
   * Optional task re-framing for non-form domains. When present, providers use
   * it to describe WHAT to put in `values` instead of the default form
   * value-extraction instructions. The output envelope
   * ({ model, values, fieldRelevance, confidence }) is unchanged. When absent,
   * providers keep the default form behavior.
   */
  task?: ModelTask;
  useCases: string[];
}

/**
 * An extra output the model produces next to the resolution: a short text
 * (e.g. a hint for the user) or one value of a closed set (e.g. a route).
 * Declared by the developer on the server; the instruction never comes from
 * the client.
 */
export interface ExtraDefinition {
  /** Key of the value in the result's `extras`. */
  id: string;
  /** What the model should put there. */
  instruction: string;
  /** Longest accepted text; longer replies are truncated. Default 280. */
  maxLength?: number;
  /** Allowed values; required when `type` is "enum". */
  options?: string[];
  /** Default "text". Use "enum" for anything code branches on. */
  type?: "enum" | "text";
}

export interface AiProviderInput {
  context?: Record<string, unknown>;
  /** Extra outputs to request in the same call. */
  extras?: ExtraDefinition[];
  /** Longest JSON kept per context section of the prompt. Default 2000. */
  maxContextChars?: number;
  models: Model[];
  prompt: string;
  /**
   * Context supplied by the application server (never by the client), e.g. the
   * signed-in customer's profile. Shown to the model in its own section.
   */
  serverContext?: Record<string, unknown>;
  /** Cancels the in-flight provider request when aborted. */
  signal?: AbortSignal;
  /** Task re-framing for the whole call; takes precedence over a model's own `task`. */
  task?: ModelTask;
}

export interface AiProviderOutput {
  confidence: number;
  data: unknown;
  usage?: {
    tokensIn: number;
    tokensOut: number;
    cost?: number;
  };
}

/** Contract for AI providers that generate structured output from natural language. */
export interface AiProvider {
  generateStructured(input: AiProviderInput): Promise<AiProviderOutput>;
}

export interface ConfidenceTier {
  id: string;
  provider: AiProvider;
  threshold?: number;
}

export interface RuleEngineResult {
  hiddenFields: ReadonlySet<string>;
  requiredFields: ReadonlySet<string>;
}

/** Type-safe helper that returns the model definition unchanged (enables generic type inference). */
export function defineModel<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
  TField extends BaseField = BaseField,
>(def: Model<TSchema, TField>): Model<TSchema, TField> {
  return def;
}

export type { IntentResolution } from "@construe/shared";
