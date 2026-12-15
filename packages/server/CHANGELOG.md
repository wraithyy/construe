# @construe/server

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

- 0c433b5: Harden the transport layer. `@construe/server`: request limits (method, content type, body size, prompt length), opt-in client `context`, `authorize` and `onError` hooks, `request.signal` forwarding, and a stable `{ error: { code, message } }` body with generic messages (BREAKING for consumers parsing `{ error: string }`). `@construe/server-http`: auth required by default (`CONSTRUE_ALLOW_NO_AUTH=true` to opt out), loopback bind by default, digest-based constant-time token check, streaming body limit, server timeouts, abort on disconnect, minimal `/health`, graceful shutdown, safer model loading. `@construe/client`: `resolveIntent(prompt, { signal, context })`, `timeoutMs`, `credentials`, function `headers`, `ConstrueFormError` codes and response-shape validation.

  `@construe/server-http` additions: `CONSTRUE_AUTH_TOKEN` must now be at least 32 characters (was 16). Running without auth on a non-loopback host is refused: `createServer` throws unless `allowUnauthenticatedNonLoopback: true`, and the CLI requires `CONSTRUE_ALLOW_NO_AUTH=true` plus `CONSTRUE_ALLOW_PUBLIC_NO_AUTH=i-understand-the-risk`. New `maxConcurrent` option / `CONSTRUE_MAX_CONCURRENT` (default 16) caps in-flight resolve requests; excess requests get `503` with `Retry-After: 1` and `{ error: { code: "OVERLOADED", message } }`. The Dockerfile is now a multi-stage pnpm build from the monorepo root running as non-root; brute-force protection for the bearer token belongs to the reverse proxy.

- ec92ec6: Server-trusted context, pricing, query over HTTP and engine-level options.

  - Server context: `createConstrueFormRoute(engine, { context: (request) => ({ ... }) })`
    and `createConstrueFormServerFnHandlers(engine, { context: () => ({ ... }) })` add
    data the server itself produced (for example the signed-in customer's
    profile). It reaches the model as its own "Server context" prompt section,
    separate from untrusted client `context`. At engine level:
    `resolveIntent(prompt, { serverContext })`.
  - `createConstrueForm({ maxContextChars })` replaces the fixed 2000-character
    cap per context section; `createConstrueForm({ task })` sets a task for the
    whole engine and takes precedence over a model's own `task` in the prompt
    (values stay whitelisted to declared fields).
  - Pricing: every first-party provider accepts
    `pricing: { inputPerMTok, outputPerMTok }` and fills `usage.cost` from the
    reported token counts. `ProviderPricing` is exported from `@construe/engine`.
  - `@construe/server`: `createConstrueQueryRoute` and
    `createConstrueQueryServerFnHandlers` serve a `@construe/query` engine and
    return `{ modelId, spec, usage? }`.
  - TanStack Start: `createConstrueFormServerFnHandlers`,
    `createConstrueSuggestServerFnHandlers` and
    `createConstrueQueryServerFnHandlers` return `{ inputValidator, handler }`
    for you to pass to `createServerFn` in your own source.
    `createConstrueFormServerFn` is deprecated: a server function built inside a
    library is not split by Start's compiler, so importing it from a
    client-reachable module bundles the handler, the engine and the provider SDK
    into the browser.

  Behaviour change in `@construe/provider-openai`: `temperature` is no longer
  sent by default (it was always `0.2`), because newer models reject any value
  but their default. Pass `temperature: 0.2` to keep the old behaviour.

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

## 0.1.0

### Minor Changes

- 25962cd: Initial public release. Full feature set: intent resolution engine with confidence tier routing, conditional rules DSL, Standard Schema validation, TanStack Form and React Hook Form adapters, four AI providers (OpenAI, Anthropic, Google, Ollama), debug UI panel, server-side proxy helper, and test utilities.

### Patch Changes

- First release
- Updated dependencies [25962cd]
- Updated dependencies
  - @construe/core@0.1.0
  - @construe/shared@0.1.0
