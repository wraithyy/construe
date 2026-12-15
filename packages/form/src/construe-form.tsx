import type { FormEvent, ReactElement } from "react";
import { useEffect, useId } from "react";
import { FieldFrame } from "./field-frame.js";
import { FieldRenderer } from "./field-renderer.js";
import { resolveLabels } from "./labels.js";
import type {
  ConstrueFormProps,
  FieldComponents,
  FieldDefinition,
} from "./types.js";
import { useConstrueForm } from "./use-construe-form.js";

export function ConstrueForm({
  components,
  engine,
  labels: labelOverrides,
  onSubmit,
  onSubmitError,
  prompt,
}: ConstrueFormProps): ReactElement {
  const formId = useId();
  const labels = resolveLabels(labelOverrides);
  const {
    error,
    fieldErrors,
    formErrors,
    hiddenFields,
    isSubmitting,
    model,
    requiredFields,
    resolution,
    resolve,
    status,
    submit,
    submitError,
    updateValue,
    clearFieldError,
    values,
  } = useConstrueForm(engine, {
    labels: labelOverrides,
    onSubmit,
    onSubmitError,
  });

  useEffect(() => {
    if (prompt) {
      resolve(prompt).catch(() => undefined);
    }
  }, [prompt, resolve]);

  if (status === "loading") {
    return (
      <div aria-busy="true" data-testid="construe-form-loading" role="status">
        {labels.loading}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div data-testid="construe-form-error" role="alert">
        {error}
      </div>
    );
  }

  if (!(resolution && model)) {
    return <div data-testid="construe-form-idle" />;
  }

  const visibleFields = model.fields.filter(
    (f: FieldDefinition) => !hiddenFields.has(f.id)
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit().catch(() => undefined);
  };

  // Engine-level components act as defaults; the prop takes priority.
  const resolvedComponents: FieldComponents = {
    ...(engine.getComponents() as FieldComponents),
    ...components,
  };

  return (
    // noValidate: our own validation shows accessible, localizable messages.
    <form
      aria-busy={isSubmitting}
      data-testid="construe-form"
      noValidate
      onSubmit={handleSubmit}
    >
      {visibleFields.map((field: FieldDefinition) => {
        const required = requiredFields.has(field.id);
        return (
          <FieldFrame
            error={fieldErrors[field.id]}
            field={field}
            formId={formId}
            key={field.id}
            required={required}
          >
            {({ errorId, id, invalid }) => (
              <FieldRenderer
                components={resolvedComponents}
                errorId={errorId}
                field={field}
                id={id}
                invalid={invalid}
                onChange={(val) => {
                  clearFieldError(field.id);
                  updateValue(field.id, val);
                }}
                required={required}
                selectPlaceholder={labels.selectPlaceholder}
                value={values[field.id] ?? ""}
              />
            )}
          </FieldFrame>
        );
      })}
      {formErrors.length > 0 && (
        <div data-testid="form-validation-error" role="alert">
          {formErrors.join(", ")}
        </div>
      )}
      {submitError && (
        <div data-testid="form-submit-error" role="alert">
          {submitError}
        </div>
      )}
      <button disabled={isSubmitting} type="submit">
        {isSubmitting ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}
