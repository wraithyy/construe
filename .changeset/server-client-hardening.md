---
"@construe/server": minor
"@construe/server-http": minor
"@construe/client": minor
---

Harden the transport layer. `@construe/server`: request limits (method, content type, body size, prompt length), opt-in client `context`, `authorize` and `onError` hooks, `request.signal` forwarding, and a stable `{ error: { code, message } }` body with generic messages (BREAKING for consumers parsing `{ error: string }`). `@construe/server-http`: auth required by default (`CONSTRUE_ALLOW_NO_AUTH=true` to opt out), loopback bind by default, digest-based constant-time token check, streaming body limit, server timeouts, abort on disconnect, minimal `/health`, graceful shutdown, safer model loading. `@construe/client`: `resolveIntent(prompt, { signal, context })`, `timeoutMs`, `credentials`, function `headers`, `ConstrueFormError` codes and response-shape validation.
