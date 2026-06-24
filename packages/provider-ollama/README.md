# @construe/provider-ollama

> Ollama provider for Construe intent resolution.

Run intent resolution locally using Ollama and open-source LLMs (no API key required).

## Install

```bash
pnpm add @construe/provider-ollama
```

## Usage

First, start an Ollama server:

```bash
ollama serve
ollama pull mistral  # or your preferred model
```

Then use in Construe:

```ts
import { createConstrueForm } from "@construe/engine";
import { ollamaProvider } from "@construe/provider-ollama";

const engine = createConstrueForm({
  provider: ollamaProvider({
    model: "mistral", // required
    baseUrl: "http://localhost:11434", // optional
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
| `ollamaProvider(options)` | Create Ollama provider instance |

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `model` | `string` | — | Model name (e.g. `mistral`, `llama2`, `neural-chat`) - required |
| `baseUrl` | `string` | `"http://localhost:11434"` | Ollama server URL |
| `maxPromptLength` | `number` | `2000` | Reject prompts longer than this |
| `defaultConfidence` | `number` | `0.7` | Base confidence when model emits none |

## See also

- [Providers](https://wraithyy.github.io/construe/engine/providers/) — All provider options
- [Ollama](https://ollama.ai/) — Local LLM runtime

## License

MIT
