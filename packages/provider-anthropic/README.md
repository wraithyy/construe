# @construe/provider-anthropic

> Anthropic provider for Construe.

Plugs Claude models into the Construe engine. The reply is forced into a single tool call that follows the envelope schema.

## Install

```bash
pnpm add @construe/provider-anthropic @construe/engine
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { anthropicProvider } from "@construe/provider-anthropic";

const engine = createConstrueForm({
  provider: anthropicProvider({
    apiKey: process.env.ANTHROPIC_API_KEY!,
    model: "claude-3-5-haiku-20241022",
  }),
  models: [/* your models */],
});

const resolution = await engine.resolveIntent("user intent");
```

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | Your Anthropic API key (required) |
| `model` | `string` | `"claude-3-5-haiku-20241022"` | Model ID |
| `maxPromptLength` | `number` | `2000` | Prompts longer than this are rejected with `PROMPT_TOO_LONG` |
| `maxOutputTokens` | `number` | `2048` | Cap on the reply length. A truncated reply fails with `PARSE` |
| `retries` | `number` | 2 | Extra attempts for transient failures only (network, HTTP 408/409/429/5xx) |
| `timeoutMs` | `number` | none | Total time budget across attempts; the in-flight request is aborted and fails with `TIMEOUT` |
| `pricing` | `{ inputPerMTok, outputPerMTok }` | none | Prices per million tokens; fills `usage.cost` when the SDK reports none. Take the values from the vendor's price list |



## API

| Export | Purpose |
| --- | --- |
| `anthropicProvider(options)` | Creates the Anthropic provider |

## See also

- [Providers guide](https://wraithyy.github.io/construe/engine/providers/)
- [Anthropic documentation](https://docs.anthropic.com/)

## License

MIT
