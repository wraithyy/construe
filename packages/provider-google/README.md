# @construe/provider-google

> Google Gemini provider for Construe.

Plugs Google Gemini models into the Construe engine. The response MIME type is JSON; no response schema is sent.

## Install

```bash
pnpm add @construe/provider-google @construe/engine
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { googleProvider } from "@construe/provider-google";

const engine = createConstrueForm({
  provider: googleProvider({
    apiKey: process.env.GOOGLE_API_KEY!,
    model: "gemini-1.5-flash",
  }),
  models: [/* your models */],
});

const resolution = await engine.resolveIntent("user intent");
```

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | Your Google AI API key (required) |
| `model` | `string` | `"gemini-1.5-flash"` | Model ID |
| `maxPromptLength` | `number` | `2000` | Prompts longer than this are rejected with `PROMPT_TOO_LONG` |
| `maxOutputTokens` | `number` | `2048` | Cap on the reply length. A truncated reply fails with `PARSE`; a refusal fails with `PROVIDER` |
| `retries` | `number` | 0 | Extra attempts for transient failures only (network, HTTP 408/409/429/5xx) |
| `timeoutMs` | `number` | none | Total time budget across attempts; the in-flight request is aborted and fails with `TIMEOUT` |
| `pricing` | `{ inputPerMTok, outputPerMTok }` | none | Prices per million tokens; fills `usage.cost` when the SDK reports none. Take the values from the vendor's price list |



## API

| Export | Purpose |
| --- | --- |
| `googleProvider(options)` | Creates the Google AI provider |

## See also

- [Providers guide](https://wraithyy.github.io/construe/engine/providers/)
- [Google AI documentation](https://ai.google.dev/)

## License

MIT
