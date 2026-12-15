# @construe/client

> Browser engine that POSTs to a server endpoint, keeping the API key server-side.

Use this when you want intent resolution in the browser but need to keep your AI provider API key on the backend (recommended for security).

## Install

```bash
pnpm add @construe/client
```

## Usage

```ts
import { createClientConstrueForm } from "@construe/client";

const engine = createClientConstrueForm({
  endpoint: "/api/intent", // Your backend route
  models: [
    {
      id: "report",
      label: "Report",
      description: "...",
      useCases: ["..."],
      rules: [],
      fields: [],
    },
  ],
});

const result = await engine.resolveIntent("user intent here", {
  signal: abortController.signal, // optional
});
```

## Options

| Option | Default | Purpose |
| --- | --- | --- |
| `endpoint` | required | Server route accepting `POST { prompt }` |
| `timeoutMs` | `30000` | Aborts the request and throws `TIMEOUT` |
| `usage` | `false` | Sends `"usage": true` so the server includes token usage and cost in the response |
| `headers` | none | Object, or `() => headers \| Promise<headers>` called per request (fresh CSRF/auth tokens) |
| `credentials` | fetch default | Passed to `fetch` (`"include"` for cookie auth) |
| `fetch` | `globalThis.fetch` | Custom fetch |

`resolveIntent(prompt, { signal, context })`: `signal` cancels the request
(`ABORTED`); `context` is sent only when provided and is ignored by
`@construe/server` unless it enables `allowClientContext`. Do not put secrets
in `context`.

## Errors

Every failure is a `ConstrueFormError` (from `@construe/shared`): `TIMEOUT`,
`ABORTED`, `PARSE` (response failed shape validation), or the `code` from the
server's `{ error: { code, message } }` body, falling back to `PROVIDER`.
Server text is length-capped and non-JSON bodies are never surfaced. The legacy
`{ error: string }` body is still understood.

## Suggest client

`createClientConstrueSuggest({ endpoint })` posts `{ prompt }` to a suggest route
(`createConstrueSuggestRoute` or the sidecar's `suggest` option) and returns an
object with `suggest(text, { signal? })`. It takes the same transport options as
the form client (`headers`, `credentials`, `fetch`) and a `timeoutMs` (default
10000). It does not debounce: `useIntentSuggestion` in `@construe/form` does that,
with a 500 ms delay and a 10-character minimum. Pass the returned object to
`ConstrueForm`'s `suggest` prop.

## API

| Export | Purpose |
| --- | --- |
| `createClientConstrueForm(config)` | Client engine factory |
| `createClientConstrueSuggest(config)` | Client for the suggest route |

## See also

- [Server](../server) — Backend route handler
- [Deploy Docs](https://wraithyy.github.io/construe/deploy/server-side/) — Server-side setup

## License

MIT
