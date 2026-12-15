<p align="center">
  <img src="apps/docs/src/assets/logo.png" alt="Construe" width="96" />
</p>

# Construe

> One engine. Two products. Natural language → validated structured output.
> React-first · Provider-agnostic · TypeScript-native · Standard Schema

**[Documentation](https://wraithyy.github.io/construe/) · [Playground](https://wraithyy.github.io/construe/form/playground/)**

```tsx
const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  models: [accidentReportModel, contactFormModel],
})

// User: "I hit a deer near Prague on Main Street"
// → selects accidentReport model
// → prefills location = "Prague"
// → hides witnessName/witnessPhone (single vehicle)
// → renders a pre-filled, schema-validated form
<ConstrueForm engine={engine} prompt={userInput} onSubmit={save} />
```

## Two products, one engine

`@construe/engine` is a domain-agnostic kernel: model registry, AI provider interface, confidence-tier routing, and rule engine. Two equal products are built on top of it without forking any engine code.

| Product | Package | What it does | Who it's for |
|---------|---------|-------------|--------------|
| **Construe Form** | `@construe/form` | Natural language → pre-filled, schema-validated React form with conditional field logic | Teams replacing traditional forms with AI-assisted UX |
| **Construe Query** | `@construe/query` | Natural language → safe, whitelisted `QuerySpec` → array filter, SQL, TanStack Table, AG Grid, URL params | Teams adding natural-language search/filter to data-heavy UIs or APIs |

## Why Construe?

Users describe what they need in plain language. Construe resolves that intent into a validated structured output — a pre-filled form or a safe query spec — without ever letting the AI emit executable code.

- **AI generates structured JSON only** — no JSX, no HTML, no SQL strings, no side effects. Your application logic stays in your code.
- **Validator-agnostic** — attach any [Standard Schema](https://standardschema.dev/) (zod, valibot, arktype) to each model.
- **Provider-agnostic** — OpenAI, Anthropic, Google, Ollama, or your own.
- **Confidence tier routing** — escalate from cheap to premium models only when needed; same primitive in both products.
- **Whitelist safety for queries** — every filter field, operator, and value is validated against the declared model before reaching any applier. Invalid clauses are dropped, never executed.
- **Conditional rules DSL** — `when("injured", true).require("severity")`.
- **Debug panel** — inspect model selection, confidence, field relevance, applied rules, and raw prompts.

## Packages

| Package | Description |
|---------|-------------|
| `@construe/engine` | Core kernel: `createConstrueForm`, `defineModel`, `when`, `rules`, `ModelRegistry` — shared by both products |
| `@construe/form` | **Construe Form**: `<ConstrueForm />`, `useConstrueForm`, `FormModel`, built-in React renderers |
| `@construe/query` | **Construe Query**: `createConstrueQuery`, `applyToArray`, `toPredicate`, `toSorter`, `toSQL`, `toTanStackTableState`, `toAgGridFilterModel`, `toURLSearchParams`, `fromURLSearchParams` |
| `@construe/adapter-tanstack-form` | TanStack Form adapter — `TanStackConstrueForm`, `useTanStackConstrueForm` |
| `@construe/adapter-react-hook-form` | React Hook Form adapter — `RHFConstrueForm`, `useRHFConstrueForm` |
| `@construe/provider-openai` | OpenAI — default model `gpt-4.1-mini` |
| `@construe/provider-anthropic` | Anthropic — default model `claude-3-5-haiku-20241022` |
| `@construe/provider-google` | Google AI — default model `gemini-1.5-flash` |
| `@construe/provider-ollama` | Ollama — model required, runs locally |
| `@construe/provider-vercel` | Vercel AI SDK adapter (supports 20+ LLM providers) |
| `@construe/debug-ui` | `<ConstrueFormDebugPanel />` — inspects a resolution |
| `@construe/server` | Web Fetch API route handler — `createConstrueFormRoute` for Next.js, Hono, Cloudflare Workers |
| `@construe/client` | Client-side engine — `createClientConstrueForm` POSTs to a server endpoint; keeps API keys server-side |
| `@construe/server-http` | Standalone HTTP sidecar — for Spring/Java/.NET/Go backends |
| `@construe/test` | `mockProvider` / `mockErrorProvider` for testing |
| `@construe/shared` | Shared types and `ConstrueFormError` (with its `code`) |

## Quick start — Construe Form

```bash
npm install @construe/engine @construe/form
npm install @construe/provider-openai
npm install @construe/adapter-tanstack-form @tanstack/react-form
```

### 1 — Define a model

```tsx
import { z } from "zod"
import { when } from "@construe/engine"
import type { FormModel } from "@construe/form"

const accidentReport: FormModel = {
  id: "accidentReport",
  label: "Accident Report",
  description: "Vehicle accident and incident reporting form",
  useCases: ["accident", "crash", "collision", "insurance claim"],

  schema: z.object({
    incidentDate: z.string(),
    location:     z.string().min(1),
    description:  z.string().min(10),
    injured:      z.boolean().optional(),
    severity:     z.enum(["low", "medium", "high", "critical"]).optional(),
    vehicleCount: z.number().int().min(1).optional(),
  }),

  fields: [
    { id: "incidentDate", label: "Date",        type: "date",     required: true },
    { id: "location",     label: "Location",    type: "text",     required: true },
    { id: "description",  label: "Description", type: "textarea", required: true },
    { id: "injured",      label: "Injuries?",   type: "boolean" },
    { id: "severity",     label: "Severity",    type: "select",
      options: [
        { label: "Low",      value: "low" },
        { label: "Medium",   value: "medium" },
        { label: "High",     value: "high" },
        { label: "Critical", value: "critical" },
      ],
    },
    { id: "vehicleCount", label: "Vehicles",    type: "number" },
  ],

  rules: [
    when("injured", false).hide("severity"),
    when("injured", true).require("severity"),
  ],
}
```

### 2 — Create the engine

```tsx
import { createConstrueForm } from "@construe/engine"
import { openaiProvider }   from "@construe/provider-openai"

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  models: [accidentReport],
})
```

> **Never** expose your API key in client-side code. Route through a backend proxy or server function.

### 3 — Render

```tsx
import { TanStackConstrueForm } from "@construe/adapter-tanstack-form"

function Page() {
  return (
    <TanStackConstrueForm
      engine={engine}
      prompt="I had a fender bender on Main Street this morning"
      onSubmit={values => console.log(values)}
    />
  )
}
```

## Quick start — Construe Query

```bash
npm install @construe/query
npm install @construe/provider-openai
```

### 1 — Define a query model and create the engine

```ts
import { createConstrueQuery, applyToArray, toSQL } from "@construe/query"
import { openaiProvider } from "@construe/provider-openai"

const ordersQuery = createConstrueQuery({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  model: {
    id: "orders",
    label: "Orders",
    description: "Customer orders",
    useCases: ["filter and sort orders by amount, status, and date"],
    rules: [],
    fields: [
      { id: "total",     type: "number", operators: ["gt", "gte", "lt", "between"] },
      { id: "status",    type: "enum",   enumValues: ["open", "shipped", "cancelled"] },
      { id: "createdAt", type: "date",   sortable: true },
    ],
  },
})
```

### 2 — Parse intent and apply

```ts
const spec = await ordersQuery.parse("orders over $100, shipped, newest first")
// → { filters: [{ field: "total", operator: "gt", value: 100 },
//               { field: "status", operator: "eq", value: "shipped" }],
//     sort: [{ field: "createdAt", direction: "desc" }], confidence: 0.91 }

// Client-side: immutable filter + sort over an in-memory array
const visibleRows = applyToArray(orders, spec)

// Server-side: parameterized, injection-safe SQL
const { text, params } = toSQL(spec, { table: "orders", dialect: "postgres" })
// text:   SELECT * FROM "orders" WHERE "total" > $1 AND "status" = $2
//         ORDER BY "createdAt" DESC
// params: [100, "shipped"]
```

Available appliers: `applyToArray` · `toPredicate` · `toSorter` · `toSQL` · `toTanStackTableState` · `toAgGridFilterModel` · `toURLSearchParams` · `fromURLSearchParams`

## Standard Schema

Attach any SS-compatible validator for both AI-output validation and form submission:

```tsx
// zod
schema: z.object({ name: z.string().min(1), email: z.string().email() })

// valibot
schema: v.object({ name: v.string(), email: v.pipe(v.string(), v.email()) })

// arktype
schema: type({ name: "string > 0", "email?": "string.email" })
```

The schema validates the values the AI returns; a failed check escalates to the next tier, or is reported in `validationIssues` on the last tier. The form also blocks submission while visible values are invalid.

## Confidence tier routing

Use a cheap model for most requests, escalate to smarter models only when confidence is low. The same `tiers` primitive works in both `createConstrueForm` and `createConstrueQuery`:

```tsx
const engine = createConstrueForm({
  models: [...],
  tiers: [
    { id: "fast",    provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY!, model: "gpt-4o-mini" }), threshold: 0.72 },
    { id: "smart",   provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY!, model: "gpt-4o" }),      threshold: 0.88 },
    { id: "premium", provider: anthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY! }) },
  ],
})
```

## Conditional rules

```tsx
rules: [
  when("urgency", "high").require("phone"),
  when("urgency", "low").hide("phone"),
  when("type", "commercial").require("companyName"),
]
```

Available effects: `hide` · `show` · `require` · `unrequire`

## Debug panel

```tsx
import { ConstrueFormDebugPanel } from "@construe/debug-ui"

{import.meta.env.DEV && (
  <ConstrueFormDebugPanel status={status} resolution={resolution} />
)}
```

Shows what you pass in: status, model, confidence, field relevance, hidden and required fields, tokens, latency, and the prompt. Keep it out of production builds.

## Lifecycle hooks

```tsx
const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  models: [...],
  onResolutionStart: (prompt) => console.log("Resolving:", prompt),
  onResolutionEnd:   (res)    => analytics.track("intent_resolved", { modelId: res.modelId, latencyMs: res.latencyMs }),
  onError:           (err)    => errorTracker.capture(err),
})
```

`onResolutionEnd` receives the full `IntentResolution` including `latencyMs` (wall-clock ms) and `usage` (tokens in/out).

## Server-side proxy

Keep your API keys out of the browser by routing intent resolution through a server:

```ts
// Next.js App Router — app/api/intent/route.ts
import { createConstrueFormRoute } from "@construe/server"
import { engine } from "@/lib/engine"

const handler = createConstrueFormRoute(engine)
export { handler as POST }
```

```ts
// Hono / Cloudflare Workers
import { createConstrueFormRoute } from "@construe/server"

const intentRoute = createConstrueFormRoute(engine, {
  authorize: async (request) => (await isSignedIn(request)) === true,
})
app.post("/api/intent", (c) => intentRoute(c.req.raw))
```

The handler accepts `POST` with body `{ "prompt": "..." }` and returns JSON `IntentResolution`.

## Non-Node backends (Spring, Java, .NET, Go)

If your backend is not Node.js, run `@construe/server-http` as a sidecar. Your backend proxies intent requests to the Node service; the API key never reaches the browser.

```bash
# Start the Construe sidecar
OPENAI_API_KEY=sk-... \
CONSTRUE_MODELS_PATH=/app/models.js \
CONSTRUE_AUTH_TOKEN=your-shared-secret-of-32-chars-min \
npx @construe/server-http
```

On the client, use `@construe/client` pointing at the sidecar:

```ts
import { createClientConstrueForm } from "@construe/client"
import { models } from "./models.js"

const engine = createClientConstrueForm({
  endpoint: "/api/intent",  // proxied through your Spring API
  models,
})
```

Spring controller proxies to the sidecar:

```java
@PostMapping("/api/intent")
public IntentResolution resolve(@RequestBody IntentRequest req) {
    HttpHeaders h = new HttpHeaders();
    h.setBearerAuth(System.getenv("CONSTRUE_AUTH_TOKEN"));
    return restTemplate.postForObject(
        "http://construe:3001/api/intent",
        new HttpEntity<>(req, h),
        IntentResolution.class
    );
}
```

See [`@construe/server-http`](./packages/server-http/README.md) for Docker Compose setup, all ENV vars, and K8s health probes.

## Architecture

Both products share the same engine pipeline. Only the output artifact differs.

```
user intent (text)
  → AI provider (structured JSON)
  → envelope parse
  → Standard Schema validation
  → rule engine (show/hide/require)
  → IntentResolution
       ├─ Construe Form → form adapter (TanStack Form / RHF)
       │                → rendered, pre-filled, validated form
       └─ Construe Query → whitelist validation → QuerySpec
                         → applier (applyToArray / toSQL / toTanStackTableState / …)
```

The AI generates **only structured JSON**. No JSX, no HTML, no SQL strings, no side effects. All application logic lives in your code.

## Development

```bash
pnpm install      # install all workspace dependencies
pnpm build        # build all packages
pnpm test         # run all tests
pnpm check        # lint check
pnpm fix          # lint auto-fix
pnpm changeset    # create a changeset for release
```

## Roadmap

### v0.2.0 — Conversational forms
- **Streaming responses** — fields fill progressively as AI tokens arrive (`generateStructuredStream` on providers)
- **Multi-turn refinement** — `engine.refineIntent(prompt, previousResolution)` merges follow-up intent into existing values; turns one-shot generation into a conversation
- **`@construe/zod`** — `zodToFields(schema)` auto-derives `fields[]` from a Zod schema, eliminating manual `FieldDefinition[]` declarations

### v0.3.0 — Ecosystem
- **Middleware / plugin system** — pre-AI hooks (PII redaction, prompt rewriting) and post-AI hooks (normalization, audit log); enables `@construe/redact-pii` and compliance use-cases
- **Custom field type registry** — `registerFieldType("signature", { render, validate })` beyond the built-in `text | select | number | boolean | date | email | textarea`
- **`@construe/valibot`** — Valibot mirror of `@construe/zod`

### Later
- Persistent cache layer (localStorage / Redis adapter)
- Voice input (`useVoicePrompt()` — Web Speech API)
- React Native adapter (`@construe/react-native`)
- CLI codegen (`construe codegen` → typed `IntentResolution<TModel>`)
- DevTools browser extension

## License

MIT
