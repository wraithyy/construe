# @construe/debug-ui

> React panel for inspecting a Construe resolution: status, model, confidence, field state and token usage.

## Install

```bash
pnpm add -D @construe/debug-ui
```

## Usage

Pass the values you already have from `useConstrueForm` (or from your own resolution handling):

```tsx
import { ConstrueFormDebugPanel } from "@construe/debug-ui";
import { useConstrueForm } from "@construe/form";

export function MyForm({ engine }) {
  const { status, resolution, error, hiddenFields, requiredFields, values } =
    useConstrueForm(engine);

  return (
    <>
      {/* ...your form... */}
      <ConstrueFormDebugPanel
        error={error}
        hiddenFields={hiddenFields}
        requiredFields={requiredFields}
        resolution={resolution}
        status={status}
        values={values}
      />
    </>
  );
}
```

## Props

All props are optional.

| Prop | Type | Shows |
| --- | --- | --- |
| `status` | `"idle" \| "loading" \| "resolved" \| "error"` | Current state |
| `resolution` | `IntentResolution \| null` | Model, confidence, field relevance, tier and attempts |
| `prompt` | `string` | The prompt that was resolved |
| `modelId`, `confidence`, `fieldRelevance`, `latencyMs` | scalars and map | Overrides for the matching resolution fields |
| `hiddenFields`, `requiredFields`, `values` | sets and record | Rule state and current values |
| `tierSelected`, `providerUsed` | `string` | Labels for the tier and provider |
| `tokensIn`, `tokensOut` | `number` | Token counts |
| `error` | `string \| null` | Error message to display |

Do not ship the panel to end users. It can show prompts and field values.

## License

MIT
