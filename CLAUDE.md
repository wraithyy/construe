# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Construe** — production-grade open-source family of libraries that transforms natural language intent into structured output using pluggable AI providers. Powered by `@construe/engine`, a reusable kernel for intent-to-JSON resolution.

**Construe Form** (`@construe/form`) — the primary product: transforms natural language user intent into dynamic, validated forms.

**Construe Query** (`@construe/query`) — second product proving engine reusability: transforms natural language into safe, typed query specifications.

Core flow: `Intent (natural language) → AI → Structured JSON → Model selection → Prefill + conditional logic → Rendered form`

**Golden Rule:** AI generates only structured JSON. Never JSX, raw HTML, imperative actions, or side effects.

## Tech Stack

- **Language:** TypeScript (strict, no `any`)
- **Runtime:** React
- **Package manager:** pnpm workspaces
- **Build:** ESM, tree-shakeable, optional SSR compatibility
- **Tests:** Vitest
- **Lint/Format:** Biome via ultracite (`pnpm check`, `pnpm fix`)
- **Releases:** Changesets

## Repository Structure

```
apps/
  playground/       # local dev sandbox
  docs/             # documentation site
  example-*         # example applications

packages/ (@construe/* scope)
  engine/           # Kernel: model registry, provider interface, parser, rule engine
  form-core/        # Framework-independent form logic: createFormController, validation, labels (no React)
  form/             # Construe Form: <ConstrueForm />, hooks, React renderer (built on form-core)
  query/            # Construe Query: intent→query spec (reuses engine); ships toPredicate, toSorter, applyToArray, toSQL, validateQuerySpec. TanStack Table and AG Grid appliers are docs recipes
  suggest/          # Live "suggest while typing" mode: one cheap provider, no tier escalation (reuses engine)
  adapter-tanstack-form/  # TanStack Form integration
  adapter-react-hook-form/  # React Hook Form integration
  provider-openai/  # OpenAI adapter; OpenAI-compatible endpoints via baseURL
  provider-anthropic/  # Anthropic adapter
  provider-google/  # Google AI adapter
  provider-ollama/  # Ollama adapter
  provider-vercel/  # Vercel AI SDK adapter (20+ LLM providers)
  debug-ui/         # <ConstrueFormDebugPanel />
  server/           # Web Fetch API route handler (Next.js, Hono)
  server-http/      # Standalone HTTP sidecar (Spring, Java, .NET, Go)
  client/           # Client-side engine (POST to server)
  shared/           # Shared TypeScript types
  test/             # Testing utilities
```

## Commands

```bash
pnpm install                 # install all workspace deps
pnpm build                   # build all packages
pnpm test                    # run all tests
pnpm --filter <pkg> test     # run tests for one package
pnpm -r typecheck            # tsc --noEmit in each package that has it
pnpm check                   # Biome via ultracite: lint and format check
pnpm fix                     # apply Biome via ultracite fixes
pnpm size                    # size-limit budgets
pnpm changeset               # create a changeset for release
```

## Core Contracts

### AI Provider interface
```typescript
interface AiProvider {
  generateStructured(input: AiProviderInput): Promise<AiProviderOutput>
}
// AiProviderInput: { prompt, models, context?, signal? }
// AiProviderOutput: { data: unknown, confidence: number, usage?: { tokensIn, tokensOut, cost? } }
```
First-party providers build on `runProviderCall` (`@construe/engine`), which owns the
retry, timeout and abort behaviour.

### Model definition
```typescript
{
  id: string           // e.g. "accidentReport"
  label: string
  description: string
  useCases: string[]
  schema?: StandardSchemaV1   // any Standard Schema library, not only Zod
  fields: FieldDefinition[]
  rules: Rule[]
  task?: ModelTask            // optional re-framing for non-form domains
}
```

### Structured output shape (Phase 4+)
```typescript
{
  model: string
  values: Record<string, unknown>
  fieldRelevance: Record<string, number>
  confidence: number
}
```

Declared `extras` (`ExtraDefinition`) come back as `resolution.extras: Record<string, string>` in the same call. `text` extras are untrusted model output: render as plain text only. Suggest mode returns `IntentSuggestion` (`modelId`, `confidence`, `missingFields`, optional `extras`).

## Public API Shape

The provider lives on the server. The browser uses a client engine that posts to the
route. Adapters (`TanStackConstrueForm`, `RHFConstrueForm`) are components, not config keys.

```typescript
// server route (server only)
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error("OPENAI_API_KEY is not configured")
const engine = createConstrueForm({ provider: openaiProvider({ apiKey }), models })
export const { POST } = createConstrueFormNextHandler(engine, {
  authorize: async (request) => (await isSignedIn(request)) === true, // session check
})

// browser
const client = createClientConstrueForm({ endpoint: "/api/intent", models })
<ConstrueForm engine={client} />
```

## Phased Execution Plan

Historical: all phases below have shipped.

| Phase | Goal |
|-------|------|
| 0 | Architecture RFC, package map, naming conventions, public API draft |
| 1 | Core runtime: `createConstrueForm`, model registry, provider interface, parser |
| 2 | React MVP: `<ConstrueForm />`, hooks, renderer, loading/apply flow |
| 3 | TanStack Form adapter (first adapter) |
| 4 | Smart intent resolution: model selection, field scoring, suggested values |
| 5 | Confidence tier routing (cheap→smart→premium escalation) |
| 6 | Conditional logic engine: `when("field", "val").hide("otherField")` |
| 7 | Debug UI: `<ConstrueFormDebugPanel />` |
| 8 | Provider adapters: OpenAI, Anthropic, Google, Ollama |
| 9 | Docs site, examples (accident report, travel, HR, support, insurance) |
| 10 | v1 readiness: stable API, benchmarks, CI, releases |

**Rule:** Every phase must leave the repo in a working, testable state.

## Confidence Tier Routing (Phase 5)

```typescript
tiers: [
  { id: "fast",    provider: fastProvider,    threshold: 0.72 },
  { id: "smart",   provider: smartProvider,   threshold: 0.88 },
  { id: "premium", provider: premiumProvider }   // final tier, no threshold
]
```

Escalation triggers: provider error, parse failure, unknown model id, schema
validation of a value the model produced (a missing required field does not
escalate), low confidence (below the tier's `threshold`). There is no rule-conflict
trigger. A caller abort is never escalated. The last tier's result is final, and a
`threshold` on the last tier is ignored.

## Anti-Goals

Do not build: chatbot UI, no-code builder, provider lock-in, magic hidden behavior, overcomplicated monolith.
