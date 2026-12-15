import type { StandardSchemaV1 } from "./standard-schema.js";

export type InferSchemaOutput<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
> = StandardSchemaV1.InferOutput<TSchema>;

/** Why a tier's result was not accepted and the next tier was tried. */
export type TierEscalationReason =
  | "error"
  | "low_confidence"
  | "parse"
  | "unknown_model"
  | "validation";

/** One tier tried during resolution. Plain JSON; carries no error messages. */
export interface TierAttempt {
  confidence?: number;
  /** ConstrueFormError code when the tier failed with one. */
  errorCode?: string;
  latencyMs: number;
  outcome: "accepted" | "escalated";
  reason?: TierEscalationReason;
  tierId: string;
}

/** The resolved output of an intent resolution pass, including prefilled values and rule effects. */
export interface IntentResolution<
  TValues extends Record<string, unknown> = Record<string, unknown>,
> {
  /** Tiers tried in order, present only when the engine is configured with tiers. */
  attempts?: readonly TierAttempt[];
  confidence: number;
  fieldRelevance: Record<string, number>;
  hiddenFields: ReadonlySet<string>;
  latencyMs?: number;
  modelId: string;
  requiredFields: ReadonlySet<string>;
  tierId?: string;
  /** Summed over every attempted tier. */
  usage?: { cost?: number; tokensIn: number; tokensOut: number };
  validationIssues?: readonly StandardSchemaV1.Issue[];
  values: TValues;
}
