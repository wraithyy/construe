import type {
  AiProvider,
  BaseField,
  ConfidenceTier,
  Model,
} from "@construe/engine";
import type { StandardSchemaV1 } from "@construe/shared";

/**
 * @construe/query — proof that the `@construe/engine` kernel is reusable beyond
 * forms. The same domain-agnostic `Model` / `AiProvider` / tier-routing
 * primitives that power form generation are reused here to turn natural
 * language into a *safe, structured query specification* (`QuerySpec`) that can
 * then be applied to in-memory arrays, TanStack Table state, or SQL.
 *
 * Status: SCAFFOLD. The public API surface, types, and stub signatures are
 * final; the runtime logic is intentionally not implemented yet.
 */

/**
 * Comparison operators a query may express against a field. Deliberately a
 * small, safe set — every operator here maps cleanly onto array predicates,
 * TanStack column filters, and parameterized SQL, with no operator that would
 * require raw string interpolation.
 */
export type QueryOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in"
  | "contains"
  | "startsWith"
  | "between";

/**
 * The primitive data type of a queryable field. Drives which operators are
 * valid and how values are coerced/validated by a future resolver.
 */
export type QueryFieldType = "string" | "number" | "boolean" | "date" | "enum";

/**
 * Data-level metadata describing a single queryable field. This is the query
 * domain's counterpart to the form domain's field definition — it extends the
 * engine's `BaseField` ({ id, description? }) with the extra facets a query
 * resolver and the appliers need.
 */
export interface QueryField extends BaseField {
  /** Allowed values when `type` is "enum". Used to validate resolved filters. */
  enumValues?: string[];
  /** Whether this field may appear in `QuerySpec.filters`. Defaults to true when omitted. */
  filterable?: boolean;
  /**
   * Operators permitted for this field. When omitted, a resolver may infer a
   * sensible default set from `type` (e.g. numeric fields allow gt/gte/lt/lte).
   */
  operators?: QueryOperator[];
  /** Whether this field may appear in `QuerySpec.sort`. Defaults to true when omitted. */
  sortable?: boolean;
  /** Primitive type of the underlying column/property. */
  type: QueryFieldType;
}

/**
 * A query model. This is the central proof of reuse: it is literally the
 * engine's generic `Model`, specialized to `QueryField`. No engine code is
 * forked — the form and query domains share the same model contract
 * (`{ id, label, description, useCases, rules, schema?, fields }`), differing
 * only in their field metadata type.
 */
export type QueryModel<TSchema extends StandardSchemaV1 = StandardSchemaV1> =
  Model<TSchema, QueryField>;

/** A single resolved filter clause. */
export interface QueryFilter {
  /** `id` of the `QueryField` this clause targets. */
  field: string;
  operator: QueryOperator;
  /**
   * The comparison value. `unknown` because it is type-checked against the
   * field's declared `QueryFieldType` at resolve time, not here.
   */
  value: unknown;
}

/** A single sort directive. */
export interface QuerySort {
  direction: "asc" | "desc";
  /** `id` of the `QueryField` to order by. */
  field: string;
}

/**
 * The validated structured output a future resolver produces from natural
 * language. This is the query domain's analogue of the form domain's
 * structured field-values output: AI emits only this JSON shape — never raw
 * SQL, never code, never side effects.
 */
export interface QuerySpec {
  /** Resolver confidence in the produced spec, 0..1. Drives tier escalation. */
  confidence: number;
  /** Optional faceting / aggregation hints keyed by field id. */
  facets?: Record<string, unknown>;
  /** Conjunctive filter clauses (implicitly AND-ed). */
  filters: QueryFilter[];
  /** Optional ordered sort directives. */
  sort?: QuerySort[];
}

/** Configuration for {@link createIntentQuery}. */
export interface IntentQueryConfig<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
> {
  /** The query model describing the queryable surface. */
  model: QueryModel<TSchema>;
  /** Default provider used when no `tiers` are configured. */
  provider: AiProvider;
  /** Optional confidence-tier routing (cheap → smart → premium), reused from the engine. */
  tiers?: ConfidenceTier[];
}

/** A configured natural-language → query-spec engine. */
export interface IntentQueryEngine {
  /** Parse a natural-language query into a validated {@link QuerySpec}. */
  parse(input: string): Promise<QuerySpec>;
}

/** Options for {@link toSQL}. */
export interface ToSQLOptions {
  /** Placeholder dialect — positional ("$1") vs anonymous ("?"). */
  dialect?: "postgres" | "mysql" | "sqlite";
  /** Target table/relation name. */
  table?: string;
}

/** Result of {@link toSQL}: a parameterized statement, never interpolated. */
export interface ToSQLResult {
  params: unknown[];
  text: string;
}

/**
 * Create a natural-language query engine bound to a {@link QueryModel}.
 *
 * In the finished implementation this would delegate to `@construe/engine`:
 * the input is sent through the provider (or `routeThroughTiers` when `tiers`
 * are configured), the raw output is parsed and validated against
 * `config.model.schema` (a `StandardSchemaV1`), and the result is normalized
 * into a {@link QuerySpec}. Mirrors `createIntentForm` exactly, swapping the
 * form's value-map output for a query spec.
 */
export function createIntentQuery<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
>(_config: IntentQueryConfig<TSchema>): IntentQueryEngine {
  // TODO(phase: query): delegate to @construe/engine —
  //   const tierResult = await routeThroughTiers(config.tiers ?? [...], input, parseConfidence)
  //   const parsed = parseStructuredOutput(tierResult.output.data)
  //   validate parsed against config.model.schema → QuerySpec
  return {
    parse(_input: string): Promise<QuerySpec> {
      throw new Error(
        "@construe/query: createIntentQuery.parse not implemented yet"
      );
    },
  };
}

/**
 * Apply a {@link QuerySpec} to an in-memory array of rows, returning a new
 * filtered + sorted array (pure, immutable — never mutates `rows`).
 */
export function applyToArray<T>(_rows: T[], _spec: QuerySpec): T[] {
  // TODO(phase: query): translate filters/sort into predicate + comparator
  throw new Error("@construe/query: applyToArray not implemented yet");
}

/**
 * Project a {@link QuerySpec} into TanStack Table state
 * (`{ columnFilters, sorting }`). Return type is left as `unknown` until the
 * concrete TanStack state shape is pinned down.
 */
export function toTanStackState(_spec: QuerySpec): unknown {
  // TODO(phase: query): map filters → ColumnFiltersState, sort → SortingState
  throw new Error("@construe/query: toTanStackState not implemented yet");
}

/**
 * Compile a {@link QuerySpec} into a parameterized SQL statement. Values are
 * always returned as `params` — never interpolated into `text` — to keep the
 * output injection-safe.
 */
export function toSQL(_spec: QuerySpec, _opts?: ToSQLOptions): ToSQLResult {
  // TODO(phase: query): build WHERE/ORDER BY with positional placeholders
  throw new Error("@construe/query: toSQL not implemented yet");
}
