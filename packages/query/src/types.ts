import type {
  AiProvider,
  BaseField,
  ConfidenceTier,
  Model,
  ResolveIntentOptions,
} from "@construe/engine";
import type { StandardSchemaV1 } from "@construe/shared";

/**
 * @construe/query — proof that the `@construe/engine` kernel is reusable beyond
 * forms. The same domain-agnostic `Model` / `AiProvider` / tier-routing
 * primitives that power form generation are reused here to turn natural
 * language into a *safe, structured query specification* (`QuerySpec`) that can
 * then be applied to in-memory arrays, TanStack Table state, or SQL.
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
 * valid and how values are coerced/validated by the resolver.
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
   * Operators permitted for this field. When omitted, the resolver infers a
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
 * The validated structured output the resolver produces from natural language.
 * This is the query domain's analogue of the form domain's structured
 * field-values output: AI emits only this JSON shape — never raw SQL, never
 * code, never side effects.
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

/** Configuration for {@link createConstrueQuery}. */
export interface ConstrueQueryConfig<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
> {
  /** The query model describing the queryable surface. */
  model: QueryModel<TSchema>;
  /** Default provider used when no `tiers` are configured. */
  provider?: AiProvider;
  /** Optional confidence-tier routing (cheap → smart → premium), reused from the engine. */
  tiers?: ConfidenceTier[];
}

/** A configured natural-language → query-spec engine. */
export interface ConstrueQueryEngine {
  /** Parse a natural-language query into a validated {@link QuerySpec}. */
  parse(input: string, options?: ResolveIntentOptions): Promise<QuerySpec>;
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

/** A single TanStack Table column-filter entry. */
export interface TanStackColumnFilter {
  id: string;
  value: unknown;
}

/** A single TanStack Table sorting entry. */
export interface TanStackSort {
  desc: boolean;
  id: string;
}

/**
 * The subset of TanStack Table state {@link toTanStackTableState} produces. Declared
 * structurally so this package never needs a `@tanstack/*` dependency — the
 * shape is assignable to TanStack's `ColumnFiltersState` / `SortingState`.
 */
export interface TanStackTableState {
  columnFilters: TanStackColumnFilter[];
  sorting: TanStackSort[];
}

/** AG Grid text-filter variant (`contains` / `startsWith` / `equals` / `notEqual`). */
export interface AgGridTextFilter {
  filter: unknown;
  filterType: "text";
  type: "contains" | "startsWith" | "equals" | "notEqual";
}

/** AG Grid number-filter variant. `filterTo` is only present for `inRange`. */
export interface AgGridNumberFilter {
  filter: unknown;
  filterTo?: unknown;
  filterType: "number";
  type:
    | "equals"
    | "notEqual"
    | "greaterThan"
    | "greaterThanOrEqual"
    | "lessThan"
    | "lessThanOrEqual"
    | "inRange";
}

/** AG Grid set-filter variant (multi-value membership, maps from `in`). */
export interface AgGridSetFilter {
  filterType: "set";
  values: unknown[];
}

/** A single AG Grid column filter — one of the text / number / set variants. */
export type AgGridFilter =
  | AgGridTextFilter
  | AgGridNumberFilter
  | AgGridSetFilter;

/** A single AG Grid sort directive. */
export interface AgGridSort {
  colId: string;
  sort: "asc" | "desc";
}

/**
 * The AG Grid state {@link toAgGridFilterModel} produces. Declared structurally
 * so this package never needs an `ag-grid-*` dependency — the shape is
 * assignable to AG Grid's `filterModel` and `sortModel`. Note: AG Grid's
 * `filterModel` is keyed by column, so it can hold at most one clause per field.
 */
export interface AgGridState {
  filterModel: Record<string, AgGridFilter>;
  sortModel: AgGridSort[];
}
