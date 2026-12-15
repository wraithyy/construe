import type {
  AgGridFilter,
  AgGridState,
  QueryFilter,
  QueryOperator,
  QuerySpec,
  TanStackTableState,
  ToSQLOptions,
  ToSQLResult,
} from "./types.js";

/** Coerce a value to a comparable primitive (number for dates), else NaN/raw. */
function toComparable(value: unknown): number | string | undefined {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? value : ms;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  return;
}

function compareOrdered(a: unknown, b: unknown): number | undefined {
  const ca = toComparable(a);
  const cb = toComparable(b);
  if (ca === undefined || cb === undefined) {
    return;
  }
  if (typeof ca === "number" && typeof cb === "number") {
    return ca - cb;
  }
  if (typeof ca === "string" && typeof cb === "string") {
    if (ca < cb) {
      return -1;
    }
    return ca > cb ? 1 : 0;
  }
  return;
}

function matchesFilter(cell: unknown, filter: QueryFilter): boolean {
  if (cell === undefined || cell === null) {
    return false;
  }
  const { operator, value } = filter;
  switch (operator) {
    case "eq":
      return cell === value;
    case "neq":
      return cell !== value;
    case "gt": {
      const c = compareOrdered(cell, value);
      return c !== undefined && c > 0;
    }
    case "gte": {
      const c = compareOrdered(cell, value);
      return c !== undefined && c >= 0;
    }
    case "lt": {
      const c = compareOrdered(cell, value);
      return c !== undefined && c < 0;
    }
    case "lte": {
      const c = compareOrdered(cell, value);
      return c !== undefined && c <= 0;
    }
    case "in":
      return Array.isArray(value) && value.includes(cell);
    case "contains":
      return (
        typeof cell === "string" &&
        typeof value === "string" &&
        cell.toLowerCase().includes(value.toLowerCase())
      );
    case "startsWith":
      return (
        typeof cell === "string" &&
        typeof value === "string" &&
        cell.toLowerCase().startsWith(value.toLowerCase())
      );
    case "between": {
      if (!Array.isArray(value) || value.length !== 2) {
        return false;
      }
      const lo = compareOrdered(cell, value[0]);
      const hi = compareOrdered(cell, value[1]);
      return lo !== undefined && hi !== undefined && lo >= 0 && hi <= 0;
    }
    default:
      return false;
  }
}

function readCell(row: unknown, field: string): unknown {
  if (typeof row !== "object" || row === null) {
    return;
  }
  return (row as Record<string, unknown>)[field];
}

/**
 * Test a single row against all of `spec.filters` (AND-ed). Shared by both
 * {@link toPredicate} and {@link applyToArray} so the per-row matching logic
 * lives in exactly one place. A row matches only if it satisfies every filter;
 * a row whose targeted cell is missing/undefined fails the referencing filter.
 */
function rowMatchesSpec(row: unknown, filters: QueryFilter[]): boolean {
  return filters.every((filter) =>
    matchesFilter(readCell(row, filter.field), filter)
  );
}

/**
 * Build a reusable JS filter predicate from a {@link QuerySpec}. The returned
 * function ANDs every clause in `spec.filters` and returns `true` for a row
 * only when it matches all of them. `spec.sort` is irrelevant to a predicate
 * and is ignored. With no filters the predicate matches every row.
 *
 * Designed for native `Array.prototype.filter`:
 * `rows.filter(toPredicate(spec))`. Use it when you want to compose, stream, or
 * reuse the match test; reach for {@link applyToArray} when you want a single
 * call that both filters and sorts.
 */
export function toPredicate<T>(spec: QuerySpec): (row: T) => boolean {
  const { filters } = spec;
  return (row: T) => rowMatchesSpec(row, filters);
}

/**
 * Build a reusable multi-key comparator from a {@link QuerySpec}. The returned
 * `(a, b) => number` function is designed for native `Array.prototype.sort`:
 * `rows.sort(toSorter(spec))`. It walks `spec.sort` in order — the first
 * directive whose comparison is non-zero decides the ordering — comparing cells
 * numerically (numbers / date-like strings / `Date`) or lexicographically
 * (other strings), and negating the result for `"desc"`. `spec.filters` is
 * irrelevant to a sorter and is ignored.
 *
 * With no `spec.sort` (empty or undefined) the comparator always returns `0`, a
 * no-op that preserves input order since `Array.prototype.sort` is stable.
 *
 * The sorter is the ordering counterpart to {@link toPredicate} (the filter
 * primitive); {@link applyToArray} composes the two.
 */
export function toSorter<T>(spec: QuerySpec): (a: T, b: T) => number {
  const sortDirectives = spec.sort ?? [];
  return (a: T, b: T) => {
    for (const directive of sortDirectives) {
      const cmp = compareOrdered(
        readCell(a, directive.field),
        readCell(b, directive.field)
      );
      if (cmp === undefined || cmp === 0) {
        continue;
      }
      return directive.direction === "asc" ? cmp : -cmp;
    }
    return 0;
  };
}

/**
 * Apply a {@link QuerySpec} to an in-memory array of rows. Returns a NEW array
 * filtered (all filters AND-ed) then stably sorted by `spec.sort` (multi-key).
 * Pure — never mutates `rows`. Rows whose cell is missing/undefined are
 * excluded by any filter referencing that cell.
 *
 * It is exactly the composition of the two primitives: filter via
 * {@link toPredicate}, order via {@link toSorter}. The leading copy keeps the
 * input array untouched.
 */
export function applyToArray<T>(rows: T[], spec: QuerySpec): T[] {
  return [...rows].filter(toPredicate<T>(spec)).sort(toSorter<T>(spec));
}

/**
 * Project a {@link QuerySpec} into the subset of TanStack Table state we
 * support: `{ columnFilters, sorting }`. Filters map to `columnFilters` as
 * `{ id: field, value }`. For operators beyond `eq`, the value is wrapped as
 * `{ operator, value }` so a custom `filterFn` can read the intended operator;
 * `eq` filters pass the bare value through for the default equality filterFn.
 */
export function toTanStackTableState(spec: QuerySpec): TanStackTableState {
  const columnFilters = spec.filters.map((filter) => ({
    id: filter.field,
    value:
      filter.operator === "eq"
        ? filter.value
        : { operator: filter.operator, value: filter.value },
  }));

  const sorting = (spec.sort ?? []).map((s) => ({
    id: s.field,
    desc: s.direction === "desc",
  }));

  return { columnFilters, sorting };
}

/**
 * Map a single {@link QueryFilter} to its AG Grid filter-model entry. The
 * `filterType` for `eq`/`neq` is inferred from `typeof value` (number → number
 * filter, otherwise text). `between` carries a 2-tuple as `[filter, filterTo]`;
 * `in` becomes a set filter. Returns `undefined` for value shapes that cannot
 * be represented (e.g. a `between` without a 2-tuple).
 */
function filterToAgGrid(filter: QueryFilter): AgGridFilter | undefined {
  const { operator, value } = filter;
  switch (operator) {
    case "contains":
      return { filterType: "text", type: "contains", filter: value };
    case "startsWith":
      return { filterType: "text", type: "startsWith", filter: value };
    case "eq":
    case "neq": {
      const type = operator === "eq" ? "equals" : "notEqual";
      return typeof value === "number"
        ? { filterType: "number", type, filter: value }
        : { filterType: "text", type, filter: value };
    }
    case "gt":
      return { filterType: "number", type: "greaterThan", filter: value };
    case "gte":
      return {
        filterType: "number",
        type: "greaterThanOrEqual",
        filter: value,
      };
    case "lt":
      return { filterType: "number", type: "lessThan", filter: value };
    case "lte":
      return { filterType: "number", type: "lessThanOrEqual", filter: value };
    case "between": {
      if (!Array.isArray(value) || value.length !== 2) {
        return;
      }
      return {
        filterType: "number",
        type: "inRange",
        filter: value[0],
        filterTo: value[1],
      };
    }
    case "in":
      return { filterType: "set", values: Array.isArray(value) ? value : [] };
    default:
      return;
  }
}

/**
 * Project a {@link QuerySpec} into AG Grid's `{ filterModel, sortModel }` state.
 * `filterModel` is keyed by `filter.field`; AG Grid's per-column model can hold
 * only ONE clause per field, so if two filters target the same field the LAST
 * one wins (rare — noted here as an accepted limitation). `sortModel` maps each
 * sort directive to `{ colId, sort }`.
 */
export function toAgGridFilterModel(spec: QuerySpec): AgGridState {
  // Null prototype: a field named "__proto__" must stay a plain key, not reach Object.prototype.
  const filterModel: Record<string, AgGridFilter> = Object.create(null);
  for (const filter of spec.filters) {
    const entry = filterToAgGrid(filter);
    if (entry !== undefined) {
      // Last clause wins for a repeated field — AG Grid's single-key model
      // cannot hold two clauses for one column.
      filterModel[filter.field] = entry;
    }
  }

  const sortModel = (spec.sort ?? []).map((s) => ({
    colId: s.field,
    sort: s.direction,
  }));

  return { filterModel, sortModel };
}

const IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function quoteIdentifier(
  id: string,
  dialect: NonNullable<ToSQLOptions["dialect"]>
): string {
  if (!IDENTIFIER_RE.test(id)) {
    throw new Error(`@construe/query: invalid SQL identifier "${id}"`);
  }
  return dialect === "mysql" ? `\`${id}\`` : `"${id}"`;
}

// "!" instead of backslash: backslash is itself an escape in MySQL string
// literals, "!" behaves the same in postgres, mysql and sqlite.
const LIKE_ESCAPE = "!";

function escapeLike(value: string): string {
  return value.replace(/[!%_]/g, (c) => `${LIKE_ESCAPE}${c}`);
}

const SQL_OP: Partial<Record<QueryOperator, string>> = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};

/**
 * Compile a {@link QuerySpec} into a parameterized SQL statement. Comparison
 * values ALWAYS go into `params` — never interpolated into `text` — keeping the
 * output injection-safe. Identifiers are validated + quoted as defense-in-depth.
 */
export function toSQL(spec: QuerySpec, opts?: ToSQLOptions): ToSQLResult {
  const dialect = opts?.dialect ?? "postgres";
  const params: unknown[] = [];

  const placeholder = (value: unknown): string => {
    if (
      value !== null &&
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    ) {
      throw new Error("@construe/query: SQL parameters must be scalar values");
    }
    params.push(value);
    return dialect === "postgres" ? `$${params.length}` : "?";
  };

  const clauses = spec.filters.map((filter) => {
    const col = quoteIdentifier(filter.field, dialect);
    const simpleOp = SQL_OP[filter.operator];
    if (simpleOp) {
      return `${col} ${simpleOp} ${placeholder(filter.value)}`;
    }
    if (filter.operator === "in") {
      const values = Array.isArray(filter.value)
        ? filter.value
        : [filter.value];
      const list = values.map((v) => placeholder(v)).join(", ");
      // "IN ()" is a syntax error; an empty set matches nothing.
      return values.length === 0 ? "1 = 0" : `${col} IN (${list})`;
    }
    if (filter.operator === "between") {
      const [lo, hi] = Array.isArray(filter.value)
        ? filter.value
        : [filter.value, filter.value];
      return `${col} BETWEEN ${placeholder(lo)} AND ${placeholder(hi)}`;
    }
    if (filter.operator === "contains") {
      return `${col} LIKE ${placeholder(`%${escapeLike(String(filter.value))}%`)} ESCAPE '${LIKE_ESCAPE}'`;
    }
    if (filter.operator === "startsWith") {
      return `${col} LIKE ${placeholder(`${escapeLike(String(filter.value))}%`)} ESCAPE '${LIKE_ESCAPE}'`;
    }
    // Unreachable for known operators; keep exhaustive + safe.
    return `${col} = ${placeholder(filter.value)}`;
  });

  const orderBy = (spec.sort ?? []).map(
    (s) =>
      `${quoteIdentifier(s.field, dialect)} ${s.direction === "desc" ? "DESC" : "ASC"}`
  );

  const fragments: string[] = [];
  if (opts?.table) {
    fragments.push(`SELECT * FROM ${quoteIdentifier(opts.table, dialect)}`);
  }
  if (clauses.length > 0) {
    fragments.push(`WHERE ${clauses.join(" AND ")}`);
  }
  if (orderBy.length > 0) {
    fragments.push(`ORDER BY ${orderBy.join(", ")}`);
  }

  return { text: fragments.join(" "), params };
}
