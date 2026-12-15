import type { ConstrueFormEngine } from "@construe/engine";
import type {
  ConstrueFormLabels,
  ConstrueFormStatus,
  FormModel,
  UseSubmissionReturn,
} from "@construe/form";
import {
  resolveLabels,
  useConstrueForm,
  useLiveRules,
  useSubmission,
} from "@construe/form";
import type { IntentResolution } from "@construe/shared";
import type React from "react";
import { useEffect, useState } from "react";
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
  /** Fields required by the model or by rules for the CURRENT form values. */
  requiredFields: ReadonlySet<string>;
  reset: () => void;
  resolution: IntentResolution | null;
  resolve: (prompt: string) => Promise<void>;
  status: ConstrueFormStatus;
}

export function useRHFConstrueForm(
  engine: ConstrueFormEngine,
  options?: UseRHFConstrueFormOptions
): UseRHFConstrueFormReturn {
  const { error, model, resolution, reset, resolve, status } = useConstrueForm(
    engine,
    { labels: options?.labels }
  );

  const form = useForm<Record<string, unknown>>({
    defaultValues: {} as DefaultValues<FieldValues>,
  });

  // watch() subscribes this hook to every change, so rules re-run on each edit.
  const [loaded, setLoaded] = useState<IntentResolution | null>(null);
  const formValues = form.watch();
  // Until the effect below has loaded the new resolution into the form, the
  // form still holds stale values; evaluate rules on the incoming ones to
  // avoid a one-frame flash of wrong fields.
  const values =
    resolution !== null && loaded !== resolution
      ? resolution.values
      : formValues;
  const { hiddenFields, requiredFields } = useLiveRules(model, values);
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
      form.reset(resolution.values as DefaultValues<FieldValues>);
      setLoaded(resolution);
    }
  }, [status, resolution, loaded, form]);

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
    requiredFields,
    reset,
    resolution,
    resolve,
    status,
    submitError: submission.submitError,
  };
}
