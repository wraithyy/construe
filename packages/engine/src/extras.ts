import { ConstrueFormError } from "@construe/shared";
import type { ExtraDefinition } from "./model.js";
import { DEFAULT_EXTRA_MAX_LENGTH, sanitizePromptString } from "./prompt.js";

export { DEFAULT_EXTRA_MAX_LENGTH } from "./prompt.js";

const FORBIDDEN_IDS = new Set(["__proto__", "constructor", "prototype"]);

function fail(message: string): never {
  throw new ConstrueFormError("CONFIG", message);
}

function validateOne(def: ExtraDefinition): void {
  if (!def.id) {
    fail("Extra definition has an empty id");
  }
  if (FORBIDDEN_IDS.has(def.id)) {
    fail(`Extra id "${def.id}" is not allowed`);
  }
  if (def.instruction.trim() === "") {
    fail(`Extra "${def.id}" has an empty instruction`);
  }
  if (def.type === "enum" && !def.options?.length) {
    fail(`Extra "${def.id}" is an enum and needs non-empty options`);
  }
  if (
    def.maxLength !== undefined &&
    !(Number.isInteger(def.maxLength) && def.maxLength > 0)
  ) {
    fail(`Extra "${def.id}" maxLength must be a positive integer`);
  }
}

/** Rejects malformed extra definitions at configuration time. */
export function validateExtraDefinitions(
  defs: ExtraDefinition[] | undefined
): void {
  const seen = new Set<string>();
  for (const def of defs ?? []) {
    validateOne(def);
    if (seen.has(def.id)) {
      fail(`Duplicate extra id "${def.id}"`);
    }
    seen.add(def.id);
  }
}

function isPlainObject(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

// Invisible and direction-changing characters let a steered model make a hint
// read differently from what it says (zero-width, bidi overrides, BOM).
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/** Returns the cleaned value, or undefined when it must be dropped. */
function restrictOne(def: ExtraDefinition, value: unknown): string | undefined {
  if (typeof value !== "string") {
    return;
  }
  if (def.type === "enum") {
    return def.options?.includes(value) ? value : undefined;
  }
  const cleaned = sanitizePromptString(value)
    .replace(INVISIBLE_RE, "")
    .trim()
    .slice(0, def.maxLength ?? DEFAULT_EXTRA_MAX_LENGTH);
  return cleaned === "" ? undefined : cleaned;
}

/**
 * Rebuilds extras from declared ids only; model output is untrusted, so
 * undeclared keys, wrong types and off-list enum values are dropped silently.
 */
export function restrictExtras(
  defs: ExtraDefinition[] | undefined,
  raw: unknown
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isPlainObject(raw)) {
    return out;
  }
  for (const def of defs ?? []) {
    // hasOwn keeps inherited and prototype keys out of the result.
    if (FORBIDDEN_IDS.has(def.id) || !Object.hasOwn(raw, def.id)) {
      continue;
    }
    const value = restrictOne(def, raw[def.id]);
    if (value !== undefined) {
      out[def.id] = value;
    }
  }
  return out;
}
