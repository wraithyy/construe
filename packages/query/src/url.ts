import { validateFilter, validateSort } from "./resolver.js";
import type {
  QueryField,
  QueryFilter,
  QueryModel,
  QueryOperator,
  QuerySort,
  QuerySpec,
} from "./types.js";

const KNOWN_OPERATORS: readonly QueryOperator[] = [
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

function isQueryOperator(value: string): value is QueryOperator {
  return (KNOWN_OPERATORS as readonly string[]).includes(value);
}

/**
 * URL encoding for a {@link QuerySpec} (framework-agnostic, shareable links).
 *
 * Each filter is a repeated `f` param encoded as `field:operator:<json-value>`,
 * and each sort is a repeated `s` param encoded as `field:direction`. The value
 * part is `JSON.stringify`-d so string/number/boolean/array/tuple round-trip
 * losslessly. `confidence` and `facets` are intentionally NOT encoded — a
 * shared URL only carries the filter/sort intent, and round-tripping sets
 * `confidence` to `1` (deterministic, no AI involved).
 *
 * Because the value part is JSON (which may itself contain `:`), decoding
 * splits on the FIRST two `:` only — see {@link fromURLSearchParams}.
 */
export function toURLSearchParams(spec: QuerySpec): URLSearchParams {
  const params = new URLSearchParams();
  for (const filter of spec.filters) {
    params.append(
      "f",
      `${filter.field}:${filter.operator}:${JSON.stringify(filter.value)}`
    );
  }
  for (const sort of spec.sort ?? []) {
    params.append("s", `${sort.field}:${sort.direction}`);
  }
  return params;
}

/** Split `field:operator:value` on the FIRST two colons (value may contain `:`). */
function splitFilterParam(
  raw: string
): { field: string; operator: string; value: string } | undefined {
  const first = raw.indexOf(":");
  if (first === -1) {
    return;
  }
  const second = raw.indexOf(":", first + 1);
  if (second === -1) {
    return;
  }
  return {
    field: raw.slice(0, first),
    operator: raw.slice(first + 1, second),
    value: raw.slice(second + 1),
  };
}

/** `JSON.parse` with a string fallback for un-quoted raw values. */
function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** Split `field:direction` on the FIRST colon only. */
function splitSortParam(
  raw: string
): { field: string; direction: string } | undefined {
  const idx = raw.indexOf(":");
  if (idx === -1) {
    return;
  }
  return { field: raw.slice(0, idx), direction: raw.slice(idx + 1) };
}

type FieldMap = Map<string, QueryField>;

/** Decode one `f` param into a typed filter, or `undefined` to drop it. */
function decodeFilter(
  raw: string,
  byId: FieldMap | undefined
): QueryFilter | undefined {
  const parts = splitFilterParam(raw);
  if (!parts) {
    return;
  }
  const candidate = {
    field: parts.field,
    operator: parts.operator,
    value: parseValue(parts.value),
  };
  if (byId) {
    return validateFilter(candidate, byId);
  }
  // No model → no field/type whitelist, but still narrow the operator to a
  // known QueryOperator so the returned clause is well-typed (no cast).
  if (isQueryOperator(parts.operator)) {
    return {
      field: parts.field,
      operator: parts.operator,
      value: candidate.value,
    };
  }
  return;
}

/** Decode one `s` param into a typed sort directive, or `undefined` to drop it. */
function decodeSort(
  raw: string,
  byId: FieldMap | undefined
): QuerySort | undefined {
  const parts = splitSortParam(raw);
  if (!parts) {
    return;
  }
  if (byId) {
    return validateSort(
      { field: parts.field, direction: parts.direction },
      byId
    );
  }
  if (parts.direction === "asc" || parts.direction === "desc") {
    return { field: parts.field, direction: parts.direction };
  }
  return;
}

function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined;
}

/**
 * Parse `f`/`s` params back into a {@link QuerySpec}, the inverse of
 * {@link toURLSearchParams}. Accepts either a `URLSearchParams` or a raw query
 * string. `confidence` is set to `1` (deterministic round-trip).
 *
 * When `model` is provided, every clause is whitelist-validated EXACTLY like
 * the resolver does (known/filterable field, allowed operator, type check) by
 * reusing the resolver's `validateFilter`/`validateSort`; invalid clauses are
 * dropped. Without a `model`, clauses are decoded structurally without
 * field/operator validation.
 */
export function fromURLSearchParams(
  input: URLSearchParams | string,
  model?: QueryModel
): QuerySpec {
  const params = typeof input === "string" ? new URLSearchParams(input) : input;
  const byId: FieldMap | undefined = model
    ? new Map(model.fields.map((f) => [f.id, f]))
    : undefined;

  const filters = params
    .getAll("f")
    .map((raw) => decodeFilter(raw, byId))
    .filter(isDefined);

  const sort = params
    .getAll("s")
    .map((raw) => decodeSort(raw, byId))
    .filter(isDefined);

  const spec: QuerySpec = { filters, confidence: 1 };
  if (sort.length > 0) {
    spec.sort = sort;
  }
  return spec;
}
