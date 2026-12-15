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
 * then be applied to in-memory arrays, or SQL.
 */

/**
 * Comparison operators a query may express against a field. Deliberately a
 * small, safe set — every operator here maps cleanly onto array predicates
 * and parameterized SQL, with no operator that would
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

/** Why a model-produced clause was rejected. A closed set; never raw model text. */
export type DroppedReason =
  | "invalid_clause"
  | "unknown_field"
  | "operator_not_allowed"
  | "invalid_value"
  | "invalid_direction"
  | "limit_exceeded";

/** A filter or sort clause the resolver rejected instead of applying. */
export interface DroppedClause {
  /** Sanitised, truncated field id; present only when the model sent a string. */
  field?: string;
  kind: "filter" | "sort";
  reason: DroppedReason;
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
  /**
   * Clauses the model produced but the resolver rejected. Omitted when nothing
   * was dropped. `confidence` is capped at 0.5 when present. Never serialised
   * into URLs.
   */
  dropped?: DroppedClause[];
  /** Conjunctive filter clauses (implicitly AND-ed). */
  filters: QueryFilter[];
  /** Optional ordered sort directives. */
  sort?: QuerySort[];
}

/** Configuration for {@link createConstrueQuery}. */
export interface ConstrueQueryConfig<
  TSchema extends StandardSchemaV1 = StandardSchemaV1,
> {
  /** The single query model describing the queryable surface. Use this or `models`. */
  model?: QueryModel<TSchema>;
  /**
   * Several query models (for example one per table). The provider picks the
   * one that matches the input; read it from {@link ConstrueQueryEngine.resolve}.
   * Use this or `model`, not both.
   */
  models?: QueryModel<TSchema>[];
  /** Default provider used when no `tiers` are configured. */
  provider?: AiProvider;
  /** Optional confidence-tier routing (cheap → smart → premium), reused from the engine. */
  tiers?: ConfidenceTier[];
}

/** The model the engine picked for an input, and the spec validated against it. */
export interface QueryResolution {
  /** Id of the matched {@link QueryModel}. */
  modelId: string;
  spec: QuerySpec;
  /** Tokens (and cost, when reported) summed over every attempted tier. */
  usage?: { cost?: number; tokensIn: number; tokensOut: number };
}

/** A configured natural-language → query-spec engine. */
export interface ConstrueQueryEngine {
  /** Parse a natural-language query into a validated {@link QuerySpec}. */
  parse(input: string, options?: ResolveIntentOptions): Promise<QuerySpec>;
  /**
   * Like {@link ConstrueQueryEngine.parse}, and also reports which model the
   * input matched. Rejects with `UNKNOWN_MODEL` when several models are
   * configured and the provider names none of them.
   */
  resolve(
    input: string,
    options?: ResolveIntentOptions
  ): Promise<QueryResolution>;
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
