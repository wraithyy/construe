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
      fields: [],
    },
  ],
});

const result = await engine.parse("user intent here");
```

## API

| Export | Purpose |
| --- | --- |
| `createClientConstrueForm(config)` | Client engine factory |

## See also

- [Server](../server) — Backend route handler
- [Deploy Docs](https://wraithyy.github.io/construe/deploy/server-side/) — Server-side setup

## License

MIT
