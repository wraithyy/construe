# @construe/adapter-react-hook-form

> React Hook Form integration for Construe intent resolution.

Prefill and manage a React Hook Form instance from intent-resolved values.

## Install

```bash
pnpm add @construe/adapter-react-hook-form react-hook-form @construe/engine @construe/form
```

## Usage

```tsx
import { useRHFConstrueForm } from "@construe/adapter-react-hook-form";
import { useForm } from "react-hook-form";
import { createConstrueForm } from "@construe/engine";

const engine = createConstrueForm({ /* ... */ });

export function MyForm() {
  const methods = useForm({});
  const { setFormValues, isLoading } = useRHFConstrueForm(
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
| `RHFConstrueForm` | Component wrapper |
| `useRHFConstrueForm` | Hook; syncs engine results to React Hook Form |

## Peer dependencies

- `react-hook-form` ^7.0.0+

## See also

- [Adapters](https://wraithyy.github.io/construe/form/adapters/) — Adapter patterns
- [React Hook Form Docs](https://react-hook-form.com/)

## License

MIT
