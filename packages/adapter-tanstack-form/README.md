# @construe/adapter-tanstack-form

> TanStack Form integration for Construe intent resolution.

Prefill and manage a TanStack Form instance from intent-resolved values.

## Install

```bash
pnpm add @construe/adapter-tanstack-form @tanstack/react-form @construe/engine @construe/form
```

## Usage

```tsx
import { useTanStackConstrueForm } from "@construe/adapter-tanstack-form";
import { useForm } from "@tanstack/react-form";
import { createConstrueForm } from "@construe/engine";

const engine = createConstrueForm({ /* ... */ });

export function MyForm() {
  const form = useForm({ defaultValues: {} });
  const { setFormValues, isLoading } = useTanStackConstrueForm(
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
| `TanStackConstrueForm` | Component wrapper |
| `useTanStackConstrueForm` | Hook; syncs engine results to TanStack Form |

## Peer dependencies

- `@tanstack/react-form` ^0.4.0+

## See also

- [Adapters](https://wraithyy.github.io/construe/form/adapters/) — Adapter patterns
- [TanStack Form Docs](https://tanstack.com/form/latest)

## License

MIT
