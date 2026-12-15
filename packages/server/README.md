# @construe/server

> Web Fetch API route handler for Next.js, Hono, Cloudflare Workers, etc.

Add intent resolution to your backend API without boilerplate.

## Install

```bash
pnpm add @construe/server @construe/engine @construe/provider-openai
```

## Usage (Next.js)

```ts
// app/api/intent/route.ts
import { createConstrueForm } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";
import { createConstrueFormNextHandler } from "@construe/server";
import { models } from "@/lib/models";

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  throw new Error("OPENAI_API_KEY is not configured");
}

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey }),
  models,
});

export const { POST } = createConstrueFormNextHandler(engine);
```

## Security: read this first

The route is **unauthenticated and not rate limited by default**, and every
call spends LLM tokens. Put it behind your own authentication and rate limiting,
or use the `authorize` hook (return `false` for 401, or a `Response` such as a
429 to send it as-is):

```ts
createConstrueFormRoute(engine, {
  authorize: async (req) => (await isLoggedIn(req)) || false,
  onError: (error, req) => logger.error({ error, url: req.url }),
});
```

## API

| Export | Purpose |
| --- | --- |
| `createConstrueFormRoute(engine, options?)` | Web Fetch API handler (Request → Response) |
| `createConstrueFormNextHandler(engine, options?)` | `{ POST }` for Next.js App Router |
| `createConstrueFormHonoRoute(engine, options?)` | Hono handler (uses `c.req.raw`) |
| `createConstrueFormServerFnHandlers(engine, options?)` | `{ inputValidator, handler }` for a TanStack Start server function; pass them to `createServerFn` in your own file (use middleware for auth). `createConstrueFormServerFn` is deprecated: a server function built inside a library is not split out of the client bundle |
| `createConstrueSuggestRoute(engine, options?)` | Web Fetch handler for live suggestions (`POST { prompt }`, returns `IntentSuggestion`). Same hardening and error map as the intent route, no `context`, and `maxPromptLength` defaults to `500` |
| `createConstrueSuggestServerFnHandlers(engine, options?)` | Same, for live suggestions (`{ data: { prompt } }`) |
| `createConstrueQueryRoute(engine, options?)` | Web Fetch handler for query resolution (`POST { prompt }`, returns `{ modelId, spec, usage? }`). Same hardening and error map as the intent route, no server context |
| `createConstrueQueryServerFnHandlers(engine, options?)` | Same, for query resolution (`{ data: { prompt } }`) |

Suggest routes need an engine from `@construe/suggest`. Give them their own
`authorize` with rate limiting: they run on every typing pause.

### Options

| Option | Default | Purpose |
| --- | --- | --- |
| `maxBodyBytes` | `16384` | Body size cap, enforced while streaming (413) |
| `maxPromptLength` | `2000` | Prompt length cap in characters (413 `PROMPT_TOO_LONG`) |
| `allowClientContext` | `false` | Forward `context` from the body to the engine. It reaches the model prompt, so enable only for trusted clients |
| `maxContextBytes` | `4096` | Serialized `context` cap |
| `authorize(request)` | none | `true` continue, `false` 401, `Response` returned as-is (not on the TanStack Start function) |
| `onError(error, request)` | none | Receives the real error for server-side logging; its exceptions are ignored. The TanStack Start handlers call `onError(error)` with the error only, without a request |

### Server context

The `context` option (a callback that receives the request, or no arguments for the
TanStack Start server functions) supplies trusted data for the model, such as a
session's customer profile. It is passed to the engine as `serverContext`, separate
from the client `context` in the body. A throwing callback is reported to `onError`,
and the caller gets a generic error. Build the value only from server-side data.

### Token usage in responses

Token usage and cost are returned only to a request that asks for them. Send
`"usage": true` in the body (`{ "prompt": "...", "usage": true }`) and the
response includes `usage`; otherwise the key is omitted. This applies to the
intent route, the suggest route, both TanStack Start server functions and the
HTTP sidecar. A non-boolean `usage` is a 400. Server-side hooks such as
`onResolutionEnd` always see usage. Set the route option `allowUsage: false`
to ignore the flag and never return usage to callers.

`request.signal` is forwarded to `engine.resolveIntent`, so a client disconnect
cancels the upstream call. All responses carry `Cache-Control: no-store` and
`X-Content-Type-Options: nosniff`.

### Errors

Body: `{ "error": { "code": string, "message": string } }`. Messages are fixed
and generic; provider/engine error text is never sent to the browser.

| Condition | Status | `code` |
| --- | --- | --- |
| Not POST | 405 (`Allow: POST`) | `METHOD_NOT_ALLOWED` |
| `authorize` returned `false` / threw | 401 / 500 | `UNAUTHORIZED` / `INTERNAL` |
| Content-Type not `application/json` | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| Invalid JSON, bad shape, empty prompt, bad `context` | 400 | `BAD_REQUEST` |
| Body or `context` too large | 413 | `PAYLOAD_TOO_LARGE` |
| Prompt too long | 413 | `PROMPT_TOO_LONG` |
| Engine `PROVIDER` / `PARSE` / `VALIDATION` / `UNKNOWN_MODEL` | 502 | same code |
| Engine `TIMEOUT` | 504 | `TIMEOUT` |
| Engine `ABORTED` (client left) | 499, empty body | `ABORTED` |
| Engine `CONFIG`, any other error | 500 | `CONFIG` / `INTERNAL` |

The error body shape changed from `{ error: string }`; `@construe/client`
accepts both.

## See also

- [Client](../client) — Browser-side integration
- [Deploy Docs](https://wraithyy.github.io/construe/deploy/server-side/) — Full setup guide

## License

MIT
