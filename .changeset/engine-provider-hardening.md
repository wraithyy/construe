---
"@construe/engine": minor
"@construe/shared": minor
"@construe/query": minor
"@construe/test": minor
"@construe/provider-openai": minor
"@construe/provider-anthropic": minor
"@construe/provider-google": minor
"@construe/provider-ollama": minor
"@construe/provider-vercel": minor
---


Shared provider kernel and production hardening. Breaking and notable changes:

- Provider errors are now `ConstrueFormError` (`PROVIDER`, `PARSE`, `TIMEOUT`, `ABORTED`, `PROMPT_TOO_LONG`) with the SDK error as `cause`; they carry optional `attempts` and `usage` when a tiered resolution fails.
- A non-final tier now escalates on provider error, parse failure, unknown model and validation failure, not only on low confidence. Aborts are never escalated.
- `routeThroughTiers` has a new signature (`tiers, input, parseConfidence, check?`) and `TierResult` changed (`checked`, `attempts`, summed `usage`).
- `@construe/engine` no longer depends on zod; the output envelope is validated by `parseStructuredOutput`, which rejects `null` `values`/`fieldRelevance`.
- Model output is restricted to the selected model's declared fields: unknown keys, prototype keys, values of the wrong type, options not offered and strings over 10 000 characters are dropped before rules and schema validation.
- Rules ignore values of hidden fields (evaluated to a fixpoint) so stale hidden values cannot require other fields.
- The lower of the provider-reported and the envelope confidence is used for tier checks and `IntentResolution.confidence`.
- Lifecycle hooks (`onResolutionStart`, `onResolutionEnd`, `onError`) can no longer change the outcome; their exceptions are swallowed.
- All providers accept `maxOutputTokens` (default 2048). A refusal maps to `PROVIDER` and a truncated reply to `PARSE`, neither is retried.
- Retry defaults: OpenAI and Anthropic retry transient errors twice (previously the SDK's own default), Google, Ollama and Vercel do not retry unless `retries` is set. OpenAI default model is now `gpt-4.1-mini`; Anthropic forced tool use, OpenAI `json_schema`, Ollama schema `format`.
- Client `context` is rendered in a fenced untrusted-data block; Unicode line separators are stripped from prompt metadata. API keys, `x-api-key` and `authorization` values are redacted from error messages.
- `@construe/query`: `fromURLSearchParams(input, model)` now requires the model; at most 20 filters and 5 sorts are kept; `date` values must be strict ISO 8601; `QuerySpec.facets` is removed; `toSQL` throws on non-scalar parameters and `toSQL` escapes LIKE wildcards with `ESCAPE '!'`.
- `resolveIntent(prompt, { signal, context })` is implemented; in-flight dedupe only applies to calls without signal/context.
- The engine no longer exports the internal helpers `abortable` and `confidenceOf`; it exports `DEFAULT_MAX_OUTPUT_TOKENS`.
- Tier escalation on schema validation now only happens when an issue concerns a value the model produced; a required field the user did not mention (omitted per the prompt) no longer escalates to a more expensive tier. All issues are still exposed as `validationIssues`.
- `@construe/query`: `QuerySpec.dropped` (`DroppedClause[]`, reasons `DroppedReason`) reports rejected filters and sorts; confidence is capped at 0.5 when anything was dropped. It is never serialised into URLs.
- `@construe/provider-vercel`: the per-model `toJSONSchema` schema is used only when exactly one model is registered; with several models the shared envelope schema is used.
- `@construe/provider-openai`: new options `baseURL`, `fetch`, `defaultHeaders` (values redacted from errors), `structuredOutput` (`"json_schema"` default, `"json_object"`, `"none"`) and `tokenLimitParam` (`"max_completion_tokens"` default, `"max_tokens"`) for OpenAI-compatible endpoints.
- `buildSystemPrompt(models, context?, options?: { now?: Date })` now states today's UTC date so relative dates can be resolved.
- `@construe/query`: `toTanStackTableState`, `toAgGridFilterModel`, `toURLSearchParams` and `fromURLSearchParams` (and their `TanStackTableState` / `AgGrid*` types) are removed from the package; they are documented copy-paste recipes under `/query/appliers/`. `applyToArray`, `toPredicate`, `toSorter` and `toSQL` stay. New `validateQuerySpec(raw, model)` runs any untrusted spec-shaped value (URL, browser request, storage) through the resolver's whitelist, caps and `dropped` reporting; `confidence` defaults to 1.
