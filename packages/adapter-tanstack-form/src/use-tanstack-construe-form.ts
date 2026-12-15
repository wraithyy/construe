import type { ConstrueFormEngine } from "@construe/engine";
import type {
  ConstrueFormLabels,
  ConstrueFormStatus,
  FormModel,
  ResolveOptions,
  UseSubmissionReturn,
} from "@construe/form";
import {
  pickFieldValues,
  resolveLabels,
  useConstrueForm,
  useLiveRules,
  useSubmission,
} from "@construe/form";
import type { IntentResolution } from "@construe/shared";
import { useForm, useStore } from "@tanstack/react-form";
import { useCallback, useEffect, useMemo, useRef } from "react";

const EMPTY_VALUES: Record<string, unknown> = {};

// Generic arguments are inferred from the options (validators are never passed),
// so the instance type is derived from this factory instead of spelled out.
function useBaseForm(
  defaultValues: Record<string, unknown>,
  onSubmit: (value: Record<string, unknown>) => Promise<void>
) {
  return useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      await onSubmit(value);
    },
  });
}

export type TanStackFormInstance = ReturnType<typeof useBaseForm>;

export interface UseTanStackConstrueFormOptions {
  labels?: Partial<ConstrueFormLabels> | undefined;
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  onSubmitError?: ((error: unknown) => void) | undefined;
}

export interface UseTanStackConstrueFormReturn
  extends Pick<
    UseSubmissionReturn,
    | "clearFieldError"
    | "fieldErrors"
    | "formErrors"
    | "isSubmitting"
    | "submitError"
  > {
  error: string | null;
  form: TanStackFormInstance;
  /** Fields hidden by rules for the CURRENT form values. */
  hiddenFields: ReadonlySet<string>;
  model: FormModel | null;
  /** Follow-up prompt: merges into the current values when the model is unchanged. */
  refine: (prompt: string, options?: ResolveOptions) => Promise<void>;
  /** Fields required by the model or by rules for the CURRENT form values. */
  requiredFields: ReadonlySet<string>;
  reset: () => void;
  resolution: IntentResolution | null;
  resolve: (prompt: string, options?: ResolveOptions) => Promise<void>;
  status: ConstrueFormStatus;
}

/**
 * Headless TanStack Form binding: resolve (or refine) an intent, then render
 * `form` yourself.
 *
 * @example
 * const { form, model, status, resolve, refine } = useTanStackConstrueForm(engine, {
 *   onSubmit: (values) => save(values),
 * });
 * await resolve("Book a flight to Prague");
 * await refine("make it Friday"); // merges into the current form values
 */
export function useTanStackConstrueForm(
  engine: ConstrueFormEngine,
  options?: UseTanStackConstrueFormOptions
): UseTanStackConstrueFormReturn {
  const {
    error,
    model,
    resolution,
    refine: refineBase,
    reset: resetBase,
    resolve: resolveBase,
    status,
  } = useConstrueForm(engine, {
    getCurrentValues: () => currentValuesRef.current(),
    labels: options?.labels,
  });
  // The live values sit in the TanStack form, not in the base hook.
  const currentValuesRef = useRef<() => Record<string, unknown>>(() => ({}));
  const submitRef = useRef<(v: Record<string, unknown>) => Promise<void>>(() =>
    Promise.resolve()
  );

  // Memoised so rules and the form see one stable seed per resolution.
  const seed = useMemo(
    () =>
      resolution !== null && model !== null
        ? pickFieldValues(model, resolution.values)
        : EMPTY_VALUES,
    [resolution, model]
  );
  const form = useBaseForm(seed, (value) => submitRef.current(value));

  const previousResolutionRef = useRef<IntentResolution | null>(null);
  const formValues = useStore(form.store, (s) => s.values);
  // Until the effect below has loaded the new resolution into the form, the
  // form still holds stale values; evaluate rules on the incoming ones to
  // avoid a one-frame flash of wrong fields.
  const values =
    resolution !== null && previousResolutionRef.current !== resolution
      ? seed
      : formValues;
  const { hiddenFields, requiredFields } = useLiveRules(model, values);
  currentValuesRef.current = () =>
    model ? pickFieldValues(model, values, hiddenFields) : {};
  const submission = useSubmission({
    hiddenFields,
    labels: resolveLabels(options?.labels),
    model,
    onSubmit: options?.onSubmit,
    onSubmitError: options?.onSubmitError,
    requiredFields,
  });
  submitRef.current = submission.submit;

  useEffect(() => {
    if (
      status === "resolved" &&
      resolution !== null &&
      resolution !== previousResolutionRef.current
    ) {
      previousResolutionRef.current = resolution;
      form.update({ defaultValues: seed });
      form.reset();
    }
  }, [status, resolution, form, seed]);

  const { clearErrors } = submission;
  const reset = useCallback(() => {
    clearErrors();
    resetBase();
  }, [clearErrors, resetBase]);
  const resolve = useCallback(
    (prompt: string, resolveOptions?: ResolveOptions) => {
      clearErrors();
      return resolveBase(prompt, resolveOptions);
    },
    [clearErrors, resolveBase]
  );

  const refine = useCallback(
    (prompt: string, resolveOptions?: ResolveOptions) => {
      clearErrors();
      return refineBase(prompt, resolveOptions);
    },
    [clearErrors, refineBase]
  );

  return {
    clearFieldError: submission.clearFieldError,
    error,
    fieldErrors: submission.fieldErrors,
    form,
    formErrors: submission.formErrors,
    hiddenFields,
    isSubmitting: submission.isSubmitting,
    model,
    refine,
    requiredFields,
    reset,
    resolution,
    resolve,
    status,
    submitError: submission.submitError,
  };
}
