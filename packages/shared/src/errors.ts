import type { TierAttempt } from "./types.js";

export type ConstrueFormErrorCode =
  | "ABORTED"
  | "CONFIG"
  | "PARSE"
  | "PROMPT_TOO_LONG"
  | "PROVIDER"
  | "TIMEOUT"
  | "UNKNOWN_MODEL"
  | "VALIDATION";

export interface ConstrueFormErrorOptions extends ErrorOptions {
  /** Tiers tried before a routed resolution failed. */
  attempts?: readonly TierAttempt[];
  /** Usage summed over the tiers that reported it before the failure. */
  usage?: { cost?: number; tokensIn: number; tokensOut: number };
}

export class ConstrueFormError extends Error {
  readonly code: ConstrueFormErrorCode;
  readonly attempts?: readonly TierAttempt[];
  readonly usage?: { cost?: number; tokensIn: number; tokensOut: number };

  constructor(
    code: ConstrueFormErrorCode,
    message: string,
    options?: ConstrueFormErrorOptions
  ) {
    super(message, options);
    this.name = "ConstrueFormError";
    this.code = code;
    if (options?.attempts !== undefined) {
      this.attempts = options.attempts;
    }
    if (options?.usage !== undefined) {
      this.usage = options.usage;
    }
  }
}
