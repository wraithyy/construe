# @construe/server-http

> Standalone HTTP server for ConstrueForm — run intent resolution as a sidecar service next to any backend (Spring/Java, .NET, Django, Rails, Go).

## Why

- Non-Node backends can't use `@construe/engine` directly
- This package exposes a zero-config Node HTTP server
- Backend proxies through it; API key stays server-side, browser never sees it

```
[Browser] → [Spring API] → [@construe/server-http] → [OpenAI/Anthropic/...]
                ↑                     ↑
           auth, business         API key, models, rules
```

## Install

```bash
npm install @construe/server-http
```

## Quick start — CLI (zero Node code needed)

```bash
CONSTRUE_PROVIDER=openai \
OPENAI_API_KEY=sk-... \
CONSTRUE_AUTH_TOKEN=<random-32+-chars> \
CONSTRUE_MODELS_PATH=/app/models.js \
npx @construe/server-http
```

Or with Docker. The image is built from the monorepo root (pnpm workspace, frozen lockfile):

```bash
docker build -f packages/server-http/Dockerfile -t construe/server-http .
```

The image bundles the OpenAI provider only. To use another provider, install its package into the image the way the Dockerfile does for OpenAI (see the comments there). Base images are referenced by tag, so pin them by digest in your own pipeline. Then:

```bash
docker run --rm \
  -e OPENAI_API_KEY=sk-... \
  -e CONSTRUE_AUTH_TOKEN=<random-32+-chars> \
  -e CONSTRUE_MODELS_PATH=/app/models.js \
  -v $(pwd)/models.js:/app/models.js \
  -p 3001:3001 \
  construe/server-http
```

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `CONSTRUE_PROVIDER` | no | `openai` | `openai` / `anthropic` / `google` / `ollama` |
| `OPENAI_API_KEY` | yes (openai) | — | OpenAI API key |
| `ANTHROPIC_API_KEY` | yes (anthropic) | — | Anthropic API key |
| `GOOGLE_API_KEY` | yes (google) | — | Google AI API key |
| `CONSTRUE_API_KEY` | no | — | Generic fallback API key for any provider |
| `CONSTRUE_OLLAMA_BASE_URL` | no | `http://localhost:11434` | Ollama server URL |
| `CONSTRUE_MODELS_PATH` | yes | — | Absolute path to a trusted JS module exporting `models` (it is executed, see Security) |
| `CONSTRUE_PORT` | no | `3001` | Listen port |
| `CONSTRUE_HOST` | no | `127.0.0.1` | Listen host. Use `0.0.0.0` only behind auth/network controls (the Docker image sets it) |
| `CONSTRUE_PATH` | no | `/api/intent` | Route path for intent resolution |
| `CONSTRUE_AUTH_TOKEN` | yes | — | Bearer token, random, min 32 chars. Server refuses to start without it |
| `CONSTRUE_ALLOW_NO_AUTH` | no | — | `true` explicitly allows running without a token (loud warning); loopback host only |
| `CONSTRUE_ALLOW_PUBLIC_NO_AUTH` | no | — | Must be exactly `i-understand-the-risk` to also allow no-auth on a non-loopback `CONSTRUE_HOST`; otherwise the server refuses to start |
| `CONSTRUE_MAX_CONCURRENT` | no | `16` | Max in-flight resolve requests; excess get `503` + `Retry-After: 1` (`OVERLOADED`). `/health` and `OPTIONS` are not counted |
| `CONSTRUE_CORS_ORIGIN` | no | — | Comma-separated allowed origins, e.g. `http://localhost:8080,https://app.example.com` |
| `CONSTRUE_LOG_LEVEL` | no | `info` | `debug` / `info` / `warn` / `error` |

## Endpoints

- `POST /api/intent` — body `{ "prompt": "..." }`, returns `IntentResolution` JSON
- `POST /api/suggest` — only when `suggest` is passed to `createServer` (programmatic API, no env or CLI option). Body `{ "prompt": "..." }`, returns `IntentSuggestion` JSON. Same auth, CORS and timeouts as `/api/intent`, with its own in-flight limit (`suggest.maxConcurrent`, default: the server's `maxConcurrent`) and a 500-character prompt cap
- `GET /health` — `{ "status": "ok" }`, unauthenticated, reveals nothing about config; for Kubernetes probes

Errors use `{ "error": { "code", "message" } }` with generic messages (see `@construe/server` for the status table); no stack traces or provider text.

## Programmatic API

For cases where you want to configure the server in code rather than ENV:

```typescript
import { createServer } from '@construe/server-http'
import { createConstrueForm } from '@construe/engine'
import { openaiProvider } from '@construe/provider-openai'
import { models } from './models.js'

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY! }),
  models,
})

const server = createServer({
  engine,
  port: 3001,
  auth: { type: 'bearer', token: process.env.CONSTRUE_AUTH_TOKEN! },
  cors: { origin: ['http://spring-app:8080'] },
  path: '/api/intent',
})

await server.listen()
```

To also serve live suggestions, pass a `suggest` engine from `@construe/suggest`.
The suggest path defaults to `/api/suggest` and must differ from the intent path:

```typescript
const server = createServer({
  engine,
  auth: { type: 'bearer', token: process.env.CONSTRUE_AUTH_TOKEN! },
  suggest: { engine: suggest, path: '/api/suggest' },
})
```

## Security

- **Auth:** `CONSTRUE_AUTH_TOKEN` is required; `/api/intent` needs `Authorization: Bearer <token>`, compared in constant time (SHA-256 digests + `timingSafeEqual`). Opt out only with `CONSTRUE_ALLOW_NO_AUTH=true`. Load the token from a secret store or env, never from a committed file; secrets are never logged and are redacted from CLI error output.
- **Network:** binds to `127.0.0.1` by default. Programmatic `createServer` with `auth: false` on a non-loopback host throws unless `allowUnauthenticatedNonLoopback: true` (it then emits a process warning). Terminate TLS in front of it (the token travels in a header).
- **CORS:** off by default. `CONSTRUE_CORS_ORIGIN` is an exact-match allowlist (never reflected blindly, `null` origin never allowed, `Vary: Origin` always set, credentials never allowed). `*` allows any origin without credentials.
- **Limits:** body (16 KiB), prompt (2000 chars) and context caps via `createServer({ route })`, enforced on the stream before buffering; `requestTimeoutMs` (30s) and `headersTimeoutMs` (10s); the upstream call is aborted when the client disconnects.
- **Models file:** `CONSTRUE_MODELS_PATH` is `import()`ed, i.e. it **executes code with this process's privileges and environment (including API keys)**. It comes only from env/CLI, never from a request, must be an absolute file path, and should be a read-only, trusted file.
- **Health:** returns only `{ "status": "ok" }`.
- **Shutdown:** SIGTERM/SIGINT stop accepting connections, close idle ones, and force-close after 10s.
- **Rate limiting** is not built in; enforce it in the calling backend or a gateway. `maxConcurrent` only bounds simultaneous LLM calls. There is no throttle on failed bearer attempts: brute-force protection belongs to the reverse proxy, and the token must be random with 32+ characters.

## Spring integration example

Spring Boot controller that proxies to the sidecar:

```java
@RestController
public class IntentController {
    private final RestTemplate restTemplate;
    private final String construeUrl = "http://construe:3001";

    @PostMapping("/api/form/intent")
    public IntentResolution resolveIntent(@RequestBody IntentRequest request, Principal user) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(System.getenv("CONSTRUE_AUTH_TOKEN"));
        headers.setContentType(MediaType.APPLICATION_JSON);
        return restTemplate.postForObject(
            construeUrl + "/api/intent",
            new HttpEntity<>(request, headers),
            IntentResolution.class
        );
    }
}
```

## Docker Compose with Spring

The image is not published to a registry. Build it locally from the repository root
first, then use the compose file below:

```bash
docker build -f packages/server-http/Dockerfile -t construe/server-http .
```

```yaml
services:
  spring-app:
    image: my-spring-app:latest
    ports:
      - "8080:8080"
    environment:
      CONSTRUE_AUTH_TOKEN: ${CONSTRUE_AUTH_TOKEN}
    depends_on:
      - construe

  construe:
    image: construe/server-http:latest
    environment:
      OPENAI_API_KEY: ${OPENAI_API_KEY}
      CONSTRUE_MODELS_PATH: /app/models.js
      CONSTRUE_AUTH_TOKEN: ${CONSTRUE_AUTH_TOKEN}
      CONSTRUE_CORS_ORIGIN: http://localhost:8080
      CONSTRUE_HOST: 0.0.0.0
    volumes:
      - ./models.js:/app/models.js:ro
    ports:
      - "3001:3001"
```

The runtime image is distroless: it has no shell and no `curl`, so the compose file
has no healthcheck. Probe `GET /health` from your orchestrator instead.

## models.js format

```javascript
// models.js — loaded by CONSTRUE_MODELS_PATH
export const models = [
  {
    id: 'accidentReport',
    label: 'Accident Report',
    description: 'Vehicle accident and incident reporting form',
    useCases: ['accident', 'crash', 'collision', 'insurance claim'],
    schema: { /* Standard Schema */ },
    fields: [ /* FieldDefinition[] */ ],
    rules: [],
  },
]
```
