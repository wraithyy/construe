# @construe/form

> React renderer for natural language → validated, dynamic forms.

[Construe Form](https://wraithyy.github.io/construe/form/overview/) turns a user's intent into a pre-filled form with conditional fields and schema validation, powered by [`@construe/engine`](../engine).

## Install

```bash
pnpm add @construe/form @construe/engine @construe/provider-openai
```

Form adapters for TanStack Form and React Hook Form are separate packages: see [Form adapters](https://wraithyy.github.io/construe/form/adapters/).

## Usage

```tsx
import { createConstrueForm, rules, when } from "@construe/engine";
import { ConstrueForm, type FormModel } from "@construe/form";
import { openaiProvider } from "@construe/provider-openai";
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

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY! }),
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
| `ConstrueForm` | Renders the form for a resolved intent. Props: `engine`, `prompt?`, `components?`, `labels?`, `onSubmit?`, `onSubmitError?` |
| `useConstrueForm(engine, options?)` | Hook with the full state: `resolve(prompt, { context? })`, `submit()`, `updateValue()`, `reset()`, `values`, `status`, `resolution`, `model`, `hiddenFields`, `requiredFields`, `fieldErrors`, `formErrors`, `submitError` |
| `useLiveRules`, `useSubmission` | Building blocks used by `ConstrueForm` and the adapters |
| `validateSubmission`, `pickFieldValues` | Pure validation and payload helpers |
| `FieldRenderer`, `FieldFrame`, `Default*Renderer` | Built-in field rendering, reusable in custom components |
| `DEFAULT_LABELS`, `resolveLabels` | Built-in English strings and the merge helper |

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
