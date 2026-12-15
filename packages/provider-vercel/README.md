# @construe/provider-vercel

A Construe `AiProvider` backed by the [Vercel AI SDK](https://sdk.vercel.ai)
(`ai`). It uses `generateObject` to produce structured output, so you can plug
in any AI SDK model provider (`@ai-sdk/openai`, `@ai-sdk/anthropic`,
`@ai-sdk/google`, etc.).

## Install

```bash
pnpm add @construe/provider-vercel ai @ai-sdk/openai
```

`ai` is a peer dependency; install at least one model provider alongside it.

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { vercelProvider } from "@construe/provider-vercel";
import { openai } from "@ai-sdk/openai";

const engine = createConstrueForm({
  provider: vercelProvider({ model: openai("gpt-4o-mini") }),
  models: [/* ... */],
});
```

## Standard Schema ↔ AI SDK bridge

The engine's `Model.schema` is a [Standard Schema V1](https://standardschema.dev)
value. `generateObject` does **not** accept an arbitrary Standard Schema — it
accepts a Zod schema (Zod implements Standard Schema) or a JSON Schema via the
SDK's `jsonSchema()` helper. Standard Schema V1 is intentionally **not
introspectable**, so it cannot be auto-converted to JSON Schema.

Because of that, this provider drives `generateObject` with a fixed **envelope
schema** describing the structured-output shape every Construe provider returns:

```jsonc
{
  "model": "<model_id>",
  "values": { /* extracted field values */ },
  "fieldRelevance": { /* field id -> 0..1 */ },
  "confidence": 0.0
}
```

`Model.schema` validates form *values*, not this envelope, so it is never passed
directly to `generateObject`. If you want the SDK to validate against a derived
schema, supply `toJSONSchema(model)` and return a JSON Schema 7 object — the
provider wraps it with `jsonSchema()` for you.

```ts
vercelProvider({
  model: openai("gpt-4o-mini"),
  toJSONSchema: (model) => myDerivedJsonSchema(model),
});
```

## Confidence heuristic

The AI SDK does not return a calibrated confidence. This provider derives one:

1. Start from the numeric `confidence` the model emitted. If it is missing, use
   `defaultConfidence` (default `0.8`).
2. Penalise problems the SDK reports:
   - a non-`"stop"` `finishReason` → ×0.5,
   - any `warnings` present → ×0.9.
3. Clamp the result to `[0, 1]`.

The retry policy is the AI SDK's own; `retries` is not an option of this provider.

## Options

| Option              | Type                            | Default | Description                                              |
| ------------------- | ------------------------------- | ------- | -------------------------------------------------------- |
| `model`             | `LanguageModel`                 | —       | AI SDK model instance (e.g. `openai("gpt-4o-mini")`).    |
| `maxPromptLength`   | `number`                        | `2000`  | Reject prompts longer than this (`PROMPT_TOO_LONG`).     |
| `maxOutputTokens`   | `number`                        | `2048`  | Cap on the reply length, sent as the AI SDK's `maxTokens`. |
| `timeoutMs`         | `number`                        | none    | Total time budget; the in-flight request is aborted (`TIMEOUT`). |
| `pricing`           | `{ inputPerMTok, outputPerMTok }` | none  | Prices per million tokens; fills `usage.cost` when the SDK reports none. Take the values from the vendor's price list. |
| `defaultConfidence` | `number`                        | `0.8`   | Base confidence when the model emits none.               |
| `toJSONSchema`      | `(model: Model) => JSONSchema`  | —       | Override the schema passed to `generateObject`.          |
