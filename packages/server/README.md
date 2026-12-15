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
| `createConstrueFormServerFn(engine, options?)` | TanStack Start server function (use middleware for auth) |

### Options

| Option | Default | Purpose |
| --- | --- | --- |
| `maxBodyBytes` | `16384` | Body size cap, enforced while streaming (413) |
| `maxPromptLength` | `2000` | Prompt length cap in characters (413 `PROMPT_TOO_LONG`) |
| `allowClientContext` | `false` | Forward `context` from the body to the engine. It reaches the model prompt, so enable only for trusted clients |
| `maxContextBytes` | `4096` | Serialized `context` cap |
| `authorize(request)` | none | `true` continue, `false` 401, `Response` returned as-is (not on the TanStack Start function) |
| `onError(error, request)` | none | Receives the real error for server-side logging; its exceptions are ignored. `createConstrueFormServerFn` (TanStack Start) calls `onError(error)` with the error only, without a request |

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
