# @construe/suggest

A light, server-side "suggest" mode for the Construe family. While a user is
still typing, it tells you which form their text matches and which fields are
still worth adding. It reuses the `@construe/engine` kernel like
`@construe/query` does, with one provider and no tier escalation, so a
suggestion stays cheap and fast. Use a small, fast model.

## Install

```bash
pnpm add @construe/suggest
```

## Usage (server)

```ts
import { createConstrueSuggest } from "@construe/suggest";

const suggest = createConstrueSuggest({
  models, // the same models you give createConstrueForm
  provider, // ideally a cheap, fast provider
  maxMissing: 5, // default 5
  extras: [{ id: "tip", instruction: "One short sentence of advice." }],
});

const s = await suggest.suggest("I had a crash yesterday", { signal });
// { modelId, confidence, missingFields: ["place", ...], extras?: { tip }, latencyMs, usage? }
```

Configuration is validated up front: `models` must be non-empty with unique
ids, `maxMissing` must be a positive integer, and `extras` follow the same rules
as `createConstrueForm` (a `CONFIG` error otherwise).

With more than one model, an unknown model id from the provider rejects with
`UNKNOWN_MODEL`. With one model, the id the provider echoes is ignored.

## Output

Model output is untrusted: `missingFields` only contains unique field ids of
the matched model, and `extras` only contains declared ids, as plain strings.
Option lists are removed from the fields sent to the provider.

## Exports

| Export | Purpose |
| --- | --- |
| `createConstrueSuggest(config)` | Returns a `ConstrueSuggestEngine` with `suggest(text, { signal? })` |
| `ConstrueSuggestConfig` | Type of the config object |

`IntentSuggestion` and `ConstrueSuggestEngine` types come from `@construe/shared`.

## Serving it to the browser

- `@construe/server`: `createConstrueSuggestRoute(suggest, options?)` for Web Fetch
  runtimes (Next.js, Hono) and `createConstrueSuggestServerFnHandlers(suggest, options?)`
  for TanStack Start. Client `context` is never accepted.
- `@construe/server-http`: `createServer({ engine, suggest: { engine: suggest } })`,
  programmatic only.
- `@construe/client`: `createClientConstrueSuggest({ endpoint })` on the browser side.
- `@construe/form`: the `suggest` prop on `ConstrueForm`, or `useIntentSuggestion`
  for your own input.

The full setup is in the [live suggestions guide](https://wraithyy.github.io/construe/form/suggestions/).

## Security

Every call spends LLM tokens. The engine has no authentication or rate
limiting, so expose it only behind your own auth, rate limiting and input
length limits. The server routes enforce the prompt length and body size
limits, and the browser hook debounces and cancels superseded requests, but
the rate limit has to be on the server.
