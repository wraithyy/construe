# @construe/provider-anthropic

> Anthropic provider for Construe intent resolution.

Plug Claude models into the Construe engine for structured output generation.

## Install

```bash
pnpm add @construe/provider-anthropic
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { anthropicProvider } from "@construe/provider-anthropic";

const engine = createConstrueForm({
  provider: anthropicProvider({
    apiKey: process.env.ANTHROPIC_API_KEY,
    model: "claude-3-5-sonnet-20241022", // optional; default: claude-3-5-haiku-20241022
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
| `anthropicProvider(options)` | Create Anthropic provider instance |

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | Your Anthropic API key (required) |
| `model` | `string` | `"claude-3-5-haiku-20241022"` | Model ID (e.g. `claude-3-5-sonnet-20241022`) |
| `maxPromptLength` | `number` | `2000` | Reject prompts longer than this |
| `defaultConfidence` | `number` | `0.8` | Base confidence when model emits none |

## See also

- [Providers](https://wraithyy.github.io/construe/engine/providers/) — All provider options
- [Anthropic API Docs](https://docs.anthropic.com/)

## License

MIT
