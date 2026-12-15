# @construe/provider-ollama

> Ollama provider for Construe.

Runs intent resolution against a local Ollama server. No API key is needed. The envelope schema is sent as `format`, which requires Ollama 0.5 or newer.

## Install

```bash
pnpm add @construe/provider-ollama @construe/engine
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { ollamaProvider } from "@construe/provider-ollama";

const engine = createConstrueForm({
  provider: ollamaProvider({
    model: "llama3.2",
    baseUrl: "http://localhost:11434",
  }),
  models: [/* your models */],
});

const resolution = await engine.resolveIntent("user intent");
```

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `model` | `string` | — (required) | Model name, for example `llama3.2` |
| `baseUrl` | `string` | `"http://localhost:11434"` | Ollama server URL |
| `maxPromptLength` | `number` | `2000` | Prompts longer than this are rejected with `PROMPT_TOO_LONG` |
| `maxOutputTokens` | `number` | `2048` | Cap on the reply length. A truncated reply fails with `PARSE` |
| `retries` | `number` | 0 | Extra attempts for transient failures only (network, HTTP 408/409/429/5xx) |
| `timeoutMs` | `number` | none | Total time budget across attempts; the in-flight request is aborted and fails with `TIMEOUT` |
| `pricing` | `{ inputPerMTok, outputPerMTok }` | none | Prices per million tokens; fills `usage.cost` when the SDK reports none. Local models usually need none |



## API

| Export | Purpose |
| --- | --- |
| `ollamaProvider(options)` | Creates the Ollama provider |

## See also

- [Providers guide](https://wraithyy.github.io/construe/engine/providers/)
- [Ollama documentation](https://ollama.com/)

## License

MIT
