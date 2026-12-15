import type {
  AiProviderInput,
  AiProviderOutput,
  Model,
  ModelTask,
  TierCheck,
} from "@construe/engine";
import {
  parseStructuredOutput,
  resolveWithProviders,
  sanitizePromptString,
  validateProviderRouting,
} from "@construe/engine";
import { ConstrueFormError } from "@construe/shared";
import type {
  ConstrueQueryConfig,
  ConstrueQueryEngine,
  DroppedClause,
  DroppedReason,
  QueryField,
  QueryFilter,
  QueryModel,
  QueryOperator,
  QuerySort,
  QuerySpec,
} from "./types.js";

const ALL_OPERATORS: readonly QueryOperator[] = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "contains",
  "startsWith",
  "between",
];

/** Default operator set per field type when a field omits `operators`. */
export function defaultOperatorsForType(
  type: QueryField["type"]
): QueryOperator[] {
  switch (type) {
    case "string":
      return ["eq", "neq", "contains", "startsWith", "in"];
    case "number":
      return ["eq", "neq", "gt", "gte", "lt", "lte", "between", "in"];
    case "date":
      return ["eq", "neq", "gt", "gte", "lt", "lte", "between"];
    case "boolean":
      return ["eq", "neq"];
    case "enum":
      return ["eq", "neq", "in"];
    default:
      return ALL_OPERATORS.slice();
  }
}

const DEFAULT_QUERY_TASK: ModelTask = {
  role: "You are a query-building assistant that translates natural language into a structured query specification.",
  valuesInstruction: [
    "`values` must be an object of the shape:",
    '{ "filters": [{ "field": <field id>, "operator": <allowed op>, "value": <comparison value> }],',
    '  "sort": [{ "field": <field id>, "direction": "asc" | "desc" }] }.',
    "Only use the field ids listed in the model. Only use operators allowed for each field",
    "(see each field's description). Omit any filter you cannot confidently determine.",
    'For the "in" operator provide an array value; for "between" provide a two-element [min, max] array.',
  ].join(" "),
};

/** Enriches a field's description with type/operator/enum constraints. */
function enrichFieldDescription(field: QueryField): QueryField {
  const operators = field.operators ?? defaultOperatorsForType(field.type);
  const enumPart =
    field.type === "enum" && field.enumValues
      ? `; values: ${field.enumValues.join(", ")}`
      : "";
  const constraint = `(type: ${field.type}; operators: ${operators.join(
    ", "
  )}${enumPart})`;
  const base = field.description ? `${field.description} ` : "";
  return { ...field, description: `${base}${constraint}` };
}

/**
 * Builds an augmented copy of the query model (immutably): injects a default
 * query `task` when absent and enriches each field's description with the
 * constraints the generic provider prompt surfaces.
 */
function augmentModel(model: QueryModel): QueryModel {
  return {
    ...model,
    task: model.task ?? DEFAULT_QUERY_TASK,
    fields: model.fields.map(enrichFieldDescription),
  };
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) {
    return 0;
  }
  return Math.min(1, Math.max(0, n));
}

// Date.parse alone accepts things like "1" or "March 7"; require real ISO 8601.
const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

function isIsoDateString(value: unknown): boolean {
  return (
    typeof value === "string" &&
    ISO_DATE_RE.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/** Type check for a scalar value against the field's primitive type. */
function isValidScalar(value: unknown, field: QueryField): boolean {
  switch (field.type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && !Number.isNaN(value);
    case "boolean":
      return typeof value === "boolean";
    case "date":
      return isIsoDateString(value);
    case "enum":
      return (
        typeof value === "string" &&
        (field.enumValues?.includes(value) ?? false)
      );
    default:
      return false;
  }
}

// Bounds what a hostile model reply or URL can force into SQL.
const MAX_IN_VALUES = 100;
const MAX_FILTERS = 20;
const MAX_SORTS = 5;
const MAX_CONFIDENCE_WHEN_DROPPED = 0.5;

/** Validates the value shape for a given operator + field. */
function isValidFilterValue(
  value: unknown,
  operator: QueryOperator,
  field: QueryField
): boolean {
  if (operator === "in") {
    return (
      Array.isArray(value) &&
      value.length > 0 &&
      value.length <= MAX_IN_VALUES &&
      value.every((v) => isValidScalar(v, field))
    );
  }
  if (operator === "between") {
    return (
      Array.isArray(value) &&
      value.length === 2 &&
      value.every((v) => isValidScalar(v, field))
    );
  }
  if (operator === "contains" || operator === "startsWith") {
    // String matchers only make sense on string-ish values.
    return typeof value === "string";
  }
  return isValidScalar(value, field);
}

function allowedOperators(field: QueryField): QueryOperator[] {
  return field.operators ?? defaultOperatorsForType(field.type);
}

function isQueryOperator(value: unknown): value is QueryOperator {
  return (
    typeof value === "string" &&
    (ALL_OPERATORS as readonly string[]).includes(value)
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const MAX_DROPPED_FIELD_LENGTH = 64;

function droppedField(raw: unknown): string | undefined {
  if (!isPlainObject(raw) || typeof raw.field !== "string") {
    return;
  }
  return sanitizePromptString(raw.field).slice(0, MAX_DROPPED_FIELD_LENGTH);
}

type Checked<T> = { ok: true; value: T } | { ok: false; reason: DroppedReason };

function checkFilter(
  raw: unknown,
  byId: Map<string, QueryField>
): Checked<QueryFilter> {
  if (!isPlainObject(raw) || typeof raw.field !== "string") {
    return { ok: false, reason: "invalid_clause" };
  }
  const { field: fieldId, operator, value } = raw;
  const field = byId.get(fieldId);
  if (!field || field.filterable === false) {
    return { ok: false, reason: "unknown_field" };
  }
  if (
    !(isQueryOperator(operator) && allowedOperators(field).includes(operator))
  ) {
    return { ok: false, reason: "operator_not_allowed" };
  }
  if (!isValidFilterValue(value, operator, field)) {
    return { ok: false, reason: "invalid_value" };
  }
  return { ok: true, value: { field: fieldId, operator, value } };
}

function checkSort(
  raw: unknown,
  byId: Map<string, QueryField>
): Checked<QuerySort> {
  if (!isPlainObject(raw) || typeof raw.field !== "string") {
    return { ok: false, reason: "invalid_clause" };
  }
  const { field: fieldId, direction } = raw;
  const field = byId.get(fieldId);
  if (!field || field.sortable === false) {
    return { ok: false, reason: "unknown_field" };
  }
  if (direction !== "asc" && direction !== "desc") {
    return { ok: false, reason: "invalid_direction" };
  }
  return { ok: true, value: { field: fieldId, direction } };
}

function validateList<T>(
  raw: unknown,
  kind: DroppedClause["kind"],
  max: number,
  check: (raw: unknown) => Checked<T>
): { dropped: DroppedClause[]; valid: T[] } {
  const valid: T[] = [];
  const dropped: DroppedClause[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const r = check(item);
    const field = droppedField(item);
    if (!r.ok) {
      dropped.push({
        kind,
        reason: r.reason,
        ...(field !== undefined && { field }),
      });
    } else if (valid.length < max) {
      valid.push(r.value);
    } else {
      dropped.push({
        kind,
        reason: "limit_exceeded",
        ...(field !== undefined && { field }),
      });
    }
  }
  return { valid, dropped };
}

/**
 * Build a validated {@link QuerySpec} from the raw, untrusted `values` the LLM
 * produced. THIS is the safety guarantee: nothing from the model reaches the
 * appliers without passing the field/operator/type whitelist.
 */
function buildQuerySpec(
  values: Record<string, unknown>,
  confidence: number,
  model: QueryModel
): QuerySpec {
  const byId = new Map(model.fields.map((f) => [f.id, f]));

  const f = validateList(values.filters, "filter", MAX_FILTERS, (r) =>
    checkFilter(r, byId)
  );
  const s = validateList(values.sort, "sort", MAX_SORTS, (r) =>
    checkSort(r, byId)
  );
  const dropped = [...f.dropped, ...s.dropped];

  // A silently narrowed query is less trustworthy than the model claimed.
  const spec: QuerySpec = {
    filters: f.valid,
    confidence:
      dropped.length > 0
        ? Math.min(clamp01(confidence), MAX_CONFIDENCE_WHEN_DROPPED)
        : clamp01(confidence),
  };
  if (s.valid.length > 0) {
    spec.sort = s.valid;
  }
  if (dropped.length > 0) {
    spec.dropped = dropped;
  }
  return spec;
}

const MAX_ERROR_ID_LENGTH = 64;

/** Returns the configured models; throws CONFIG unless exactly one of `model` and `models` is usable. */
function configuredModels(config: ConstrueQueryConfig): QueryModel[] {
  if ((config.model === undefined) === (config.models === undefined)) {
    throw new ConstrueFormError(
      "CONFIG",
      "provide either model or models, not both"
    );
  }
  const models = config.models ?? (config.model ? [config.model] : []);
  if (models.length === 0) {
    throw new ConstrueFormError("CONFIG", "models must not be empty");
  }
  if (new Set(models.map((m) => m.id)).size !== models.length) {
    throw new ConstrueFormError("CONFIG", "model ids must be unique");
  }
  return models;
}

/**
 * Validate any untrusted spec-shaped value (URL, browser request, storage)
 * with exactly the whitelist, caps and `dropped` reporting applied to LLM
 * output. `confidence` is clamped to 0..1 and defaults to 1 (no model was
 * involved); a non-object input yields an empty spec.
 */
export function validateQuerySpec(raw: unknown, model: QueryModel): QuerySpec {
  const values = isPlainObject(raw) ? raw : {};
  const confidence =
    typeof values.confidence === "number" ? values.confidence : 1;
  return buildQuerySpec(values, confidence, model);
}

/**
 * Create a natural-language query engine bound to one {@link QueryModel}, or
 * to several, in which case the provider picks the matching one.
 *
 * Reuses `@construe/engine` end-to-end: the augmented models are sent through
 * the configured provider (or `routeThroughTiers` when `tiers` are set), the
 * output envelope is parsed by `parseStructuredOutput`, and the resulting
 * `values` are whitelist-validated against the matched model into a safe
 * {@link QuerySpec}.
 */
export function createConstrueQuery(
  config: ConstrueQueryConfig
): ConstrueQueryEngine {
  validateProviderRouting(config);

  const models = configuredModels(config);
  const byId = new Map(models.map((m) => [m.id, m]));
  const augmentedModels: Model[] = models.map(augmentModel);
  // With one model there is nothing to choose, so the id the provider echoes is ignored.
  const onlyModel = models.length === 1 ? models[0] : undefined;

  // Runs per tier, so naming an unregistered model escalates like in the form engine.
  const matchModel = (
    output: AiProviderOutput
  ): Promise<TierCheck<QueryModel>> => {
    if (onlyModel) {
      return Promise.resolve({ value: onlyModel });
    }
    const { modelId } = parseStructuredOutput(output.data);
    const model = byId.get(modelId);
    if (!model) {
      return Promise.reject(
        new ConstrueFormError(
          "UNKNOWN_MODEL",
          `Unknown model "${sanitizePromptString(modelId).slice(0, MAX_ERROR_ID_LENGTH)}" returned by provider`
        )
      );
    }
    return Promise.resolve({ value: model });
  };

  const resolve: ConstrueQueryEngine["resolve"] = async (input, options) => {
    const aiInput: AiProviderInput = {
      prompt: input,
      models: augmentedModels,
      ...(options?.signal !== undefined && { signal: options.signal }),
      ...(options?.context !== undefined && { context: options.context }),
    };
    // Same escalation path as the form engine: errors and malformed output
    // on a non-final tier move on to the next tier.
    const {
      output,
      confidence,
      checked: model,
      usage,
    } = await resolveWithProviders(config, aiInput, matchModel);
    const parsed = parseStructuredOutput(output.data);
    return {
      modelId: model.id,
      spec: buildQuerySpec(parsed.values, confidence, model),
      ...(usage !== undefined && { usage }),
    };
  };

  return {
    resolve,
    parse: async (input, options) => (await resolve(input, options)).spec,
  };
}
