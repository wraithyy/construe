---
"@construe/server": minor
"@construe/server-http": minor
"@construe/client": minor
---

Harden the transport layer. `@construe/server`: request limits (method, content type, body size, prompt length), opt-in client `context`, `authorize` and `onError` hooks, `request.signal` forwarding, and a stable `{ error: { code, message } }` body with generic messages (BREAKING for consumers parsing `{ error: string }`). `@construe/server-http`: auth required by default (`CONSTRUE_ALLOW_NO_AUTH=true` to opt out), loopback bind by default, digest-based constant-time token check, streaming body limit, server timeouts, abort on disconnect, minimal `/health`, graceful shutdown, safer model loading. `@construe/client`: `resolveIntent(prompt, { signal, context })`, `timeoutMs`, `credentials`, function `headers`, `ConstrueFormError` codes and response-shape validation.

`@construe/server-http` additions: `CONSTRUE_AUTH_TOKEN` must now be at least 32 characters (was 16). Running without auth on a non-loopback host is refused: `createServer` throws unless `allowUnauthenticatedNonLoopback: true`, and the CLI requires `CONSTRUE_ALLOW_NO_AUTH=true` plus `CONSTRUE_ALLOW_PUBLIC_NO_AUTH=i-understand-the-risk`. New `maxConcurrent` option / `CONSTRUE_MAX_CONCURRENT` (default 16) caps in-flight resolve requests; excess requests get `503` with `Retry-After: 1` and `{ error: { code: "OVERLOADED", message } }`. The Dockerfile is now a multi-stage pnpm build from the monorepo root running as non-root; brute-force protection for the bearer token belongs to the reverse proxy.
