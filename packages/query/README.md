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

**Implemented.** `createConstrueQuery` resolves natural language into a validated
`QuerySpec` by reusing `@construe/engine` end-to-end. The pure appliers
(`applyToArray`, `toPredicate`, `toSorter`, `toSQL`) are fully functional.
Integration-specific projections (TanStack Table, AG Grid, URL params) are
documented recipes you copy into your app, not library code.

### How it reuses the engine

`createConstrueQuery` does not fork any engine logic. It:

1. Builds an **augmented `QueryModel`** (immutably) — injects a default query
   `task` (`{ role, valuesInstruction }`) when the model has none, and enriches
   each field's `description` with its `(type; operators; enum values)` so the
   generic provider prompt surfaces the constraints.
2. Sends `{ prompt, models: [augmentedModel] }` through `config.provider`
   (or `routeThroughTiers(config.tiers, …)` when tiers are configured — exactly
   one of `provider` / `tiers` is required, mirroring `createConstrueForm`).
3. Parses the output envelope with the engine's `parseStructuredOutput`.
4. **Whitelist-validates** the parsed `values` into a `QuerySpec`.

### Default query task

When `model.task` is absent, the resolver injects:

```
role: "You are a query-building assistant that translates natural language
       into a structured query specification."
valuesInstruction: describes the exact { filters: [...], sort: [...] } shape,
       restricting field ids + operators to those declared on the model.
```

### Safety / whitelist guarantee

The LLM is **never trusted blindly**. Before anything reaches an applier, every
clause must pass a whitelist:

- **filters** — kept only when the `field` is a known `QueryField` with
  `filterable !== false`, the `operator` is in that field's allowed operators
  (`field.operators ?? defaultOperatorsForType(field.type)`), and the `value`
  passes a type check for the field's `QueryFieldType` (`in` expects a non-empty
  array, `between` expects a 2-tuple, `contains`/`startsWith` expect a string).
- **sort** — kept only when the field is `sortable !== false` and `direction`
  is `asc`/`desc`.
- **limits** — at most 20 filters and 5 sort directives are kept; `date` values must be strict ISO 8601.
- **confidence** — carried through from the parsed envelope, clamped to `0..1`
  (capped at `0.5` when any clause was dropped).

Invalid clauses are dropped (best-effort), never thrown on, but not silently:
`QuerySpec.dropped` lists each one as `{ kind: "filter" | "sort", reason, field? }`
with `reason` one of `invalid_clause`, `unknown_field`, `operator_not_allowed`,
`invalid_value`, `invalid_direction`, `limit_exceeded`. It is omitted when nothing
was dropped and is never written to URLs.

```ts
const spec = await engine.parse("shipped orders over 100");
// { filters: [{ field: "total", operator: "gt", value: 100 }], confidence: 0.5,
//   dropped: [{ kind: "filter", reason: "invalid_value", field: "status" }] }
if (spec.dropped) showWarning("Part of your query could not be applied");
```

`toSQL` adds defense-in-depth: values always go into `params` (never
interpolated), every parameter must be a scalar, and identifiers are validated against
`/^[A-Za-z_][A-Za-z0-9_]*$/` and quoted, throwing on anything else.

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

`@construe/form` does the exact same thing with a `FieldDefinition`. One `Model`
contract, two domains.

## Public API

```ts
// engine factory — mirrors createConstrueForm, emits a QuerySpec instead of values
createConstrueQuery(config): ConstrueQueryEngine            // parse(input, { signal?, context? }) → Promise<QuerySpec>

// pure appliers — turn a validated spec into an executable artifact
applyToArray<T>(rows: T[], spec: QuerySpec): T[]         // immutable filter + sort
toPredicate<T>(spec: QuerySpec): (row: T) => boolean
toSorter<T>(spec: QuerySpec): (a: T, b: T) => number
toSQL(spec: QuerySpec, opts?): { text, params }          // parameterized, injection-safe

// whitelist gate for any untrusted spec-shaped value (URL, request body, storage)
validateQuerySpec(raw: unknown, model: QueryModel): QuerySpec

// several models: resolve() also reports which model matched the input
engine.resolve(input, options?): Promise<QueryResolution>   // { modelId, spec, usage? }
```

### Several models

Pass `models` instead of `model` (not both) to let the provider pick the table the
input is about. `engine.resolve()` returns `{ modelId, spec }`, with the spec
validated against that model. With one model, `parse()` is enough.

### Resolving on the server

Resolve with `createConstrueQueryRoute` or `createConstrueQueryServerFnHandlers` from
`@construe/server`. The response is `{ modelId, spec, usage? }`. In the browser, pick
the model by `modelId` and run `validateQuerySpec(spec, model)` before applying the
spec. `engine.resolve()` also returns `usage` (tokens and cost, summed over the
attempted tiers) when the provider reports it. The docs site has a full recipe under
"Query over HTTP".

### Re-validating a spec you did not get from the model

`validateQuerySpec` applies the same field / operator / type whitelist, count
caps and `dropped` reporting as the resolver. `confidence` is clamped to 0..1
and defaults to 1; a non-object input yields an empty spec.

```ts
import { toSQL, validateQuerySpec } from "@construe/query";

// Server: the browser sent a spec, never trust it as-is.
app.post("/orders/search", (req, res) => {
  const spec = validateQuerySpec(req.body.spec, ordersModel);
  const { text, params } = toSQL(spec, { table: "orders" });
  res.json(db.query(text, params));
});
```

### Recipes

Copy-paste projections (each ends in the safe path through `validateQuerySpec`
where input is untrusted): TanStack Table `/query/appliers/to-tanstack-table/`,
AG Grid `/query/appliers/to-ag-grid/`, URL params `/query/appliers/to-url-params/`.

### Core types

- `QueryField` — data-level field metadata (`type`, `filterable`, `sortable`, `operators`, `enumValues`).
- `QueryOperator` — `eq | neq | gt | gte | lt | lte | in | contains | startsWith | between`.
- `QueryModel<TSchema> = Model<TSchema, QueryField>`.
- `QueryFilter` — `{ field, operator, value }`.
- `QuerySort` — `{ field, direction }`.
- `QuerySpec` — `{ filters, sort?, confidence, dropped? }`; `dropped` lists rejected clauses as `DroppedClause`.
- `QueryResolution` — `{ modelId, spec, usage? }`, returned by `engine.resolve()`. `usage` is the token count (and cost, when the provider reports it) summed over every attempted tier.

## Usage

```ts
// Server only: the provider holds the API key.
import { createConstrueQuery, applyToArray, toSQL } from "@construe/query";
import { openaiProvider } from "@construe/provider-openai";

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

const ordersQuery = createConstrueQuery({
  provider: openaiProvider({ apiKey }),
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

const spec = await ordersQuery.parse("orders over $100, shipped, newest first");
// → { filters: [{ field: "total", operator: "gt", value: 100 },
//                { field: "status", operator: "eq", value: "shipped" }],
//     sort: [{ field: "createdAt", direction: "desc" }], confidence: 0.91 }

// client-side: pure, immutable filter + multi-key sort over an in-memory array
const visibleRows = applyToArray(orders, spec);

// server-side: parameterized, injection-safe SQL
const { text, params } = toSQL(spec, { table: "orders", dialect: "postgres" });
// text:   SELECT * FROM "orders" WHERE "total" > $1 AND "status" = $2
//         ORDER BY "createdAt" DESC
// params: [100, "shipped"]
```

### Confidence-tier routing

Swap `provider` for `tiers` to escalate cheap → premium on low confidence —
the same `ConfidenceTier` / `routeThroughTiers` primitives the form domain uses:

```ts
const query = createConstrueQuery({
  model: ordersModel,
  tiers: [
    { id: "fast", threshold: 0.72, provider: fast },
    { id: "premium", provider: premium }, // fallback, no threshold
  ],
});
```
