import { validateFilters, validateSorts } from "./resolver.js";
import type { QueryModel, QuerySpec } from "./types.js";

/**
 * URL encoding for a {@link QuerySpec} (framework-agnostic, shareable links).
 *
 * Each filter is a repeated `f` param encoded as `field:operator:<json-value>`,
 * and each sort is a repeated `s` param encoded as `field:direction`. The value
 * part is `JSON.stringify`-d so string/number/boolean/array/tuple round-trip
 * losslessly. `confidence` is intentionally NOT encoded — a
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

/** Decode one `f` param into an unvalidated candidate (`undefined` if malformed). */
function decodeFilter(raw: string): unknown {
  const parts = splitFilterParam(raw);
  return (
    parts && {
      field: parts.field,
      operator: parts.operator,
      value: parseValue(parts.value),
    }
  );
}

/** Decode one `s` param into an unvalidated candidate (`undefined` if malformed). */
function decodeSort(raw: string): unknown {
  return splitSortParam(raw);
}

/**
 * Parse `f`/`s` params back into a {@link QuerySpec}, the inverse of
 * {@link toURLSearchParams}. Accepts either a `URLSearchParams` or a raw query
 * string. `confidence` is set to `1` (deterministic round-trip).
 *
 * The URL is attacker-controlled, so `model` is required: every clause is
 * whitelist-validated EXACTLY like the resolver does (known/filterable field,
 * allowed operator, value type, count caps) by reusing the resolver's
 * validators; invalid clauses are dropped.
 */
export function fromURLSearchParams(
  input: URLSearchParams | string,
  model: QueryModel
): QuerySpec {
  const params = typeof input === "string" ? new URLSearchParams(input) : input;
  const byId = new Map(model.fields.map((f) => [f.id, f]));

  const filters = validateFilters(params.getAll("f").map(decodeFilter), byId);
  const sort = validateSorts(params.getAll("s").map(decodeSort), byId);

  const spec: QuerySpec = { filters, confidence: 1 };
  if (sort.length > 0) {
    spec.sort = sort;
  }
  return spec;
}
