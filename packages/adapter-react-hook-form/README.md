# @construe/adapter-react-hook-form

> React Hook Form integration for Construe intent resolution.

Prefill and manage a React Hook Form instance from intent-resolved values.

## Install

```bash
pnpm add @construe/adapter-react-hook-form react-hook-form @construe/engine @construe/form
```

## Usage

```tsx
import { useRHFIntentForm } from "@construe/adapter-react-hook-form";
import { useForm } from "react-hook-form";
import { createIntentForm } from "@construe/engine";

const engine = createIntentForm({ /* ... */ });

export function MyForm() {
  const methods = useForm({});
  const { setFormValues, isLoading } = useRHFIntentForm(
    engine,
    methods,
    "myModel"
  );

  return <form>{/* ... */}</form>;
}
```

## API

| Export | Purpose |
| --- | --- |
| `RHFIntentForm` | Component wrapper |
| `useRHFIntentForm` | Hook; syncs engine results to React Hook Form |

## Peer dependencies

- `react-hook-form` ^7.0.0+

## See also

- [Adapters](https://wraithyy.github.io/IntentForm/form/adapters/) — Adapter patterns
- [React Hook Form Docs](https://react-hook-form.com/)

## License

MIT
