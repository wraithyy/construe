# @construe/provider-openai

> OpenAI provider for Construe.

Plugs OpenAI chat models into the Construe engine. Output is constrained with a JSON schema.

## Install

```bash
pnpm add @construe/provider-openai @construe/engine
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";

const engine = createConstrueForm({
  provider: openaiProvider({
    apiKey: process.env.OPENAI_API_KEY!,
    model: "gpt-4.1-mini",
  }),
  models: [/* your models */],
});

const resolution = await engine.resolveIntent("user intent");
```

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | Your OpenAI API key (required) |
| `model` | `string` | `"gpt-4.1-mini"` | Model ID |
| `maxPromptLength` | `number` | `2000` | Prompts longer than this are rejected with `PROMPT_TOO_LONG` |
| `maxOutputTokens` | `number` | `2048` | Cap on the reply length. A truncated reply fails with `PARSE`; a refusal fails with `PROVIDER` |
| `retries` | `number` | 2 | Extra attempts for transient failures only (network, HTTP 408/409/429/5xx) |
| `timeoutMs` | `number` | none | Total time budget across attempts; the in-flight request is aborted and fails with `TIMEOUT` |



## API

| Export | Purpose |
| --- | --- |
| `openaiProvider(options)` | Creates the OpenAI provider |

## See also

- [Providers guide](https://wraithyy.github.io/construe/engine/providers/)
- [OpenAI documentation](https://platform.openai.com/docs/api-reference)

## License

MIT
