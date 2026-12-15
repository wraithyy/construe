# @construe/adapter-react-hook-form

> React Hook Form integration for Construe Form.

Keeps the form values in a React Hook Form instance. The component is a drop-in for `<ConstrueForm />`; the hook gives you the state for your own layout.

## Install

```bash
pnpm add @construe/adapter-react-hook-form react-hook-form @construe/engine @construe/form
```

## Usage

```tsx
import type { ConstrueFormEngine } from "@construe/engine";
import { RHFConstrueForm } from "@construe/adapter-react-hook-form";

export function MyForm({ engine }: { engine: ConstrueFormEngine }) {
  return <RHFConstrueForm engine={engine} onSubmit={(values) => save(values)} />;
}
```

Without a `prompt` prop the component shows a labelled intent input (strings: `labels.promptLabel`, `promptPlaceholder`, `promptSubmit`). The first message resolves the form; later messages call `refine`, which sends the current visible values as `context` and merges the result over them when the model is unchanged, so "actually make it Friday" keeps the other fields. Pass `prompt` (even `""`) to control it yourself; no input is rendered then. Over `@construe/client` the server must enable `allowClientContext` for the model to see the current values; the merge works without it.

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
| `RHFConstrueForm` | Component. Props: `engine`, `components?`, `labels?`, `onSubmit?`, `onSubmitError?`, `prompt?` (controlled mode) |
| `useRHFConstrueForm(engine, options?)` | Hook. Options: `labels?`, `onSubmit?`, `onSubmitError?`. Returns `resolve(prompt, { context? })` (replaces all values) and `refine(prompt, { context? })` (merges into the current values) |

## Peer dependencies

- `react-hook-form`

## See also

- [React Hook Form adapter guide](https://wraithyy.github.io/construe/form/adapter-react-hook-form/)
- [Form adapters](https://wraithyy.github.io/construe/form/adapters/)

## License

MIT
