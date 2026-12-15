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
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DefaultValues,
  FieldValues,
  UseFormReturn,
} from "react-hook-form";
import { useForm } from "react-hook-form";

export interface UseRHFConstrueFormOptions {
  labels?: Partial<ConstrueFormLabels> | undefined;
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  onSubmitError?: ((error: unknown) => void) | undefined;
}

export interface UseRHFConstrueFormReturn
  extends Pick<
    UseSubmissionReturn,
    | "clearFieldError"
    | "fieldErrors"
    | "formErrors"
    | "isSubmitting"
    | "submitError"
  > {
  error: string | null;
  form: UseFormReturn<Record<string, unknown>>;
  /** Fields hidden by rules for the CURRENT form values. */
  hiddenFields: ReadonlySet<string>;
  model: FormModel | null;
  onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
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
 * Headless React Hook Form binding: resolve (or refine) an intent, then render
 * `form` yourself.
 *
 * @example
 * const { form, model, status, resolve, refine, onSubmit } = useRHFConstrueForm(engine, {
 *   onSubmit: (values) => save(values),
 * });
 * await resolve("Book a flight to Prague");
 * await refine("make it Friday"); // merges into the current form values
 */
export function useRHFConstrueForm(
  engine: ConstrueFormEngine,
  options?: UseRHFConstrueFormOptions
): UseRHFConstrueFormReturn {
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
  // The live values sit in react-hook-form, not in the base hook.
  const currentValuesRef = useRef<() => Record<string, unknown>>(() => ({}));

  const form = useForm<Record<string, unknown>>({
    defaultValues: {} as DefaultValues<FieldValues>,
  });

  // watch() subscribes this hook to every change, so rules re-run on each edit.
  const [loaded, setLoaded] = useState<IntentResolution | null>(null);
  const formValues = form.watch();
  // Until the effect below has loaded the new resolution into the form, the
  // form still holds stale values; evaluate rules on the incoming ones to
  // avoid a one-frame flash of wrong fields.
  const seed =
    resolution !== null && model !== null
      ? pickFieldValues(model, resolution.values)
      : {};
  const values =
    resolution !== null && loaded !== resolution ? seed : formValues;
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

  useEffect(() => {
    if (status === "resolved" && resolution !== null && resolution !== loaded) {
      form.reset(seed as DefaultValues<FieldValues>);
      setLoaded(resolution);
    }
  }, [status, resolution, loaded, form, seed]);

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

  const onSubmit = form.handleSubmit((v) => submission.submit(v));

  return {
    clearFieldError: submission.clearFieldError,
    error,
    fieldErrors: submission.fieldErrors,
    form,
    formErrors: submission.formErrors,
    hiddenFields,
    isSubmitting: submission.isSubmitting,
    model,
    onSubmit,
    refine,
    requiredFields,
    reset,
    resolution,
    resolve,
    status,
    submitError: submission.submitError,
  };
}
