<p align="center">
  <img src="apps/docs/src/assets/logo.png" alt="Construe" width="96" />
</p>

# Construe

> One engine. Two products. Natural language → validated structured output.
> React-first · Provider-agnostic · TypeScript-native · Standard Schema

**[Documentation](https://wraithyy.github.io/construe/) · [Playground](https://wraithyy.github.io/construe/form/playground/)**

```tsx
// Server only: the engine holds the provider and its API key
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error("OPENAI_API_KEY is not configured")
const engine = createConstrueForm({
  provider: openaiProvider({ apiKey }),
  models: [accidentReportModel, contactFormModel],
})

// User: "I hit a deer near Prague on Main Street"
// → selects accidentReport model
// → prefills location = "Prague"
// → hides witnessName/witnessPhone (single vehicle)
// → renders a pre-filled, schema-validated form
<ConstrueForm engine={engine} prompt={userInput} onSubmit={save} />
// Without `prompt`, the component shows its own intent input.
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
- **Provider-agnostic** — OpenAI (and OpenAI-compatible endpoints such as xAI Grok or a local LM Studio server), Anthropic, Google, Ollama, or your own.
- **Confidence tier routing** — escalate from cheap to premium models only when needed; same primitive in both products.
- **Whitelist safety for queries** — every filter field, operator, and value is validated against the declared model before reaching any applier. Invalid clauses are dropped, never executed.
- **Conditional rules DSL** — `when("injured", true).require("severity")`, `when("type").notIn(["car", "van"]).hide("plate")`.
- **Extras** — ask the model for a hint text or a routing value in the same call: `extras: [{ id: "route", type: "enum", options: [...] }]` → `resolution.extras`.
- **Live suggestions** — while the user types, a cheap model says which form the text matches and what is still missing.
- **Trusted server context** — add the signed-in user's profile on the server; it reaches the model in its own prompt section, separate from untrusted client input.
- **Not only React** — `@construe/form-core` gives the same form logic to plain TypeScript, Angular, Vue, Solid and Svelte.
- **Debug panel** — inspect model selection, confidence, field relevance, applied rules, and raw prompts.

## Packages

| Package | Description |
|---------|-------------|
| `@construe/engine` | Core kernel: `createConstrueForm`, `defineModel`, `when`, `rules`, `ModelRegistry` — shared by both products |
| `@construe/form` | **Construe Form** for React: `<ConstrueForm />`, `useConstrueForm` (`resolve`, `refine`), `FormModel`, built-in renderers |
| `@construe/form-core` | Construe Form without React: `createFormController` for plain TypeScript, Angular, Vue, Solid, Svelte. The React package is built on it |
| `@construe/suggest` | Live suggestions while the user types: `createConstrueSuggest` (which form matches, which fields are still missing) |
| `@construe/query` | **Construe Query**: `createConstrueQuery`, `applyToArray`, `toPredicate`, `toSorter`, `toSQL`, `validateQuerySpec` |
| `@construe/adapter-tanstack-form` | TanStack Form adapter — `TanStackConstrueForm`, `useTanStackConstrueForm` |
| `@construe/adapter-react-hook-form` | React Hook Form adapter — `RHFConstrueForm`, `useRHFConstrueForm` |
| `@construe/provider-openai` | OpenAI, and OpenAI-compatible endpoints via `baseURL` (xAI Grok, local servers, gateways) — default model `gpt-4.1-mini` |
| `@construe/provider-anthropic` | Anthropic — default model `claude-3-5-haiku-20241022` |
| `@construe/provider-google` | Google AI — default model `gemini-1.5-flash` |
| `@construe/provider-ollama` | Ollama — model required, runs locally |
| `@construe/provider-vercel` | Vercel AI SDK adapter (supports 20+ LLM providers) |
| `@construe/debug-ui` | `<ConstrueFormDebugPanel />` — inspects a resolution |
| `@construe/server` | Web Fetch API route handlers — `createConstrueFormRoute`, `createConstrueSuggestRoute`, `createConstrueQueryRoute` for Next.js, Hono, Cloudflare Workers; handler factories for TanStack Start server functions |
| `@construe/client` | Client-side engines — `createClientConstrueForm` and `createClientConstrueSuggest` POST to a server endpoint; keep API keys server-side |
| `@construe/server-http` | Standalone HTTP sidecar — for Spring/Java/.NET/Go backends |
| `@construe/test` | `mockProvider` / `mockErrorProvider` for testing |
| `@construe/shared` | Shared types and `ConstrueFormError` (with its `code`) |

## Quick start — Construe Form

```bash
npm install @construe/engine @construe/form @construe/server @construe/client
npm install @construe/provider-openai
npm install @construe/adapter-tanstack-form @tanstack/react-form
```

### 1 — Define a model

```tsx
// models.ts — shared by the server route and the browser
import { z } from "zod"
import { when } from "@construe/engine"
import type { FormModel } from "@construe/form"

export const accidentReport: FormModel = {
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

### 2 — Create the engine on the server

The provider (and its API key) lives in a server route; the browser never sees it.

```ts
// app/api/intent/route.ts (Next.js App Router)
import { createConstrueForm } from "@construe/engine"
import { openaiProvider } from "@construe/provider-openai"
import { createConstrueFormRoute } from "@construe/server"
import { accidentReport } from "@/models"

const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error("OPENAI_API_KEY is not configured")

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey }),
  models: [accidentReport],
})

// Put the route behind your auth and rate limiting (`authorize`).
export const POST = createConstrueFormRoute(engine, {
  authorize: async (request) => isSignedIn(request), // your own check
})
```

### 3 — Render in the browser

The browser engine only POSTs to that route.

```tsx
import { createClientConstrueForm } from "@construe/client"
import { TanStackConstrueForm } from "@construe/adapter-tanstack-form"
import { accidentReport } from "./models"

const engine = createClientConstrueForm({
  endpoint: "/api/intent",
  models: [accidentReport],
})

function Page() {
  return (
    <TanStackConstrueForm
      engine={engine}
      onSubmit={values => console.log(values)}
    />
  )
}
```

Without a `prompt` prop the form shows a labelled intent input; the user types a description, and the form fills in. Typing again **refines** the form: values the new message does not mention are kept. Pass `prompt="..."` to drive it yourself (no input is rendered). Strings are overridable via `labels` (`promptLabel`, `promptPlaceholder`, `promptSubmit`).

`refine` sends the current model and values as `context`; enable `allowClientContext` in `createConstrueFormRoute` so the model can see them. Without it the merge still works, the model just does not see the current values.

Local demo only (the key ships to the browser, never do this in production):

```tsx
const apiKey = import.meta.env.VITE_OPENAI_API_KEY
if (!apiKey) throw new Error("VITE_OPENAI_API_KEY is not configured")
const demoEngine = createConstrueForm({ provider: openaiProvider({ apiKey }), models: [accidentReport] })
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

const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error("OPENAI_API_KEY is not configured")

const ordersQuery = createConstrueQuery({
  provider: openaiProvider({ apiKey }),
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

To call it from a browser, expose it through your own handler. `@construe/server` only serves form engines, so a query needs a small route (shown for a Fetch API runtime):

```ts
export async function POST(request: Request): Promise<Response> {
  if (!(await isSignedIn(request))) return new Response(null, { status: 401 }) // your auth
  const body: unknown = await request.json().catch(() => null)
  const prompt = typeof body === "object" && body !== null && "prompt" in body ? body.prompt : undefined
  if (typeof prompt !== "string" || prompt.length === 0 || prompt.length > 2000) {
    return Response.json({ error: "Invalid prompt" }, { status: 400 })
  }
  return Response.json(await ordersQuery.parse(prompt))
}
```

Built-in appliers: `applyToArray` · `toPredicate` · `toSorter` · `toSQL`. TanStack Table, AG Grid and URL-params projections are copy-paste recipes, not package exports (see the Construe Query appliers docs).

Untrusted specs (request bodies, URLs, storage) go through `validateQuerySpec(raw, model)`, which applies the same whitelist as the resolver. Clauses that the model produced and the whitelist rejected are listed in `spec.dropped`, and `confidence` is capped at 0.5 when that happens.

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
const openaiKey = process.env.OPENAI_API_KEY
const anthropicKey = process.env.ANTHROPIC_API_KEY
if (!(openaiKey && anthropicKey)) throw new Error("Provider API keys are not configured")

const engine = createConstrueForm({
  models: [...],
  tiers: [
    { id: "fast",    provider: openaiProvider({ apiKey: openaiKey, model: "gpt-4o-mini" }), threshold: 0.72 },
    { id: "smart",   provider: openaiProvider({ apiKey: openaiKey, model: "gpt-4o" }),      threshold: 0.88 },
    { id: "premium", provider: anthropicProvider({ apiKey: anthropicKey }) },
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

Conditions: `when(field, value)` for equality, and `when(field).in([...])`,
`.notIn([...])`, `.is(value)`. `notIn` is true for an empty value, so "show the
plate only for cars and vans" is one rule:
`when("type").notIn(["car", "van"]).hide("plate")`. When a controller field is
hidden, the fields its `hide` rules target stay hidden too.

## Extras and live suggestions

```ts
// server
const engine = createConstrueForm({
  provider,
  models,
  extras: [
    { id: "hint", instruction: "One sentence telling the user what you prefilled." },
    { id: "route", type: "enum", options: ["sales", "support"], instruction: "Which team handles this." },
  ],
});
// resolution.extras -> { hint: "...", route: "support" }

const suggester = createConstrueSuggest({ provider: cheapProvider, models });
export const POST = createConstrueSuggestRoute(suggester, { authorize });
```

```tsx
// browser
const suggest = createClientConstrueSuggest({ endpoint: "/api/suggest" });
<ConstrueForm engine={client} suggest={suggest} hintExtra="hint" />
```

Text extras are model output: render them as text only, and use an `enum` extra
for anything your code branches on. The suggest route runs on every typing pause,
so put it behind `authorize` with rate limiting.

## Without React

`@construe/form-core` holds the form logic as one controller. Subscribe and
render with whatever you use.

```ts
import { createClientConstrueForm } from "@construe/client";
import { createFormController } from "@construe/form-core";

const form = createFormController(
  createClientConstrueForm({ endpoint: "/api/intent", models }),
  { onSubmit: (values) => save(values) }
);

form.subscribe((state) => render(state)); // new snapshot on every change

await form.resolve("Report a car accident that happened yesterday");
form.updateValue("date", "2026-01-09");
await form.submit();
```

The docs have complete, compiled examples for plain DOM, Angular (signals and
Reactive Forms), Vue, Solid and Svelte. Render every string from the state as
text, never as HTML.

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
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error("OPENAI_API_KEY is not configured")

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey }),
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

The first example is unauthenticated and not rate-limited by default, and every accepted request costs provider tokens. Use `authorize`, as in the second example, and add rate limiting in front of the route.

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
                         → applier (applyToArray / toSQL / …)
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
- **Multi-turn refinement** — the hooks already expose `refine(prompt)`, which merges a follow-up into the current values; a server-side `engine.refineIntent` is planned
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
