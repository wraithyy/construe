# @construe/form

> React renderer for natural language → validated, dynamic forms.

[Construe Form](https://wraithyy.github.io/construe/form/overview/) transforms a user's intent into a prefilled, conditionally-visible, validated form — powered by [`@construe/engine`](../engine).

## Install

```bash
pnpm add @construe/form @construe/engine @construe/provider-openai
```

See [adapters](https://wraithyy.github.io/construe/form/adapters/) for TanStack Form or React Hook Form integration.

## Usage

```tsx
import { createConstrueForm, defineModel } from "@construe/engine";
import { ConstrueForm } from "@construe/form";
import { openaiProvider } from "@construe/provider-openai";
import { z } from "zod";

const travelModel = defineModel({
  id: "tripDetails",
  label: "Trip Details",
  description: "Plan a trip",
  useCases: ["Book a flight and hotel"],
  schema: z.object({
    destination: z.string(),
    startDate: z.string().date(),
    duration: z.number().int().min(1).max(30),
    travelers: z.number().int().min(1),
    budget: z.enum(["budget", "standard", "luxury"]),
  }),
  fields: [
    { id: "destination", label: "Where?", required: true },
    { id: "startDate", label: "When?", required: true },
    { id: "duration", label: "Nights", required: true },
    { id: "travelers", label: "How many?", required: true },
    { id: "budget", label: "Budget tier" },
  ],
});

const engine = createConstrueForm({
  provider: openaiProvider({ apiKey: process.env.OPENAI_API_KEY }),
  models: [travelModel],
});

export function TravelForm() {
  return <ConstrueForm engine={engine} onSubmit={(data) => console.log(data)} />;
}
```

## API

| Export | Purpose |
| --- | --- |
| `ConstrueForm` | React component; renders form, handles submission |
| `useConstrueForm` | Hook; access engine state, parse results, errors |
| `useConstrueFormStatus` | Hook; query loading/error state |
| `FormModel` | Type alias for form-domain Model |

### Props

- `engine: ConstrueFormEngine` — created via `createConstrueForm()`
- `onSubmit?: (values: Record<string, unknown>) => void` — callback on valid submit
- `className?: string` — container styling

### Hooks

```ts
const { engine, result, error, isLoading } = useConstrueForm();
const { loading, submitting } = useConstrueFormStatus();
```

## See also

- [Form Docs](https://wraithyy.github.io/construe/form/overview/) — UI, UX, conditional logic
- [Adapters](https://wraithyy.github.io/construe/form/adapters/) — TanStack Form, React Hook Form
- [Engine](../engine) — kernel (models, rules, providers)

## License

MIT
