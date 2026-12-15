# @construe/test

> Testing utilities for Construe: mock providers, fixtures, assertions.

Simplify unit and integration testing of intent resolution logic.

## Install

```bash
pnpm add -D @construe/test
```

## Usage

```ts
import { mockProvider } from "@construe/test";
import { createConstrueForm } from "@construe/engine";

const engine = createConstrueForm({
  provider: mockProvider({ values: { field1: "value1" } }),
  models: [myModel],
});

const result = await engine.parse("any input");
expect(result.data.values).toEqual({ field1: "value1" });
```

## API

| Export | Purpose |
| --- | --- |
| `mockProvider(options)` | Mock AiProvider for testing |
| `mockErrorProvider(error?)` | Mock provider that rejects |

## See also

- [Engine Tests](https://wraithyy.github.io/construe/engine/intent-flow/) — Test patterns

## License

MIT
