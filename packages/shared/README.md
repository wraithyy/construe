# @construe/shared

> Shared types and utilities for Construe packages.

## Install

```bash
pnpm add @construe/shared
```

## Exports

| Export | Purpose |
| --- | --- |
| `ConstrueFormError` | Error class thrown by the engine and the clients. Has a stable `code` |
| `ConstrueFormErrorCode` | Union of codes: `ABORTED`, `CONFIG`, `PARSE`, `PROMPT_TOO_LONG`, `PROVIDER`, `TIMEOUT`, `UNKNOWN_MODEL`, `VALIDATION` |
| `ConstrueFormErrorOptions` | Options type: standard `ErrorOptions` plus optional `attempts` and `usage` |
| `IntentResolution`, `TierAttempt`, `TierEscalationReason`, `InferSchemaOutput` | Resolution types |
| `serializeResolution`, `deserializeResolution`, `SerializableResolution` | JSON-safe form of a resolution, used over HTTP |
| `StandardSchemaV1`, `isStandardSchema`, `validateStandard` | Standard Schema types and helpers |

## Usage

```ts
import { ConstrueFormError, type IntentResolution } from "@construe/shared";

try {
  const resolution: IntentResolution = await engine.resolveIntent(prompt);
} catch (err) {
  if (err instanceof ConstrueFormError && err.code === "TIMEOUT") {
    // show a retry message
  }
}
```

See the [errors guide](https://wraithyy.github.io/construe/engine/errors/) for what each code means.

## License

MIT
