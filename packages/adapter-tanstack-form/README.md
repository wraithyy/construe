# @construe/adapter-tanstack-form

> TanStack Form integration for Construe intent resolution.

Prefill and manage a TanStack Form instance from intent-resolved values.

## Install

```bash
pnpm add @construe/adapter-tanstack-form @tanstack/react-form @construe/engine @construe/form
```

## Usage

```tsx
import { useTanStackIntentForm } from "@construe/adapter-tanstack-form";
import { useForm } from "@tanstack/react-form";
import { createIntentForm } from "@construe/engine";

const engine = createIntentForm({ /* ... */ });

export function MyForm() {
  const form = useForm({ defaultValues: {} });
  const { setFormValues, isLoading } = useTanStackIntentForm(
    engine,
    form,
    "myModel"
  );

  return <form>{/* ... */}</form>;
}
```

## API

| Export | Purpose |
| --- | --- |
| `TanStackIntentForm` | Component wrapper |
| `useTanStackIntentForm` | Hook; syncs engine results to TanStack Form |

## Peer dependencies

- `@tanstack/react-form` ^0.4.0+

## See also

- [Adapters](https://wraithyy.github.io/IntentForm/form/adapters/) — Adapter patterns
- [TanStack Form Docs](https://tanstack.com/form/latest)

## License

MIT
