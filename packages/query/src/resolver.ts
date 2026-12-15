import type {
  AiProviderInput,
  AiProviderOutput,
  Model,
  ModelTask,
} from "@construe/engine";
import { parseStructuredOutput, routeThroughTiers } from "@construe/engine";
import { ConstrueFormError } from "@construe/shared";
import type {
  ConstrueQueryConfig,
  ConstrueQueryEngine,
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

function extractConfidence(output: AiProviderOutput): number {
  return parseStructuredOutput(output.data).confidence;
}

function validateConfig(config: ConstrueQueryConfig): void {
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

async function fetchProviderOutput(
  config: ConstrueQueryConfig,
  input: AiProviderInput
): Promise<AiProviderOutput> {
  if (config.tiers && config.tiers.length > 0) {
    const result = await routeThroughTiers(
      config.tiers,
      input,
      extractConfidence
    );
    return result.output;
  }
  if (!config.provider) {
    throw new ConstrueFormError("PROVIDER", "No provider configured");
  }
  return await config.provider.generateStructured(input);
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) {
    return 0;
  }
  return Math.min(1, Math.max(0, n));
}

function isIsoDateString(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const ms = Date.parse(value);
  return !Number.isNaN(ms);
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

/**
 * Whitelist-validate a single raw filter clause. Returns a typed `QueryFilter`
 * only when the field is known + filterable, the operator is allowed for that
 * field, and the value passes the type check. Returns `undefined` otherwise
 * (lenient — bad clauses are dropped, not thrown on).
 */
export function validateFilter(
  raw: unknown,
  byId: Map<string, QueryField>
): QueryFilter | undefined {
  if (!isPlainObject(raw)) {
    return;
  }
  const { field: fieldId, operator, value } = raw;
  if (typeof fieldId !== "string") {
    return;
  }
  const field = byId.get(fieldId);
  if (!field || field.filterable === false) {
    return;
  }
  if (!isQueryOperator(operator)) {
    return;
  }
  if (!allowedOperators(field).includes(operator)) {
    return;
  }
  if (!isValidFilterValue(value, operator, field)) {
    return;
  }
  return { field: fieldId, operator, value };
}

/** Whitelist-validate a single raw sort entry. */
export function validateSort(
  raw: unknown,
  byId: Map<string, QueryField>
): QuerySort | undefined {
  if (!isPlainObject(raw)) {
    return;
  }
  const { field: fieldId, direction } = raw;
  if (typeof fieldId !== "string") {
    return;
  }
  const field = byId.get(fieldId);
  if (!field || field.sortable === false) {
    return;
  }
  if (direction !== "asc" && direction !== "desc") {
    return;
  }
  return { field: fieldId, direction };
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

  const rawFilters = Array.isArray(values.filters) ? values.filters : [];
  const filters = rawFilters
    .map((raw) => validateFilter(raw, byId))
    .filter((f): f is QueryFilter => f !== undefined);

  const rawSort = Array.isArray(values.sort) ? values.sort : [];
  const sort = rawSort
    .map((raw) => validateSort(raw, byId))
    .filter((s): s is QuerySort => s !== undefined);

  const spec: QuerySpec = { filters, confidence: clamp01(confidence) };
  if (sort.length > 0) {
    spec.sort = sort;
  }
  if (isPlainObject(values.facets)) {
    spec.facets = values.facets;
  }
  return spec;
}

/**
 * Create a natural-language query engine bound to a {@link QueryModel}.
 *
 * Reuses `@construe/engine` end-to-end: the augmented model is sent through the
 * configured provider (or `routeThroughTiers` when `tiers` are set), the output
 * envelope is parsed by `parseStructuredOutput`, and the resulting `values` are
 * whitelist-validated into a safe {@link QuerySpec}.
 */
export function createConstrueQuery(
  config: ConstrueQueryConfig
): ConstrueQueryEngine {
  validateConfig(config);

  const augmentedModel: Model = augmentModel(config.model);

  return {
    async parse(input: string): Promise<QuerySpec> {
      const aiInput: AiProviderInput = {
        prompt: input,
        models: [augmentedModel],
      };
      const output = await fetchProviderOutput(config, aiInput);
      const parsed = parseStructuredOutput(output.data);
      return buildQuerySpec(parsed.values, parsed.confidence, config.model);
    },
  };
}
