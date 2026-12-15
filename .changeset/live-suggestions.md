---
"@construe/suggest": minor
"@construe/shared": minor
"@construe/server": minor
"@construe/server-http": minor
"@construe/client": minor
"@construe/form": minor
"@construe/adapter-tanstack-form": minor
"@construe/adapter-react-hook-form": minor
---

Live suggestions while the user types. The new `@construe/suggest` package
provides `createConstrueSuggest({ provider, models, extras?, maxMissing? })`, a
light mode with a single provider and no escalation that returns
`{ modelId, confidence, missingFields, extras? }`.

- `@construe/server`: `createConstrueSuggestRoute` and
  `createConstrueSuggestServerFnHandlers`; client `context` is never accepted and the
  prompt is capped at 500 characters by default.
- `@construe/server-http`: `createServer({ suggest: { engine, path? } })` serves
  suggestions behind the same auth and CORS gates, with its own in-flight
  limit (`suggest.maxConcurrent`).
- `@construe/client`: `createClientConstrueSuggest({ endpoint })`.
- `@construe/form`: `useIntentSuggestion`, `useSuggestionHint`,
  `IntentSuggestionHint`, the `suggest` prop on `ConstrueForm` (also on both
  adapter components), `IntentInput` props `hint` and `onTextChange`, and the
  labels `suggestionModel` and `suggestionMissing`.

The endpoint is called on every typing pause: put it behind `authorize` with
rate limiting.
