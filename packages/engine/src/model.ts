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

export interface AiProviderInput {
  context?: Record<string, unknown>;
  models: Model[];
  prompt: string;
  /** Cancels the in-flight provider request when aborted. */
  signal?: AbortSignal;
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
