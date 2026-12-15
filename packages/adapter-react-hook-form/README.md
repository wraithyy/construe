# @construe/adapter-react-hook-form

> React Hook Form integration for Construe Form.

Keeps the form values in a React Hook Form instance. The component is a drop-in for `<ConstrueForm />`; the hook gives you the state for your own layout.

## Install

```bash
pnpm add @construe/adapter-react-hook-form react-hook-form @construe/engine @construe/form
```

## Usage

```tsx
import { RHFConstrueForm } from "@construe/adapter-react-hook-form";

export function MyForm({ engine }) {
  return <RHFConstrueForm engine={engine} onSubmit={(values) => save(values)} />;
}
```

For a custom layout use the hook, which returns the React Hook Form `form` instance, an `onSubmit` handler and the Construe state:

```tsx
import { useRHFConstrueForm } from "@construe/adapter-react-hook-form";

const { form, onSubmit, model, hiddenFields, fieldErrors } = useRHFConstrueForm(engine, {
  onSubmit: save,
});
```

## API

| Export | Purpose |
| --- | --- |
| `RHFConstrueForm` | Component. Props: `engine`, `components?`, `labels?`, `onSubmit?`, `onSubmitError?`, `prompt?` |
| `useRHFConstrueForm(engine, options?)` | Hook. Options: `labels?`, `onSubmit?`, `onSubmitError?` |

## Peer dependencies

- `react-hook-form`

## See also

- [React Hook Form adapter guide](https://wraithyy.github.io/construe/form/adapter-react-hook-form/)
- [Form adapters](https://wraithyy.github.io/construe/form/adapters/)

## License

MIT
