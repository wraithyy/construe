---
"@construe/server": minor
"@construe/server-http": minor
"@construe/client": minor
"@construe/query": minor
"@construe/suggest": minor
---

Token usage in HTTP responses is now opt-in per request. The intent route, the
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
