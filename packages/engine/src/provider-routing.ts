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

/** Parses an output envelope and returns its confidence; throws PARSE on malformed output. */
export function confidenceOf(output: AiProviderOutput): number {
  try {
    return parseStructuredOutput(output.data).confidence;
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
): Promise<TierResult<TChecked> & { tiered: boolean }> {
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
      tiered,
    })),
    input.signal,
    aborted
  );
}
