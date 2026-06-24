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
import { createIntentFormRoute } from "@construe/server";
import { openaiProvider } from "@construe/provider-openai";

export const POST = createIntentFormRoute({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  models: [
    {
      id: "report",
      label: "Report",
      description: "...",
      schema: z.object({}),
      fields: [],
    },
  ],
});
```

## API

| Export | Purpose |
| --- | --- |
| `createIntentFormRoute(config)` | Returns Web Fetch API handler (Request → Response) |

## See also

- [Client](../client) — Browser-side integration
- [Deploy Docs](https://wraithyy.github.io/IntentForm/deploy/server-side/) — Full setup guide

## License

MIT
