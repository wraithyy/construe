import { ConstrueFormError } from "@construe/shared";
import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  ConfidenceTier,
} from "./model.js";
import { abortable } from "./provider-call.js";
import { parseStructuredOutput } from "./structured-output-parser.js";
import {
  routeThroughTiers,
  singleProviderTier,
  type TierCheck,
  type TierResult,
} from "./tier-router.js";

/** The mutually exclusive provider/tiers pair shared by engine and query configs. */
export interface ProviderRouting {
  provider?: AiProvider | undefined;
  tiers?: ConfidenceTier[] | undefined;
}

/** Throws CONFIG unless exactly one of `provider` and non-empty `tiers` is set. */
export function validateProviderRouting(config: ProviderRouting): void {
  const hasProvider = config.provider !== undefined;
  const hasTiers = config.tiers !== undefined && config.tiers.length > 0;
  if (!(hasProvider || hasTiers)) {
    throw new ConstrueFormError("CONFIG", "provide either provider or tiers");
  }
  if (hasProvider && hasTiers) {
    throw new ConstrueFormError(
      "CONFIG",
      "provide either provider or tiers, not both"
    );
  }
}

/**
 * Parses an output envelope and returns its confidence; throws PARSE on
 * malformed output. When the provider reports its own (lower) confidence, e.g.
 * after a truncated reply, the lower of the two wins so it can trigger escalation.
 */
export function confidenceOf(output: AiProviderOutput): number {
  try {
    const own = parseStructuredOutput(output.data).confidence;
    return typeof output.confidence === "number" &&
      Number.isFinite(output.confidence)
      ? Math.min(own, output.confidence)
      : own;
  } catch (err) {
    throw new ConstrueFormError(
      "PARSE",
      "Failed to parse AI structured output",
      { cause: err }
    );
  }
}

/**
 * Calls the configured provider or tier chain. Rejects with ABORTED as soon as
 * `input.signal` aborts, even if a custom provider ignores the signal.
 */
export function resolveWithProviders<TChecked = undefined>(
  config: ProviderRouting,
  input: AiProviderInput,
  check?: (output: AiProviderOutput) => Promise<TierCheck<TChecked>>
): Promise<TierResult<TChecked> & { confidence: number; tiered: boolean }> {
  const tiered = config.tiers !== undefined && config.tiers.length > 0;
  let tiers = config.tiers;
  if (!tiered && config.provider) {
    tiers = singleProviderTier(config.provider);
  }
  if (!tiers) {
    return Promise.reject(
      new ConstrueFormError("PROVIDER", "No provider configured")
    );
  }
  const aborted = () =>
    new ConstrueFormError("ABORTED", "Intent resolution aborted");
  if (input.signal?.aborted) {
    return Promise.reject(aborted());
  }
  return abortable(
    routeThroughTiers(tiers, input, confidenceOf, check).then((r) => ({
      ...r,
      confidence: confidenceOf(r.output),
      tiered,
    })),
    input.signal,
    aborted
  );
}
