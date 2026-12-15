# @construe/test

> Test helpers for Construe: providers that return fixed output or fail on purpose.

## Install

```bash
pnpm add -D @construe/test
```

## Usage

```ts
import { mockErrorProvider, mockProvider } from "@construe/test";
import { createConstrueForm } from "@construe/engine";
import { expect, it } from "vitest";

it("pre-fills the values the provider returns", async () => {
  const engine = createConstrueForm({
    provider: mockProvider({ modelId: "myModel", values: { field1: "value1" } }),
    models: [myModel],
  });

  const resolution = await engine.resolveIntent("any input");
  expect(resolution.values).toEqual({ field1: "value1" });
});
```

## API

| Export | Purpose |
| --- | --- |
| `mockProvider({ modelId, values?, fieldRelevance?, confidence?, usage?, extras? })` | Provider that always returns the given envelope. `confidence` defaults to `0.9`. `extras` is returned as raw model output; the engine still whitelists it against the declared extras |
| `mockErrorProvider(message)` | Provider that always throws an `Error` with `message` |

`mockErrorProvider` throws a plain `Error`, not a `ConstrueFormError`. Use it to test
how your code reacts to an unexpected failure. To test a specific error code, throw a
`ConstrueFormError` from a custom provider.

## See also

- [Errors guide](https://wraithyy.github.io/construe/engine/errors/)

## License

MIT
