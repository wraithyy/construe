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
| `baseURL` | `string` | OpenAI | OpenAI-compatible endpoint, see below |
| `fetch` | `typeof fetch` | global | Custom transport (proxy, mTLS agent) |
| `defaultHeaders` | `Record<string, string>` | — | Extra headers on every request; values are redacted from errors |
| `structuredOutput` | `"json_schema" \| "json_object" \| "none"` | `"json_schema"` | Reply constraint; use `json_object` or `none` when a server rejects `json_schema` |
| `tokenLimitParam` | `"max_completion_tokens" \| "max_tokens"` | `"max_completion_tokens"` | Parameter name for the output cap |
| `temperature` | `number` | not sent | Sampling temperature. Omitted unless set, because many newer models only accept their default and reject other values with HTTP 400 |
| `timeoutMs` | `number` | none | Total time budget across attempts; the in-flight request is aborted and fails with `TIMEOUT` |
| `pricing` | `{ inputPerMTok, outputPerMTok }` | none | Prices per million tokens; fills `usage.cost` when the SDK reports none |

## Temperature and pricing

`temperature` is not sent unless you set it. Many newer models accept only their
default value and reject any other with HTTP 400, so set it only for models that
accept it.

`pricing` fills `usage.cost` from the token counts. The numbers below are
illustrative. Take the real prices, per million tokens, from your vendor's price
list:

```typescript
openaiProvider({
  apiKey,
  pricing: { inputPerMTok: 0.5, outputPerMTok: 1.5 },
})
```



## OpenAI-compatible endpoints

Set `baseURL` to use any server that speaks the OpenAI chat API. Always set
`model` explicitly for non-OpenAI endpoints; the default is an OpenAI model id.
`apiKey` is required by the type, local servers accept any non-empty string.

```ts
// xAI Grok
openaiProvider({ apiKey: process.env.XAI_API_KEY!, baseURL: "https://api.x.ai/v1", model: "grok-4" });

// Local server (LM Studio, vLLM, llama.cpp): often needs a looser format
openaiProvider({
  apiKey: "local",
  baseURL: "http://localhost:1234/v1",
  model: "qwen2.5-7b-instruct",
  structuredOutput: "json_object", // or "none"
  tokenLimitParam: "max_tokens",
});

// Gateway that needs an extra header
openaiProvider({
  apiKey: process.env.GATEWAY_KEY!,
  baseURL: "https://gateway.example.com/v1",
  model: "my-deployment",
  defaultHeaders: { "x-team": process.env.GATEWAY_TEAM! },
});
```

## API

| Export | Purpose |
| --- | --- |
| `openaiProvider(options)` | Creates the OpenAI provider |

## See also

- [Providers guide](https://wraithyy.github.io/construe/engine/providers/)
- [OpenAI documentation](https://platform.openai.com/docs/api-reference)

## License

MIT
