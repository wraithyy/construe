# @construe/suggest

## 0.2.0

### Minor Changes

- ec92ec6: Live suggestions while the user types. The new `@construe/suggest` package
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

- ec92ec6: Token usage in HTTP responses is now opt-in per request. The intent route, the
  suggest route, both TanStack Start server functions and the HTTP sidecar leave
  `usage` out of the response unless the request body carries `"usage": true`
  (a non-boolean value is a 400). `createClientConstrueForm` and
  `createClientConstrueSuggest` accept `usage: true` to send the flag. The query
  route and server function follow the same rule. The route option
  `allowUsage: false` ignores the flag and never returns usage.

  Behaviour change: the intent route used to return `usage` whenever the provider
  reported it. Clients that read `resolution.usage` in the browser (for example
  for the debug panel) must now pass `usage: true`. Server-side hooks such as
  `onResolutionEnd` are unaffected.

  `@construe/query`: `engine.resolve()` now returns `usage` (summed over every
  attempted tier) next to `modelId` and `spec`.

### Patch Changes

- Updated dependencies [7586d7d]
- Updated dependencies [0c433b5]
- Updated dependencies [ec92ec6]
- Updated dependencies [ec92ec6]
- Updated dependencies [ec92ec6]
- Updated dependencies [ec92ec6]
  - @construe/engine@0.2.0
  - @construe/shared@0.2.0
