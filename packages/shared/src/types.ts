import type { StandardSchemaV1 } from "./standard-schema.js";

export type InferSchemaOutput<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
> = StandardSchemaV1.InferOutput<TSchema>;

/** The resolved output of an intent resolution pass, including prefilled values and rule effects. */
export interface IntentResolution<
  TValues extends Record<string, unknown> = Record<string, unknown>,
> {
  confidence: number;
  fieldRelevance: Record<string, number>;
  hiddenFields: ReadonlySet<string>;
  latencyMs?: number;
  modelId: string;
  requiredFields: ReadonlySet<string>;
  tierId?: string;
  usage?: { cost?: number; tokensIn: number; tokensOut: number };
  validationIssues?: readonly StandardSchemaV1.Issue[];
  values: TValues;
}
