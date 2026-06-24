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
  toPredicate,
  toSorter,
  toSQL,
  toTanStackState,
} from "./appliers.js";
export { createIntentQuery } from "./resolver.js";
export type {
  IntentQueryConfig,
  IntentQueryEngine,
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
