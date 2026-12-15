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

## API

| Export | Purpose |
| --- | --- |
| `createClientConstrueForm(config)` | Client engine factory |

## See also

- [Server](../server) — Backend route handler
- [Deploy Docs](https://wraithyy.github.io/construe/deploy/server-side/) — Server-side setup

## License

MIT
