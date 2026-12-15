// Copy-paste recipes that used to ship in @construe/query; see the docs
// under /query/appliers/ (to-tanstack-table, to-ag-grid, to-url-params).
import {
  type QueryFilter,
  type QueryModel,
  type QuerySpec,
  validateQuerySpec,
} from "@construe/query";

// Assignable to TanStack Table's ColumnFiltersState and SortingState.
export function toTanStackTableState(spec: QuerySpec) {
  return {
    columnFilters: spec.filters.map((f) => ({
      id: f.field,
      // Bare value for the built-in equality filterFn; other operators are
      // wrapped so a custom filterFn can read them.
      value:
        f.operator === "eq"
          ? f.value
          : { operator: f.operator, value: f.value },
    })),
    sorting: (spec.sort ?? []).map((s) => ({
      id: s.field,
      desc: s.direction === "desc",
    })),
  };
}

type AgFilter =
  | { filterType: "text"; type: string; filter: unknown }
  | { filterType: "number"; type: string; filter: unknown; filterTo?: unknown }
  | { filterType: "set"; values: unknown[] };

const NUMBER_TYPES = {
  gt: "greaterThan",
  gte: "greaterThanOrEqual",
  lt: "lessThan",
  lte: "lessThanOrEqual",
} as const;

function toAgFilter({ operator, value }: QueryFilter): AgFilter | undefined {
  switch (operator) {
    case "contains":
    case "startsWith":
      return { filterType: "text", type: operator, filter: value };
    case "eq":
    case "neq": {
      const type = operator === "eq" ? "equals" : "notEqual";
      return {
        filterType: typeof value === "number" ? "number" : "text",
        type,
        filter: value,
      };
    }
    case "gt":
    case "gte":
    case "lt":
    case "lte":
      return {
        filterType: "number",
        type: NUMBER_TYPES[operator],
        filter: value,
      };
    case "between":
      return Array.isArray(value) && value.length === 2
        ? {
            filterType: "number",
            type: "inRange",
            filter: value[0],
            filterTo: value[1],
          }
        : undefined;
    case "in":
      return { filterType: "set", values: Array.isArray(value) ? value : [] };
    default:
      return;
  }
}

// A column holds one filter, so the last clause for a field wins.
export function toAgGridFilterModel(spec: QuerySpec) {
  // Null prototype keeps a field named "__proto__" a plain key.
  const filterModel: Record<string, AgFilter> = Object.create(null);
  for (const filter of spec.filters) {
    const entry = toAgFilter(filter);
    if (entry) {
      filterModel[filter.field] = entry;
    }
  }
  const sortModel = (spec.sort ?? []).map((s) => ({
    colId: s.field,
    sort: s.direction,
  }));
  return { filterModel, sortModel };
}

// Filters become repeated `f=field:operator:<json>` params, sorts `s=field:direction`.
export function toURLSearchParams(spec: QuerySpec): URLSearchParams {
  const params = new URLSearchParams();
  for (const f of spec.filters) {
    params.append("f", `${f.field}:${f.operator}:${JSON.stringify(f.value)}`);
  }
  for (const s of spec.sort ?? []) {
    params.append("s", `${s.field}:${s.direction}`);
  }
  return params;
}

// The URL is attacker-controlled: decode loosely, then let validateQuerySpec
// apply the field / operator / value whitelist and the caps.
export function fromURLSearchParams(
  input: URLSearchParams | string,
  model: QueryModel
): QuerySpec {
  const params = new URLSearchParams(input);
  const filters = params.getAll("f").map((raw) => {
    const [field, operator, ...rest] = raw.split(":");
    const json = rest.join(":");
    let value: unknown = json;
    try {
      value = JSON.parse(json);
    } catch {
      // Keep the raw string; validation rejects it unless the field is a string.
    }
    return { field, operator, value };
  });
  const sort = params.getAll("s").map((raw) => {
    const [field, direction] = raw.split(":");
    return { field, direction };
  });
  return validateQuerySpec({ filters, sort }, model);
}
