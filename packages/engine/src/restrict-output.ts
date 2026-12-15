import type { BaseField, Model } from "./model.js";

/** Longest string value accepted from a model; longer values are dropped. */
export const MAX_VALUE_STRING_LENGTH = 10_000;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const STRING_TYPES = new Set([
  "text",
  "textarea",
  "email",
  "phone",
  "date",
  "select",
]);

function optionValues(field: BaseField): Set<string> | undefined {
  if (!("options" in field && Array.isArray(field.options))) {
    return;
  }
  return new Set(
    (field.options as Array<{ value?: unknown } | string>).map((o) =>
      String(typeof o === "object" && o !== null ? o.value : o)
    )
  );
}

function isShortString(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_VALUE_STRING_LENGTH;
}

/** Whether a model-supplied value can plausibly belong to the field. */
function fitsField(field: BaseField, value: unknown): boolean {
  const type = "type" in field ? field.type : undefined;
  const options = optionValues(field);
  if (type === "number") {
    return typeof value === "number" && Number.isFinite(value);
  }
  if (type === "boolean") {
    return typeof value === "boolean";
  }
  if (type === "multiselect") {
    return (
      Array.isArray(value) &&
      value.every((v) => isShortString(v) && (!options || options.has(v)))
    );
  }
  if (typeof type === "string" && STRING_TYPES.has(type)) {
    return (
      isShortString(value) &&
      (type !== "select" || !options || options.has(value))
    );
  }
  // Untyped field: any JSON value except an oversized string.
  return typeof value !== "string" || isShortString(value);
}

/**
 * Rebuilds `values` and `fieldRelevance` from the selected model's declared
 * field ids, so a model reply cannot inject keys the host never defined.
 * Models with a `task` return a non-field-keyed `values` (e.g. query specs) and
 * are left to their own validation.
 */
export function restrictToFields(
  model: Model,
  values: Record<string, unknown>,
  fieldRelevance: Record<string, number>
): { fieldRelevance: Record<string, number>; values: Record<string, unknown> } {
  if (model.task) {
    return { values, fieldRelevance };
  }
  const outValues: Record<string, unknown> = {};
  const outRelevance: Record<string, number> = {};
  for (const field of model.fields) {
    if (FORBIDDEN_KEYS.has(field.id)) {
      continue;
    }
    if (Object.hasOwn(values, field.id) && fitsField(field, values[field.id])) {
      outValues[field.id] = values[field.id];
    }
    if (Object.hasOwn(fieldRelevance, field.id)) {
      outRelevance[field.id] = fieldRelevance[field.id] as number;
    }
  }
  return { values: outValues, fieldRelevance: outRelevance };
}
