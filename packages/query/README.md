# @construe/query

Natural language → **safe, structured query spec** → appliers.

`@construe/query` exists to prove that the [`@construe/engine`](../engine)
kernel is genuinely domain-agnostic. The same `Model`, `AiProvider`, and
confidence-tier-routing primitives that power form generation in
[`@construe/form`](../form) are reused here — with no fork of engine code — to
turn a sentence like _"orders over $100 from last week, newest first"_ into a
validated `QuerySpec` that can be applied to an array, a TanStack Table, or a
parameterized SQL query.

> **Golden rule (shared with the form domain):** the AI emits only structured
> JSON (`QuerySpec`). Never SQL strings, never code, never side effects. The
> appliers — not the model — produce the executable artifact, keeping the
> output injection-safe.

## Status

**Scaffold.** Engine reuse is demonstrated and the public API surface + types
are final. Runtime logic is intentionally stubbed (every function throws
`@construe/query: <name> not implemented yet`) and marked `TODO(phase: query)`.

## Proof of reuse

```ts
import type { Model, BaseField } from "@construe/engine";

// QueryField is the query domain's BaseField (adds type/operators/etc.)
interface QueryField extends BaseField {
  type: "string" | "number" | "boolean" | "date" | "enum";
  /* filterable, sortable, operators, enumValues */
}

// QueryModel IS the engine's generic Model — only the field type differs.
type QueryModel<TSchema> = Model<TSchema, QueryField>;
```

`@construe/form` does the exact same thing with a `FormField`. One `Model`
contract, two domains.

## Public API

```ts
// engine factory — mirrors createIntentForm, emits a QuerySpec instead of values
createIntentQuery(config): IntentQueryEngine            // engine.parse(input) → Promise<QuerySpec>

// pure appliers — turn a validated spec into an executable artifact
applyToArray<T>(rows: T[], spec: QuerySpec): T[]         // immutable filter + sort
toTanStackState(spec: QuerySpec): unknown                // { columnFilters, sorting }
toSQL(spec: QuerySpec, opts?): { text, params }          // parameterized, injection-safe
```

### Core types

- `QueryField` — data-level field metadata (`type`, `filterable`, `sortable`, `operators`, `enumValues`).
- `QueryOperator` — `eq | neq | gt | gte | lt | lte | in | contains | startsWith | between`.
- `QueryModel<TSchema> = Model<TSchema, QueryField>`.
- `QueryFilter` — `{ field, operator, value }`.
- `QuerySort` — `{ field, direction }`.
- `QuerySpec` — `{ filters, sort?, facets?, confidence }`.

## Intended end-state usage (illustrative)

```ts
import { createIntentQuery, applyToArray, toSQL } from "@construe/query";
import { openaiProvider } from "@construe/provider-openai";

const ordersQuery = createIntentQuery({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  model: {
    id: "orders",
    label: "Orders",
    description: "Customer orders",
    useCases: ["filter and sort orders by amount, status, and date"],
    rules: [],
    fields: [
      { id: "total", type: "number", operators: ["gt", "gte", "lt", "between"] },
      { id: "status", type: "enum", enumValues: ["open", "shipped", "cancelled"] },
      { id: "createdAt", type: "date", sortable: true },
    ],
  },
});

const spec = await ordersQuery.parse("orders over $100 from last week, newest first");
// → { filters: [{ field: "total", operator: "gt", value: 100 }, ...],
//     sort: [{ field: "createdAt", direction: "desc" }], confidence: 0.91 }

const visibleRows = applyToArray(orders, spec);     // client-side
const { text, params } = toSQL(spec, { table: "orders", dialect: "postgres" }); // server-side
```
