import type { FormEvent, ReactElement } from "react";
import { useEffect } from "react";
import { FieldRenderer } from "./field-renderer.js";
import type {
  ConstrueFormProps,
  FieldComponents,
  FieldDefinition,
} from "./types.js";
import { useConstrueForm } from "./use-construe-form.js";

export function ConstrueForm({
  components,
  engine,
  onSubmit,
  prompt,
}: ConstrueFormProps): ReactElement {
  const { error, resolution, resolve, status, updateValue, values } =
    useConstrueForm(engine);

  useEffect(() => {
    if (prompt) {
      resolve(prompt).catch(() => undefined);
    }
  }, [prompt, resolve]);

  if (status === "loading") {
    return <div data-testid="construe-form-loading">Loading…</div>;
  }

  if (status === "error") {
    return <div data-testid="construe-form-error">{error}</div>;
  }

  if (!resolution) {
    return <div data-testid="construe-form-idle" />;
  }

  const model = engine.getModels().find((m) => m.id === resolution.modelId);
  if (!model) {
    return <div data-testid="construe-form-idle" />;
  }

  // Fields are guaranteed to be FieldDefinition[] at runtime (FormModel uses FieldDefinition)
  const fields = model.fields as FieldDefinition[];

  const visibleFields = fields.filter(
    (f: FieldDefinition) => !resolution.hiddenFields.has(f.id)
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSubmit?.(values);
  };

  // Engine-level components act as defaults; the prop takes priority.
  const resolvedComponents: FieldComponents = {
    ...(engine.getComponents() as FieldComponents),
    ...components,
  };

  return (
    <form data-testid="construe-form" onSubmit={handleSubmit}>
      {visibleFields.map((field: FieldDefinition) => (
        <div key={field.id}>
          <label htmlFor={field.id}>{field.label}</label>
          <FieldRenderer
            components={resolvedComponents}
            field={field}
            onChange={(val) => updateValue(field.id, val)}
            required={resolution.requiredFields.has(field.id)}
            value={values[field.id] ?? ""}
          />
        </div>
      ))}
      <button type="submit">Submit</button>
    </form>
  );
}
