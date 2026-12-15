const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isUnit = (v: unknown): v is number =>
  typeof v === "number" && v >= 0 && v <= 1;

export interface ParsedIntentOutput {
  confidence: number;
  /** Raw and unvalidated; pass it through `restrictExtras` before use. */
  extras?: unknown;
  fieldRelevance: Record<string, number>;
  modelId: string;
  values: Record<string, unknown>;
}

export class StructuredOutputParseError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    super("Failed to parse AI structured output");
    this.name = "StructuredOutputParseError";
    this.cause = cause;
  }
}

/**
 * Validates the provider's output envelope. Hand-written on purpose: the
 * envelope has four fields, and a schema library here would be bundled into
 * every browser package that imports anything from the engine.
 */
export function parseStructuredOutput(raw: unknown): ParsedIntentOutput {
  const fail = (reason: string): never => {
    throw new StructuredOutputParseError(reason);
  };
  if (!isRecord(raw)) {
    return fail("output is not an object");
  }
  const { model, confidence } = raw;
  // Only `undefined` defaults; `null` is malformed and must be rejected.
  const values = raw.values === undefined ? {} : raw.values;
  const fieldRelevance =
    raw.fieldRelevance === undefined ? {} : raw.fieldRelevance;
  if (typeof model !== "string" || model.length === 0) {
    return fail("model must be a non-empty string");
  }
  if (!isUnit(confidence)) {
    return fail("confidence must be a number between 0 and 1");
  }
  if (!isRecord(values)) {
    return fail("values must be an object");
  }
  if (
    !(isRecord(fieldRelevance) && Object.values(fieldRelevance).every(isUnit))
  ) {
    return fail("fieldRelevance must map field ids to numbers between 0 and 1");
  }
  return {
    modelId: model,
    values,
    fieldRelevance: fieldRelevance as Record<string, number>,
    confidence,
    // Never validated here: malformed extras must not fail a resolution.
    ...(raw.extras !== undefined && { extras: raw.extras }),
  };
}

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/i;

/**
 * Parses the raw text of a model reply into JSON, tolerating a markdown code
 * fence or prose around the object. Throws SyntaxError when nothing parses.
 */
export function parseModelText(text: string): unknown {
  const trimmed = text.trim();
  const fenced = FENCE_RE.exec(trimmed)?.[1]?.trim();
  const candidate = fenced ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch (err) {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw err;
  }
}
