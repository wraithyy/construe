# @construe/form-core

Framework-independent logic of Construe Form: one controller object holding the
state of an intent-driven form. No React, no DOM, no UI library. Use it from plain
TypeScript, Angular, Solid, Vue, Svelte or anything else that can subscribe to a
store. `@construe/form` (React) is built on the same pieces.

```bash
pnpm add @construe/form-core @construe/client
```

```typescript
import { createClientConstrueForm } from "@construe/client";
import { createFormController } from "@construe/form-core";

const engine = createClientConstrueForm({ endpoint: "/api/intent", models });
const form = createFormController(engine, { onSubmit: (values) => save(values) });

form.subscribe((state) => render(state)); // new immutable snapshot per change

await form.resolve("Report a car accident that happened yesterday");
form.updateValue("date", "2026-01-09");
await form.submit();
```

## State

`status`, `model`, `values`, `visibleFields`, `hiddenFields`, `requiredFields`,
`fieldErrors`, `formErrors`, `submitError`, `isSubmitting`, `error`, `resolution`
(including `extras`) and `suggestion`.

## Methods

| Method | What it does |
| --- | --- |
| `resolve(prompt, options?)` | Resolves a prompt into a form; a newer call aborts the older one |
| `refine(prompt, options?)` | Follow-up prompt that keeps untouched fields |
| `updateValue(id, value)`, `setValues(values)` | Edits values and re-evaluates rules |
| `submit()` | Validates, strips hidden fields, calls `onSubmit` |
| `clearFieldError(id)`, `reset()` | Housekeeping |
| `setIntentText(text)` | Feeds typed text to the live suggester (needs the `suggest` option) |
| `subscribe(listener)`, `getState()` | Store interface |
| `destroy()` | Aborts in-flight work and drops listeners |

## Options

`onSubmit`, `onSubmitError`, `labels`, `getCurrentValues` (when another form
library owns the values), `suggest`, `suggestDebounceMs` (500), `suggestMinLength`
(10).

## Also exported

`createSuggestionWatcher`, `runSubmission`, `validateSubmission`,
`pickFieldValues`, `mergeResolution`, `findFormModel`,
`suggestionLines`, `pickHintExtra`, `DEFAULT_LABELS`, `resolveLabels`, and the
types `FormModel`, `FieldDefinition`, `FieldType`, `FormState`.

## Rules for integrators

1. Render every string from the state (values, errors, extras, suggestions) as
   text: `textContent`, `{{ }}`, `{text}`. Never `innerHTML`, `[innerHTML]`,
   `v-html` or `{@html}`. Values and extras are model output.
2. Do not put values or extras into `href`, `src`, `style` or event attributes.
3. Read `state.values`, `state.visibleFields` and `state.model`; they are narrowed
   to the fields you declared.
4. Give every model a `schema`. The controller does not check value types.
5. Validate again on the server. Hidden and required fields are computed in the
   browser; they are not a control.
6. Return only what the user sees from `getCurrentValues`.
7. Call `destroy()` when the view goes away and `reset()` when the user changes.
8. Do not write back unconditionally from a subscriber.

Complete examples for plain DOM, Angular, Vue, Solid and Svelte are in the docs
("Without React").
