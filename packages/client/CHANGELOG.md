# @construe/client

## 0.2.0

### Minor Changes

- 7586d7d: Rename to Construe family: extract reusable `@construe/engine` kernel, rename core→engine and react→form, add `@construe/provider-vercel` and scaffold `@construe/query`.

  This is a breaking release. The npm scope is now `@construe/*`. The former `@construe/core` package is renamed to `@construe/engine` (a reusable intent→structured-output kernel) and `@construe/react` is renamed to `@construe/form`. Two new packages are introduced: `@construe/provider-vercel` (Vercel AI SDK provider) and `@construe/query` (scaffold). Consumers must update all imports to the new package names.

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

- ec92ec6: Extras: developer-declared outputs that ride along with a resolution.
  `createConstrueForm({ extras: [{ id, instruction, type?, options?, maxLength? }] })`
  asks the model for them in the same call and returns the whitelisted values in
  `resolution.extras`. `text` extras are stripped of control, zero-width and bidi characters and
  truncated; `enum` extras must match one of `options`; undeclared keys are
  dropped and malformed extras never fail or escalate a resolution. The system
  prompt is unchanged when no extras are configured.

  `ConstrueForm`, `TanStackConstrueForm` and `RHFConstrueForm` accept `hintExtra`,
  the id of an extra to render as plain text above the form. `mockProvider`
  accepts `extras`. `ModelTask` gains `omitFieldRelevance`.

- 0c433b5: Harden the transport layer. `@construe/server`: request limits (method, content type, body size, prompt length), opt-in client `context`, `authorize` and `onError` hooks, `request.signal` forwarding, and a stable `{ error: { code, message } }` body with generic messages (BREAKING for consumers parsing `{ error: string }`). `@construe/server-http`: auth required by default (`CONSTRUE_ALLOW_NO_AUTH=true` to opt out), loopback bind by default, digest-based constant-time token check, streaming body limit, server timeouts, abort on disconnect, minimal `/health`, graceful shutdown, safer model loading. `@construe/client`: `resolveIntent(prompt, { signal, context })`, `timeoutMs`, `credentials`, function `headers`, `ConstrueFormError` codes and response-shape validation.

  `@construe/server-http` additions: `CONSTRUE_AUTH_TOKEN` must now be at least 32 characters (was 16). Running without auth on a non-loopback host is refused: `createServer` throws unless `allowUnauthenticatedNonLoopback: true`, and the CLI requires `CONSTRUE_ALLOW_NO_AUTH=true` plus `CONSTRUE_ALLOW_PUBLIC_NO_AUTH=i-understand-the-risk`. New `maxConcurrent` option / `CONSTRUE_MAX_CONCURRENT` (default 16) caps in-flight resolve requests; excess requests get `503` with `Retry-After: 1` and `{ error: { code: "OVERLOADED", message } }`. The Dockerfile is now a multi-stage pnpm build from the monorepo root running as non-root; brute-force protection for the bearer token belongs to the reverse proxy.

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

## 1.0.0

### Patch Changes

- First release
- Updated dependencies [25962cd]
- Updated dependencies
  - @construe/core@0.1.0
  - @construe/shared@0.1.0
