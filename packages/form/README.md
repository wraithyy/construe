# @construe/form

> React renderer for natural language → validated, dynamic forms.

[Construe Form](https://wraithyy.github.io/construe/form/overview/) turns a user's intent into a pre-filled form with conditional fields and schema validation, powered by [`@construe/engine`](../engine).

## Install

```bash
pnpm add @construe/form @construe/engine @construe/client @construe/server @construe/provider-openai
```

Form adapters for TanStack Form and React Hook Form are separate packages: see [Form adapters](https://wraithyy.github.io/construe/form/adapters/).

## Usage

```tsx
import { createClientConstrueForm } from "@construe/client";
import { ConstrueForm, type FormModel } from "@construe/form";
import { rules, when } from "@construe/engine";
import { z } from "zod";

const tripModel: FormModel = {
  id: "tripDetails",
  label: "Trip Details",
  description: "Plan a trip",
  useCases: ["book a flight and hotel"],
  schema: z.object({
    destination: z.string(),
    startDate: z.string(),
    nights: z.number().int().min(1).max(30),
    travelClass: z.enum(["economy", "business"]),
    loyaltyNumber: z.string().optional(),
  }),
  fields: [
    { id: "destination", type: "text", label: "Where?", required: true },
    { id: "startDate", type: "date", label: "When?", required: true },
    { id: "nights", type: "number", label: "Nights", required: true },
    { id: "travelClass", type: "select", label: "Class",
      options: [
        { value: "economy", label: "Economy" },
        { value: "business", label: "Business" },
      ] },
    { id: "loyaltyNumber", type: "text", label: "Loyalty number" },
  ],
  rules: rules(when("travelClass", "economy").hide("loyaltyNumber")),
};

// Browser: calls your server route, which holds the provider and API key
// (createConstrueForm with openaiProvider, exposed via @construe/server).
// Keep API Key Server-Side: https://wraithyy.github.io/construe/deploy/server-side-key/
const engine = createClientConstrueForm({
  endpoint: "/api/intent",
  models: [tripModel],
});

export function TripForm() {
  return (
    <ConstrueForm
      engine={engine}
      onSubmit={(values) => saveTrip(values)} // hidden fields are removed
    />
  );
}
```

## Components and hooks

| Export | Purpose |
| --- | --- |
| `ConstrueForm` | Renders the intent input (unless `prompt` is set) and the form for the resolved intent. Props: `engine`, `prompt?`, `components?`, `labels?`, `onSubmit?`, `onSubmitError?` |
| `IntentInput` | The labelled textarea + button `ConstrueForm` and the adapters render; reuse it in custom shells. Props: `labels`, `onSubmit(text)`, `busy?` |
| `useConstrueForm(engine, options?)` | Hook with the full state: `resolve(prompt, { context? })`, `refine(prompt, { context? })`, `submit()`, `updateValue()`, `reset()`, `values`, `status`, `resolution`, `model`, `hiddenFields`, `requiredFields`, `fieldErrors`, `formErrors`, `submitError` |
| `useLiveRules`, `useSubmission` | Building blocks used by `ConstrueForm` and the adapters |
| `validateSubmission`, `pickFieldValues` | Pure validation and payload helpers |
| `FieldRenderer`, `FieldFrame`, `Default*Renderer` | Built-in field rendering, reusable in custom components |
| `DEFAULT_LABELS`, `resolveLabels` | Built-in English strings and the merge helper |

Without a `prompt` prop, `ConstrueForm` shows an intent input (`labels.promptLabel`,
`promptPlaceholder`, `promptSubmit`; Enter submits). The first message calls
`resolve`; later ones call `refine`, which sends `currentModelId` and
`currentValues` as `context` and, when the engine returns the same model, merges
the result over the current values instead of replacing them. If the model
changes, `refine` behaves like `resolve`. With `prompt` set (even `""`) the
component is controlled and renders no input. Over `@construe/client` the server
must enable `allowClientContext` for the model to see the current values; the
merge works without it.

Custom field components (the `components` map, keyed by field type) receive
`field`, `id`, `value`, `onChange`, `required`, `invalid` and `errorId`. Use `id`
for the DOM id and `htmlFor`, not `field.id`, because `id` is unique per form on a
page.

Submission validates required visible fields and the model schema, shows per-field
errors, and strips hidden fields from the payload. Rules are re-evaluated on every
change. See the [form overview](https://wraithyy.github.io/construe/form/overview/)
for the accessibility attributes and labels.

## See also

- [Form docs](https://wraithyy.github.io/construe/form/overview/): UI, UX, conditional logic
- [Adapters](https://wraithyy.github.io/construe/form/adapters/): TanStack Form, React Hook Form
- [Engine](../engine): kernel (models, rules, providers)

## License

MIT
