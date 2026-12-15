# @construe/provider-google

> Google AI provider for Construe intent resolution.

Plug Google's Gemini models into the Construe engine for structured output generation.

## Install

```bash
pnpm add @construe/provider-google
```

## Usage

```ts
import { createConstrueForm } from "@construe/engine";
import { googleProvider } from "@construe/provider-google";

const engine = createConstrueForm({
  provider: googleProvider({
    apiKey: process.env.GOOGLE_API_KEY,
    model: "gemini-2.0-flash", // optional; default: gemini-1.5-flash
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
| `googleProvider(options)` | Create Google AI provider instance |

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | Your Google API key (required) |
| `model` | `string` | `"gemini-1.5-flash"` | Model ID (e.g. `gemini-2.0-flash`) |
| `maxPromptLength` | `number` | `2000` | Reject prompts longer than this |
| `defaultConfidence` | `number` | `0.8` | Base confidence when model emits none |

## See also

- [Providers](https://wraithyy.github.io/construe/engine/providers/) — All provider options
- [Google AI Docs](https://ai.google.dev/)

## License

MIT
