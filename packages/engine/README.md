# @construe/engine

> The kernel: transforms natural language intent into structured output via pluggable AI providers and a reusable rule engine.

[Construe](https://wraithyy.github.io/construe/) — AI-powered structured output. The `@construe/engine` is the domain-agnostic kernel shared by both products: [`@construe/form`](../form) (intent→validated form) and [`@construe/query`](../query) (intent→query spec).

**Golden rule:** The AI emits only structured JSON. Never JSX, HTML, SQL, imperative actions, or side effects. Models validate and route the output; adapters render it.

## Install

```bash
pnpm add @construe/engine
```

## Usage

```ts
import { createConstrueForm, defineModel } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";
import { z } from "zod";

const accidentModel = defineModel({
  id: "accidentReport",
  label: "Accident Report",
  description: "Report a vehicle accident",
  useCases: ["document accident details for insurance"],
  schema: z.object({
    dateTime: z.string().datetime(),
    location: z.string(),
    description: z.string(),
    severity: z.enum(["minor", "moderate", "severe"]),
  }),
  fields: [
    { id: "dateTime", label: "Date & Time", required: true },
    { id: "location", label: "Location", required: true },
    { id: "description", label: "What happened?", required: true },
    {
      id: "severity",
      label: "Severity",
      description: "minor, moderate, or severe",
    },
  ],
  rules: [
    when("severity", "severe")
      .show("emergencyContact")
      .disable("submitLater"),
    when("location")
      .has("highway")
      .require("policeReportNumber"),
  ],
});

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  models: [accidentModel],
});

// Parse natural language
const result = await engine.parse(
  "I had a fender bender this morning at 9am near main street"
);

// result.data.values:
//   { dateTime: "2025-06-24T09:00:00", location: "main street", severity: "minor" }
// result.data.model: "accidentReport"
// result.data.confidence: 0.87
```

### Confidence-tier routing

Escalate from cheap to premium LLMs based on confidence:

```ts
const engine = createConstrueForm({
  tiers: [
    { id: "fast", threshold: 0.72, provider: fastProvider },
    { id: "smart", threshold: 0.88, provider: smartProvider },
    { id: "premium", provider: premiumProvider }, // fallback
  ],
  models: [accidentModel],
});
```

### Conditional logic engine

Define rules that show/hide/disable fields or require others based on values:

```ts
import { when } from "@construe/engine";

when("field", "value")
  .show("otherField")
  .require("requiredField")
  .disable("disabledField");

when("field").has("substring").require("field2");
```

## API

| Export | Purpose |
| --- | --- |
| `createConstrueForm(config)` | Engine factory; returns resolver that parses intent → `ParseResult` |
| `defineModel(spec)` | Type-safe model definition helper |
| `when(field, value)` | Start a conditional rule builder |
| `rules: { evaluate }` | Rule evaluation; used internally and in tests |
| `parseStructuredOutput` | Parse AI envelope; used by providers |
| `routeThroughTiers` | Confidence-based tier escalation logic |
| `ModelRegistry` | Registry of models; used by engine |

### Core types

- `Model<TSchema, TField>` — domain-agnostic model contract
- `BaseField` — minimal field shape; extended by domain (e.g., `FormField`, `QueryField`)
- `Rule` — conditional rule (builder pattern via `when()`)
- `AiProvider` — async interface for structured output generation
- `ParseResult<T>` — `{ data, error, usage }`

## See also

- [Engine Docs](https://wraithyy.github.io/construe/engine/intent-flow/) — full architecture, intent flow, rule system
- [Providers](https://wraithyy.github.io/construe/engine/providers/) — OpenAI, Anthropic, Google, Ollama, Vercel
- [Form](../form) — React renderer for `@construe/form`
- [Query](../query) — Intent resolver for query specs

## License

MIT
