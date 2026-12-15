import type { FormEvent, ReactElement } from "react";
import { useEffect, useId } from "react";
import { FieldFrame } from "./field-frame.js";
import { FieldRenderer } from "./field-renderer.js";
import { pickHintExtra } from "./hint-extra.js";
import { IntentInput } from "./intent-input.js";
import { resolveLabels } from "./labels.js";
import type {
  ConstrueFormProps,
  FieldComponents,
  FieldDefinition,
} from "./types.js";
import { useConstrueForm } from "./use-construe-form.js";
import { useSuggestionHint } from "./use-suggestion-hint.js";

/**
 * Intent-driven form: shows an intent input (unless `prompt` is set), resolves
 * it with the engine and renders the resulting validated form.
 *
 * @example
 * <ConstrueForm
 *   engine={engine}
 *   onSubmit={(values) => save(values)}
 * />
 * // controlled: <ConstrueForm engine={engine} prompt="Report a car accident" />
 */
export function ConstrueForm({
  components,
  engine,
  hintExtra,
  labels: labelOverrides,
  onSubmit,
  onSubmitError,
  prompt,
  suggest,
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
    refine,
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

  const suggestion = useSuggestionHint({
    engine,
    hidden: status === "loading",
    hintExtra,
    labels,
    // Controlled mode has no typing, so the hook gets no engine and stays idle.
    suggest: prompt === undefined ? suggest : undefined,
  });

  useEffect(() => {
    if (prompt) {
      resolve(prompt).catch(() => undefined);
    }
  }, [prompt, resolve]);

  // Uncontrolled mode. Rendered in every state so typed text survives loading.
  const intent =
    prompt === undefined ? (
      <IntentInput
        busy={status === "loading"}
        {...suggestion}
        labels={labels}
        onSubmit={(text) => {
          // refine falls back to resolve while nothing is resolved yet.
          refine(text).catch(() => undefined);
        }}
      />
    ) : null;

  if (status === "loading") {
    return (
      <>
        {intent}
        <div aria-busy="true" data-testid="construe-form-loading" role="status">
          {labels.loading}
        </div>
      </>
    );
  }

  if (status === "error") {
    return (
      <>
        {intent}
        <div data-testid="construe-form-error" role="alert">
          {error}
        </div>
      </>
    );
  }

  if (!(resolution && model)) {
    return (
      <>
        {intent}
        <div data-testid="construe-form-idle" />
      </>
    );
  }

  const hint = pickHintExtra(resolution, hintExtra);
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
    <>
      {intent}
      {hint && <p data-testid="construe-hint">{hint}</p>}
      {/* noValidate: our own validation shows accessible, localizable messages. */}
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
    </>
  );
}
