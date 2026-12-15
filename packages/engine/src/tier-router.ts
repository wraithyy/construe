import type { TierAttempt, TierEscalationReason } from "@construe/shared";
import { ConstrueFormError } from "@construe/shared";
import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  ConfidenceTier,
} from "./model.js";

type Usage = NonNullable<AiProviderOutput["usage"]>;

export interface TierResult<TChecked = undefined> {
  /** One entry per tier tried, in order. */
  attempts: TierAttempt[];
  /** Whatever the `check` callback returned for the accepted tier. */
  checked: TChecked;
  output: AiProviderOutput;
  tierId: string;
  /** Usage summed across every attempted tier, including failed ones that reported it. */
  usage?: Usage;
}

/**
 * Result of a tier `check`. `issue` is a soft failure (e.g. schema validation):
 * a non-final tier escalates, the final tier keeps the result.
 */
export interface TierCheck<TChecked> {
  issue?: TierEscalationReason;
  value: TChecked;
}

function addUsage(total: Usage | undefined, next: Usage | undefined) {
  if (!next) {
    return total;
  }
  if (!total) {
    return { ...next };
  }
  const cost =
    total.cost === undefined && next.cost === undefined
      ? undefined
      : (total.cost ?? 0) + (next.cost ?? 0);
  return {
    tokensIn: total.tokensIn + next.tokensIn,
    tokensOut: total.tokensOut + next.tokensOut,
    ...(cost !== undefined && { cost }),
  };
}

function reasonFor(err: unknown): TierEscalationReason {
  if (err instanceof ConstrueFormError) {
    if (err.code === "PARSE") {
      return "parse";
    }
    if (err.code === "UNKNOWN_MODEL") {
      return "unknown_model";
    }
  }
  return "error";
}

function isAbort(err: unknown, input: AiProviderInput): boolean {
  return (
    input.signal?.aborted === true ||
    (err instanceof ConstrueFormError && err.code === "ABORTED")
  );
}

interface TierEvaluation<TChecked> {
  checked?: TierCheck<TChecked> | undefined;
  confidence?: number;
  failure?: Pick<TierAttempt, "errorCode" | "reason">;
  /** Present whenever the provider returned, even if the output was then rejected. */
  output?: AiProviderOutput;
}

function failureOf(
  reason: TierEscalationReason,
  err: unknown
): Pick<TierAttempt, "errorCode" | "reason"> {
  return {
    reason,
    ...(err instanceof ConstrueFormError && { errorCode: err.code }),
  };
}

/** Calls one tier. Throws for aborts and for any failure of the final tier. */
async function evaluateTier<TChecked>(
  tier: ConfidenceTier,
  input: AiProviderInput,
  isLast: boolean,
  parseConfidence: (output: AiProviderOutput) => number,
  check?: (output: AiProviderOutput) => Promise<TierCheck<TChecked>>
): Promise<TierEvaluation<TChecked>> {
  let output: AiProviderOutput;
  try {
    output = await tier.provider.generateStructured(input);
  } catch (err) {
    if (isAbort(err, input) || isLast) {
      throw err;
    }
    return { failure: failureOf("error", err) };
  }
  try {
    const confidence = parseConfidence(output);
    return {
      output,
      confidence,
      checked: check ? await check(output) : undefined,
    };
  } catch (err) {
    if (isLast) {
      throw err;
    }
    return { output, failure: failureOf(reasonFor(err), err) };
  }
}

function softFailure<TChecked>(
  tier: ConfidenceTier,
  ev: TierEvaluation<TChecked>
): Pick<TierAttempt, "reason"> | undefined {
  if (ev.checked?.issue) {
    return { reason: ev.checked.issue };
  }
  if (
    tier.threshold !== undefined &&
    ev.confidence !== undefined &&
    ev.confidence < tier.threshold
  ) {
    return { reason: "low_confidence" };
  }
  return;
}

/** Lets `onError` account for the cost of tiers that ran before the final one failed. */
function withAccounting(
  err: unknown,
  attempts: TierAttempt[],
  usage: Usage | undefined
): unknown {
  if (attempts.length === 0) {
    return err;
  }
  const extra = { attempts: [...attempts], ...(usage && { usage }) };
  if (err instanceof ConstrueFormError) {
    return Object.assign(err, extra);
  }
  return new ConstrueFormError(
    "PROVIDER",
    err instanceof Error ? err.message : String(err),
    { cause: err, ...extra }
  );
}

/**
 * Tries tiers in order. A non-final tier is skipped (escalated) when its
 * provider throws, its output does not parse, `check` rejects it, or its
 * confidence is below `threshold`. The final tier's result or error is final.
 * Aborts are never escalated.
 */
export async function routeThroughTiers<TChecked = undefined>(
  tiers: ConfidenceTier[],
  input: AiProviderInput,
  parseConfidence: (output: AiProviderOutput) => number,
  check?: (output: AiProviderOutput) => Promise<TierCheck<TChecked>>
): Promise<TierResult<TChecked>> {
  const attempts: TierAttempt[] = [];
  let usage: Usage | undefined;

  // A custom provider may ignore `input.signal`, so the router checks it itself.
  const throwIfAborted = () => {
    if (input.signal?.aborted) {
      throw new ConstrueFormError("ABORTED", "Intent resolution aborted");
    }
  };

  for (const [i, tier] of tiers.entries()) {
    throwIfAborted();
    const isLast = i === tiers.length - 1;
    const startedAt = Date.now();
    let ev: TierEvaluation<TChecked>;
    try {
      ev = await evaluateTier(tier, input, isLast, parseConfidence, check);
    } catch (err) {
      throw withAccounting(err, attempts, usage);
    }
    usage = addUsage(usage, ev.output?.usage);
    throwIfAborted();

    const rejected = ev.failure ?? (isLast ? undefined : softFailure(tier, ev));
    attempts.push({
      tierId: tier.id,
      outcome: rejected ? "escalated" : "accepted",
      latencyMs: Date.now() - startedAt,
      ...(ev.confidence !== undefined && { confidence: ev.confidence }),
      ...rejected,
    });
    if (rejected) {
      continue;
    }
    return {
      output: ev.output as AiProviderOutput,
      tierId: tier.id,
      attempts,
      checked: ev.checked?.value as TChecked,
      ...(usage !== undefined && { usage }),
    };
  }

  // tiers array was empty — should not happen with validated config, but satisfy TS
  throw new Error("routeThroughTiers called with empty tiers array");
}

/** Runs a single provider through the same code path as one final tier. */
export function singleProviderTier(provider: AiProvider): ConfidenceTier[] {
  return [{ id: "default", provider }];
}
