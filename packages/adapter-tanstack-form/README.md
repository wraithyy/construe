# @construe/adapter-tanstack-form

> TanStack Form integration for Construe Form.

Keeps the form values in a TanStack Form instance. The component is a drop-in for `<ConstrueForm />`; the hook gives you the state for your own layout.

## Install

```bash
pnpm add @construe/adapter-tanstack-form @tanstack/react-form @construe/engine @construe/form
```

Requires TanStack Form 1.x (`@tanstack/react-form >=1.0.0`). 0.x is no longer supported.

## Usage

```tsx
import { TanStackConstrueForm } from "@construe/adapter-tanstack-form";

export function MyForm({ engine }) {
  return <TanStackConstrueForm engine={engine} onSubmit={(values) => save(values)} />;
}
```

For a custom layout use the hook, which returns the TanStack `form` instance and the Construe state:

```tsx
import { useTanStackConstrueForm } from "@construe/adapter-tanstack-form";

const { form, model, hiddenFields, fieldErrors, resolve } = useTanStackConstrueForm(engine, {
  onSubmit: save,
});
```

## API

| Export | Purpose |
| --- | --- |
| `TanStackConstrueForm` | Component. Props: `engine`, `components?`, `labels?`, `onSubmit?`, `onSubmitError?`, `prompt?` |
| `useTanStackConstrueForm(engine, options?)` | Hook. Options: `labels?`, `onSubmit?`, `onSubmitError?` |

## Peer dependencies

- `@tanstack/react-form`

## See also

- [TanStack Form adapter guide](https://wraithyy.github.io/construe/form/adapter-tanstack-form/)
- [Form adapters](https://wraithyy.github.io/construe/form/adapters/)

## License

MIT
