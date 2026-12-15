import { validateStandard } from "@construe/shared";
import type { ConstrueFormLabels } from "./labels.js";
import type { FormModel } from "./types.js";

export type SubmissionResult =
  | { ok: true; values: Record<string, unknown> }
  | {
      fieldErrors: Record<string, string>;
      formErrors: string[];
      ok: false;
    };

function isEmpty(value: unknown, type: string): boolean {
  if (value === undefined || value === null || value === "") {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (typeof value === "number") {
    return Number.isNaN(value);
  }
  // An unchecked required checkbox counts as missing, like native validation.
  return type === "boolean" && value === false;
}

function issueKey(
  path: ReadonlyArray<PropertyKey | { key: PropertyKey }> | undefined
): string | undefined {
  const segment = path?.[0];
  const raw =
    typeof segment === "object" && segment !== null ? segment.key : segment;
  return typeof raw === "string" ? raw : undefined;
}

function requiredErrors(
  model: FormModel,
  visible: Record<string, unknown>,
  hiddenFields: ReadonlySet<string>,
  requiredFields: ReadonlySet<string>,
  labels: ConstrueFormLabels
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of model.fields) {
    if (
      !hiddenFields.has(field.id) &&
      requiredFields.has(field.id) &&
      isEmpty(visible[field.id], field.type)
    ) {
      errors[field.id] = labels.required(field.label);
    }
  }
  return errors;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

const UNSAFE_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/**
 * Builds the payload from declared, visible field ids only. The values come
 * from model output and may carry arbitrary keys; NaN (a cleared number input)
 * counts as absent.
 */
export function pickFieldValues(
  model: FormModel,
  values: Record<string, unknown>,
  hiddenFields: ReadonlySet<string> = new Set()
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of model.fields) {
    const value = Object.hasOwn(values, field.id)
      ? values[field.id]
      : undefined;
    if (
      hiddenFields.has(field.id) ||
      UNSAFE_KEYS.has(field.id) ||
      value === undefined ||
      (typeof value === "number" && Number.isNaN(value))
    ) {
      continue;
    }
    out[field.id] = value;
  }
  return out;
}

function collectIssues(
  issues: readonly {
    message: string;
    path?: ReadonlyArray<PropertyKey | { key: PropertyKey }> | undefined;
  }[],
  hiddenFields: ReadonlySet<string>,
  visibleIds: ReadonlySet<string>,
  fieldErrors: Record<string, string>,
  formErrors: string[]
): void {
  for (const issue of issues) {
    const key = issueKey(issue.path);
    if (key !== undefined && hiddenFields.has(key)) {
      continue;
    }
    if (key === undefined || !visibleIds.has(key)) {
      // Nothing is rendered for an undeclared key, so surface it form-wide.
      formErrors.push(issue.message);
    } else if (!(key in fieldErrors)) {
      fieldErrors[key] = issue.message;
    }
  }
}

/**
 * Validates submitted values against live rules and the model schema.
 * Hidden fields are stripped from the values before validation and from the
 * result: the user cannot see them, so they must neither block submit nor leak
 * stale data to the consumer.
 */
export async function validateSubmission(
  model: FormModel,
  values: Record<string, unknown>,
  hiddenFields: ReadonlySet<string>,
  requiredFields: ReadonlySet<string>,
  labels: ConstrueFormLabels
): Promise<SubmissionResult> {
  const visible = pickFieldValues(model, values, hiddenFields);
  const visibleIds = new Set(
    model.fields.map((f) => f.id).filter((id) => !hiddenFields.has(id))
  );
  const fieldErrors = requiredErrors(
    model,
    visible,
    hiddenFields,
    requiredFields,
    labels
  );
  const formErrors: string[] = [];
  let parsed: Record<string, unknown> = visible;

  if (model.schema) {
    const result = await validateStandard(model.schema, visible);
    if (result.success) {
      // The schema's output (transforms, defaults, coercion) is the payload.
      parsed = Object.fromEntries(
        Object.entries(asRecord(result.value) ?? visible).filter(
          ([key]) => !hiddenFields.has(key)
        )
      );
    } else {
      // When every issue belongs to a hidden field, the raw visible values are
      // submitted (the only path that skips the schema's parsed output).
      collectIssues(
        result.issues,
        hiddenFields,
        visibleIds,
        fieldErrors,
        formErrors
      );
    }
  }

  if (Object.keys(fieldErrors).length > 0 || formErrors.length > 0) {
    return { fieldErrors, formErrors, ok: false };
  }
  return { ok: true, values: parsed };
}
