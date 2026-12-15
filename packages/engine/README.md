# @construe/engine

> The kernel: turns natural language into validated, structured output through pluggable AI providers, confidence-tier routing and a rule engine.

The domain-agnostic kernel shared by both products: [`@construe/form`](../form) (intent to validated form) and [`@construe/query`](../query) (intent to query spec). Full documentation: <https://wraithyy.github.io/construe/engine/intent-flow/>.

**Golden rule:** the AI emits only structured JSON. Models validate and route the output; adapters and appliers render or execute it.

## Install

```bash
pnpm add @construe/engine @construe/provider-openai
```

## Usage

```ts
import { createConstrueForm, defineModel, rules, when } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";
import { z } from "zod"; // any Standard Schema library works

const accidentModel = defineModel({
  id: "accidentReport",
  label: "Accident Report",
  description: "Report a vehicle accident",
  useCases: ["document accident details for insurance"],
  schema: z.object({
    incidentDate: z.string(),
    location: z.string(),
    severity: z.enum(["minor", "moderate", "severe"]),
  }),
  fields: [
    { id: "incidentDate", label: "Date", type: "date", required: true },
    { id: "location", label: "Location", type: "text", required: true },
    { id: "severity", label: "Severity", type: "select",
      options: [
        { value: "minor", label: "Minor" },
        { value: "moderate", label: "Moderate" },
        { value: "severe", label: "Severe" },
      ] },
    { id: "policeReportNumber", label: "Police report", type: "text" },
  ],
  rules: rules(
    when("severity", "minor").hide("policeReportNumber"),
    when("severity", "severe").require("policeReportNumber"),
  ),
});

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY! }),
  models: [accidentModel],
});

const resolution = await engine.resolveIntent(
  "I had a fender bender this morning near main street",
  { signal: AbortSignal.timeout(20_000) },
);
// resolution.modelId, resolution.values, resolution.confidence,
// resolution.hiddenFields, resolution.requiredFields, resolution.validationIssues
```

`resolveIntent` rejects with a `ConstrueFormError` (from `@construe/shared`) whose `code` is one of `ABORTED`, `CONFIG`, `PARSE`, `PROMPT_TOO_LONG`, `PROVIDER`, `TIMEOUT`, `UNKNOWN_MODEL`. Schema mismatches are reported in `validationIssues`, not thrown.

### Confidence-tier routing

Use `tiers` instead of `provider` to escalate from cheap to stronger providers. A tier is skipped when its provider fails, its reply does not parse, its model is unknown, its values fail the schema, or its confidence is below `threshold`. The last tier's result is final.

```ts
const engine = createConstrueForm({
  models: [accidentModel],
  tiers: [
    { id: "fast", provider: fastProvider, threshold: 0.72 },
    { id: "smart", provider: smartProvider, threshold: 0.88 },
    { id: "premium", provider: premiumProvider }, // final tier
  ],
});
```

`resolution.attempts` lists the tiers tried, with reasons; `resolution.usage` sums tokens over all tiers.

### Writing a provider

```ts
import { ENVELOPE_JSON_SCHEMA, runProviderCall, type AiProvider } from "@construe/engine";

export function myProvider(apiKey: string): AiProvider {
  return {
    generateStructured: (input) =>
      runProviderCall({ name: "MyLLM", retries: 2, timeoutMs: 15_000, secrets: [apiKey] }, input,
        async ({ signal, systemPrompt }) => {
          // call your SDK with `systemPrompt`, `input.prompt` and `signal`
          // return { text } or { data }
        }),
  };
}
```

`runProviderCall` enforces the prompt-length limit, retries transient failures, applies the timeout and parses the envelope. See the provider guide for details.

## Extras

Extras are outputs declared on the engine that the model returns in the same
call: a short `text` hint or an `enum` value such as a route.

```ts
const engine = createConstrueForm({
  models,
  provider,
  extras: [
    { id: "hint", instruction: "One sentence on what to add next.", maxLength: 200 },
    { id: "route", type: "enum", instruction: "Owning team.", options: ["claims", "travel"] },
  ],
});

const { extras } = await engine.resolveIntent(prompt); // extras?: Record<string, string>
```

Text extras are sanitised and truncated; enum extras must match `options`.
Missing or invalid extras are dropped silently. Model output is still untrusted:
render text extras as plain text and branch only on `enum` values. Custom
providers receive `input.extras`, but they must pass it to `buildSystemPrompt`
to get the model to return them. See the [extras guide](https://wraithyy.github.io/construe/engine/extras/).

## Server context and prompt options

`resolveIntent` takes two kinds of extra context:

- `context` is untrusted: it may come from the client. It is rendered as a
  separate prompt block, and the model is told it is data only.
- `serverContext` is trusted: pass only data the server produced, such as the
  signed-in customer's profile. It is rendered in its own labelled block.

```typescript
const engine = createConstrueForm({ models, provider, maxContextChars: 2000 })

await engine.resolveIntent(prompt, {
  serverContext: { customer: { country: 'CZ', tier: 'gold' } }, // from your session
})
```

`maxContextChars` (default 2000) caps the JSON of each context block; longer
blocks are cut and marked `[truncated]`. An engine-level `task` re-frames the prompt
for every model and does not turn off the whitelisting of `values` to declared fields.

Providers accept `pricing: { inputPerMTok, outputPerMTok }`. When the SDK reports no
cost, the engine computes `usage.cost` from the token counts. Use the real prices from
the vendor's price list.

## API

| Export | Purpose |
| --- | --- |
| `createConstrueForm(config)` | Creates the engine: `resolveIntent(prompt, { signal?, context?, serverContext? })`. Config takes `task`, `maxContextChars`, `extras`, `onResolutionEnd`, and the `provider` or `tiers` routing options |
| `validateExtraDefinitions`, `restrictExtras`, `DEFAULT_EXTRA_MAX_LENGTH` | Extra validation and whitelisting helpers (default text limit 280) |
| `defineModel(model)` | Type-safe model helper |
| `when(field, value)`, `rules(...)` | Rule builder: `hide`, `show`, `require`, `unrequire` |
| `evaluateRules(rules, fields, values)` | Computes `{ hiddenFields, requiredFields }` |
| `ModelRegistry` | Model registry used by the engine |
| `routeThroughTiers` | Tier routing primitive used by the engine |
| `parseStructuredOutput`, `parseModelText` | Envelope and JSON parsing |
| `runProviderCall`, `isTransientError`, `redactSecrets` | Provider authoring helpers |
| `buildSystemPrompt`, `sanitizePromptString`, `ENVELOPE_JSON_SCHEMA` | Prompt and schema helpers for providers |
| `resolveWithProviders`, `validateProviderRouting` | Routing helpers shared with `@construe/query` |

Types: `Model`, `BaseField`, `Rule`, `AiProvider`, `AiProviderInput`, `AiProviderOutput`, `ConfidenceTier`, `ConstrueFormConfig`, `ConstrueFormEngine`, `ExtraDefinition`, `ResolveIntentOptions` and `TierAttempt`. `IntentResolution` comes from `@construe/shared`.

## License

MIT
