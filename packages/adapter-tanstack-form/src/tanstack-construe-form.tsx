import type { ConstrueFormEngine, FieldComponentsMap } from "@construe/engine";
import type {
  ConstrueFormLabels,
  FieldDefinition,
  FieldFrameControlProps,
  FieldOption,
} from "@construe/form";
import {
  FieldFrame,
  IntentInput,
  pickHintExtra,
  resolveLabels,
  useSuggestionHint,
} from "@construe/form";
import type { ConstrueSuggestEngine } from "@construe/shared";
import type { AnyFieldApi } from "@tanstack/react-form";
import type { ComponentType, ReactElement } from "react";
import { useEffect, useId } from "react";
import { useTanStackConstrueForm } from "./use-tanstack-construe-form.js";

export interface TanStackConstrueFormProps {
  /** Optional component overrides; merged with engine-level components (prop wins). */
  components?: FieldComponentsMap;
  engine: ConstrueFormEngine;
  /** Id of the extra to show above the form as plain text. */
  hintExtra?: string | undefined;
  /** Overrides for built-in UI strings (English defaults). */
  labels?: Partial<ConstrueFormLabels> | undefined;
  /** Receives validated values; hidden fields are stripped. */
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  /** Called when onSubmit rejects; the form shows a generic message. */
  onSubmitError?: ((error: unknown) => void) | undefined;
  /**
   * Controlled mode: resolved whenever it changes and no intent input is
   * rendered. Leave it undefined to show the built-in intent input.
   */
  prompt?: string;
  /**
   * Enables live suggestions under the intent input. Every typing pause is
   * one request to this engine.
   */
  suggest?: ConstrueSuggestEngine | undefined;
}

/** Props passed to every custom field component registered via the components map. */
export interface TanStackFieldComponentProps {
  errorId?: string | undefined;
  field: FieldDefinition;
  /** Unique DOM id (prefixed per form instance); use it instead of field.id. */
  id?: string | undefined;
  invalid?: boolean | undefined;
  onChange: (value: unknown) => void;
  required: boolean;
  value: unknown;
}

function MultiselectInput({
  control: { errorId, id, invalid, labelId },
  field: fieldDef,
  onBlur,
  onChange,
  value,
}: {
  control: FieldFrameControlProps;
  field: FieldDefinition;
  onBlur: () => void;
  onChange: (v: unknown) => void;
  value: unknown;
}): ReactElement {
  const opts: FieldOption[] = fieldDef.options ?? [];
  const selected: string[] = Array.isArray(value) ? (value as string[]) : [];
  const toggle = (val: string) => {
    const next = selected.includes(val)
      ? selected.filter((v) => v !== val)
      : [...selected, val];
    onChange(next);
  };
  return (
    <fieldset
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-labelledby={labelId}
      id={id}
      style={{ border: 0, margin: 0, padding: 0 }}
    >
      {opts.map((o) => (
        <label key={o.value}>
          <input
            checked={selected.includes(o.value)}
            onBlur={onBlur}
            onChange={() => toggle(o.value)}
            type="checkbox"
            value={o.value}
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

function FieldInput({
  control,
  field: fieldDef,
  onBlur,
  onChange,
  required,
  selectPlaceholder,
  value,
}: {
  control: FieldFrameControlProps;
  field: FieldDefinition;
  onBlur: () => void;
  onChange: (v: unknown) => void;
  required: boolean;
  selectPlaceholder: string;
  value: unknown;
}): ReactElement {
  const inputA11y = {
    "aria-describedby": control.errorId,
    "aria-invalid": control.invalid || undefined,
    "aria-required": required || undefined,
    id: control.id,
  };

  if (fieldDef.type === "boolean") {
    return (
      <input
        {...inputA11y}
        checked={typeof value === "boolean" ? value : false}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.checked)}
        required={required}
        type="checkbox"
      />
    );
  }

  if (fieldDef.type === "number") {
    return (
      <input
        {...inputA11y}
        onBlur={onBlur}
        onChange={(e) =>
          onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
        }
        placeholder={fieldDef.placeholder}
        required={required}
        type="number"
        value={typeof value === "number" && !Number.isNaN(value) ? value : ""}
      />
    );
  }

  if (fieldDef.type === "select") {
    const opts: FieldOption[] = fieldDef.options ?? [];
    return (
      <select
        {...inputA11y}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        value={typeof value === "string" ? value : ""}
      >
        <option value="">{selectPlaceholder}</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  if (fieldDef.type === "multiselect") {
    return (
      <MultiselectInput
        control={control}
        field={fieldDef}
        onBlur={onBlur}
        onChange={onChange}
        value={value}
      />
    );
  }

  if (fieldDef.type === "textarea") {
    return (
      <textarea
        {...inputA11y}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
        placeholder={fieldDef.placeholder}
        required={required}
        value={typeof value === "string" ? value : ""}
      />
    );
  }

  const inputType: Partial<Record<FieldDefinition["type"], string>> = {
    date: "date",
    email: "email",
    phone: "tel",
    text: "text",
  };

  return (
    <input
      {...inputA11y}
      onBlur={onBlur}
      onChange={(e) => onChange(e.target.value)}
      placeholder={fieldDef.placeholder}
      required={required}
      type={inputType[fieldDef.type] ?? "text"}
      value={typeof value === "string" ? value : ""}
    />
  );
}

function FormField({
  clearFieldError,
  control,
  fieldDef,
  fieldApi,
  isRequired,
  selectPlaceholder,
}: {
  clearFieldError: (fieldId: string) => void;
  control: FieldFrameControlProps;
  fieldApi: AnyFieldApi;
  fieldDef: FieldDefinition;
  isRequired: boolean;
  selectPlaceholder: string;
}): ReactElement {
  return (
    <FieldInput
      control={control}
      field={fieldDef}
      onBlur={fieldApi.handleBlur}
      onChange={(v) => {
        // Clear the stale error as soon as the user edits; re-validated on next submit.
        clearFieldError(fieldDef.id);
        fieldApi.handleChange(v as never);
      }}
      required={isRequired}
      selectPlaceholder={selectPlaceholder}
      value={fieldApi.state.value}
    />
  );
}

/**
 * Intent-driven form on TanStack Form: shows an intent input (unless `prompt` is set),
 * resolves it and renders the validated form.
 *
 * @example
 * <TanStackConstrueForm
 *   engine={engine}
 *   onSubmit={(values) => save(values)}
 * />
 */
export function TanStackConstrueForm({
  components,
  engine,
  hintExtra,
  labels: labelOverrides,
  onSubmit,
  onSubmitError,
  prompt,
  suggest,
}: TanStackConstrueFormProps): ReactElement {
  const formId = useId();
  const labels = resolveLabels(labelOverrides);
  const {
    clearFieldError,
    error,
    fieldErrors,
    form,
    formErrors,
    hiddenFields,
    isSubmitting,
    model,
    refine,
    requiredFields,
    resolution,
    resolve,
    status,
    submitError,
  } = useTanStackConstrueForm(engine, {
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
        labels={labels}
        {...suggestion}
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
        <div
          aria-busy="true"
          data-testid="tanstack-construe-form-loading"
          role="status"
        >
          {labels.loading}
        </div>
      </>
    );
  }

  if (status === "error") {
    return (
      <>
        {intent}
        <div data-testid="tanstack-construe-form-error" role="alert">
          {error}
        </div>
      </>
    );
  }

  if (!(resolution && model)) {
    return (
      <>
        {intent}
        <div data-testid="tanstack-construe-form-idle" />
      </>
    );
  }

  // Engine-level components act as defaults; the prop takes priority.
  const resolvedComponents: FieldComponentsMap = {
    ...engine.getComponents(),
    ...components,
  };

  const hint = pickHintExtra(resolution, hintExtra);
  const visibleFields = model.fields.filter(
    (f: FieldDefinition) => !hiddenFields.has(f.id)
  );

  return (
    <>
      {intent}
      {hint && <p data-testid="construe-hint">{hint}</p>}
      {/* noValidate: our own validation shows accessible, localizable messages. */}
      <form
        aria-busy={isSubmitting}
        data-testid="tanstack-construe-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit().catch(() => undefined);
        }}
      >
        {visibleFields.map((fieldDef: FieldDefinition) => {
          const isRequired = requiredFields.has(fieldDef.id);

          // If a custom component is registered for this field type, use it.
          const CustomComponent = resolvedComponents[fieldDef.type] as
            | ComponentType<TanStackFieldComponentProps>
            | undefined;

          return (
            <FieldFrame
              error={fieldErrors[fieldDef.id]}
              field={fieldDef}
              formId={formId}
              group={
                CustomComponent === undefined && fieldDef.type === "multiselect"
              }
              key={fieldDef.id}
              required={isRequired}
            >
              {(control) => (
                <form.Field name={fieldDef.id}>
                  {(rawApi) => {
                    const fieldApi = rawApi as unknown as AnyFieldApi;
                    if (CustomComponent !== undefined) {
                      return (
                        <CustomComponent
                          errorId={control.errorId}
                          field={fieldDef}
                          id={control.id}
                          invalid={control.invalid}
                          onChange={(val) => {
                            clearFieldError(fieldDef.id);
                            fieldApi.handleChange(val as never);
                          }}
                          required={isRequired}
                          value={fieldApi.state.value ?? ""}
                        />
                      );
                    }
                    return (
                      <FormField
                        clearFieldError={clearFieldError}
                        control={control}
                        fieldApi={fieldApi}
                        fieldDef={fieldDef}
                        isRequired={isRequired}
                        selectPlaceholder={labels.selectPlaceholder}
                      />
                    );
                  }}
                </form.Field>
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
