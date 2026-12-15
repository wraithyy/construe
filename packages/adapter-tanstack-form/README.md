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
import type { ConstrueFormEngine } from "@construe/engine";
import { TanStackConstrueForm } from "@construe/adapter-tanstack-form";

export function MyForm({ engine }: { engine: ConstrueFormEngine }) {
  return <TanStackConstrueForm engine={engine} onSubmit={(values) => save(values)} />;
}
```

Without a `prompt` prop the component shows a labelled intent input (strings: `labels.promptLabel`, `promptPlaceholder`, `promptSubmit`). The first message resolves the form; later messages call `refine`, which sends the current visible values as `context` and merges the result over them when the model is unchanged, so "actually make it Friday" keeps the other fields. Pass `prompt` (even `""`) to control it yourself; no input is rendered then. Over `@construe/client` the server must enable `allowClientContext` for the model to see the current values; the merge works without it.

For a custom layout use the hook, which returns the TanStack `form` instance and the Construe state:

```tsx
import { useTanStackConstrueForm } from "@construe/adapter-tanstack-form";

const { form, model, hiddenFields, fieldErrors, resolve, refine } = useTanStackConstrueForm(engine, {
  onSubmit: save,
});
```

## API

| Export | Purpose |
| --- | --- |
| `TanStackConstrueForm` | Component. Props: `engine`, `components?`, `labels?`, `onSubmit?`, `onSubmitError?`, `prompt?` (controlled mode) |
| `useTanStackConstrueForm(engine, options?)` | Hook. Options: `labels?`, `onSubmit?`, `onSubmitError?`. Returns `resolve(prompt, { context? })` (replaces all values) and `refine(prompt, { context? })` (merges into the current values) |

## Peer dependencies

- `@tanstack/react-form`

## See also

- [TanStack Form adapter guide](https://wraithyy.github.io/construe/form/adapter-tanstack-form/)
- [Form adapters](https://wraithyy.github.io/construe/form/adapters/)

## License

MIT
