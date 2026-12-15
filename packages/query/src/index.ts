/**
 * @construe/query — proof that the `@construe/engine` kernel is reusable beyond
 * forms. The same domain-agnostic `Model` / `AiProvider` / tier-routing
 * primitives that power form generation are reused here to turn natural
 * language into a *safe, structured query specification* (`QuerySpec`) that can
 * then be applied to in-memory arrays, TanStack Table state, or SQL.
 *
 * Golden rule (shared with the form domain): the AI emits only structured JSON
 * (`QuerySpec`). The appliers — not the model — produce the executable
 * artifact, keeping the output injection-safe.
 */

export {
  applyToArray,
  toAgGridFilterModel,
  toPredicate,
  toSorter,
  toSQL,
  toTanStackTableState,
} from "./appliers.js";
export { createConstrueQuery } from "./resolver.js";
export type {
  AgGridFilter,
  AgGridNumberFilter,
  AgGridSetFilter,
  AgGridSort,
  AgGridState,
  AgGridTextFilter,
  ConstrueQueryConfig,
  ConstrueQueryEngine,
  QueryField,
  QueryFieldType,
  QueryFilter,
  QueryModel,
  QueryOperator,
  QuerySort,
  QuerySpec,
  TanStackColumnFilter,
  TanStackSort,
  TanStackTableState,
  ToSQLOptions,
  ToSQLResult,
} from "./types.js";
export { fromURLSearchParams, toURLSearchParams } from "./url.js";
