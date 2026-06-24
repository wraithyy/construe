# @construe/shared

> Shared TypeScript types and utilities for Construe packages.

Provides common types (`ModelDefinition`, `BaseField`, etc.) and helpers used across the Construe ecosystem.

## Install

```bash
pnpm add @construe/shared
```

## Usage

```ts
import type { ModelDefinition, BaseField } from "@construe/shared";
import { defineModel } from "@construe/shared";

interface MyField extends BaseField {
  customProp?: string;
}

const model: ModelDefinition<{ id: string }, MyField> = defineModel({
  id: "custom",
  label: "Custom Model",
  description: "My custom model",
  useCases: ["example"],
  fields: [],
  rules: [],
});
```

## API

| Export | Purpose |
| --- | --- |
| `ModelDefinition` | Type for model definitions |
| `BaseField` | Base field type; extend for domain-specific fields |
| `defineModel` | Helper to define a model with type safety |

## See also

- [Engine](../engine) — core Model contract
- [Shared Docs](https://wraithyy.github.io/IntentForm/engine/models/) — type documentation

## License

MIT
