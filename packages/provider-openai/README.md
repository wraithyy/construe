# @construe/provider-openai

> OpenAI provider for Construe intent resolution.

Plug OpenAI's GPT models into the Construe engine for structured output generation.

## Install

```bash
pnpm add @construe/provider-openai
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";

const engine = createConstrueForm({
  provider: openaiProvider({
    apiKey: process.env.OPENAI_API_KEY,
    model: "gpt-4o", // optional; default: gpt-4o-mini
  }),
  models: [
    {
      id: "example",
      label: "Example",
      description: "...",
      schema: z.object({}),
      fields: [],
    },
  ],
});

const result = await engine.parse("user intent");
```

## API

| Export | Purpose |
| --- | --- |
| `openaiProvider(options)` | Create OpenAI provider instance |

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | Your OpenAI API key (required) |
| `model` | `string` | `"gpt-4o-mini"` | Model ID (e.g. `gpt-4o`, `gpt-4-turbo`) |
| `maxPromptLength` | `number` | `2000` | Reject prompts longer than this |
| `defaultConfidence` | `number` | `0.8` | Base confidence when model emits none |

## See also

- [Providers](https://wraithyy.github.io/construe/engine/providers/) — All provider options
- [OpenAI API Docs](https://platform.openai.com/docs/api-reference)

## License

MIT
