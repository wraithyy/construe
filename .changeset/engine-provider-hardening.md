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

Shared provider kernel and production hardening. The engine now exports `buildSystemPrompt`, `sanitizePromptString`, `ENVELOPE_JSON_SCHEMA`, `runProviderCall` (retry of transient errors with jittered backoff, abortable timeout, error wrapping), `parseModelText` (fence-tolerant) and `resolveWithProviders`; all providers are thin wrappers around them. `resolveIntent(prompt, { signal, context })` is implemented, in-flight dedupe only applies to calls without signal/context, tier routing escalates on provider errors, parse failures, unknown models and validation failures and sums usage (`IntentResolution.attempts`), and `@construe/query` reuses the same routing and `parse(input, { signal, context })`. OpenAI uses `json_schema` output, Anthropic forced tool use, Ollama a schema `format`; OpenAI default model is now `gpt-4.1-mini`. `toSQL` escapes LIKE wildcards with an `ESCAPE '!'` clause. Provider errors are `ConstrueFormError` (`PROVIDER`, `PARSE`, `TIMEOUT`, `ABORTED`, `PROMPT_TOO_LONG`) with the SDK error as `cause`.
