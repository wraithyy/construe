---
"@construe/engine": minor
"@construe/server": minor
"@construe/provider-openai": minor
"@construe/provider-anthropic": minor
"@construe/provider-google": minor
"@construe/provider-ollama": minor
"@construe/provider-vercel": minor
---

Server-trusted context, pricing, query over HTTP and engine-level options.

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
