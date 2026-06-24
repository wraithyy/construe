# @construe/debug-ui

> React component for inspecting intent resolution, rules evaluation, and confidence scores.

Embed a debug panel in your app to visualize the engine's decision-making.

## Install

```bash
pnpm add @construe/debug-ui @construe/engine @construe/form
```

## Usage

```tsx
import { ConstrueFormDebugPanel } from "@construe/debug-ui";
import { useConstrueForm } from "@construe/form";

export function MyForm() {
  return (
    <>
      <ConstrueForm engine={engine} />
      <ConstrueFormDebugPanel />
    </>
  );
}
```

## API

| Export | Purpose |
| --- | --- |
| `ConstrueFormDebugPanel` | React component; shows parse results, rules, confidence |

## See also

- [Form Overview](https://wraithyy.github.io/construe/form/overview/) — Integration guide

## License

MIT
