import {
  NO_SUBMISSION_ERRORS,
  runSubmission,
  type SubmissionErrors,
} from "@construe/form-core";
import { useCallback, useRef, useState } from "react";
import type { ConstrueFormLabels } from "./labels.js";
import type { FormModel } from "./types.js";

export interface UseSubmissionInput {
  hiddenFields: ReadonlySet<string>;
  labels: ConstrueFormLabels;
  model: FormModel | null | undefined;
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  onSubmitError?: ((error: unknown) => void) | undefined;
  requiredFields: ReadonlySet<string>;
}

export interface UseSubmissionReturn extends SubmissionErrors {
  clearErrors: () => void;
  clearFieldError: (fieldId: string) => void;
  isSubmitting: boolean;
  submit: (values: Record<string, unknown>) => Promise<void>;
}

/**
 * Shared submit pipeline for all renderers: validate, call onSubmit, and turn a
 * rejected onSubmit into state instead of an unhandled rejection.
 */
export function useSubmission(input: UseSubmissionInput): UseSubmissionReturn {
  const [errors, setErrors] = useState<SubmissionErrors>(NO_SUBMISSION_ERRORS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const busy = useRef(false);
  const latest = useRef(input);
  latest.current = input;

  const submit = useCallback(async (values: Record<string, unknown>) => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setIsSubmitting(true);
    const { model, ...rest } = latest.current;
    try {
      if (model) {
        await runSubmission({ ...rest, model, values }, setErrors);
      }
    } finally {
      busy.current = false;
      setIsSubmitting(false);
    }
  }, []);

  const clearErrors = useCallback(() => setErrors(NO_SUBMISSION_ERRORS), []);

  const clearFieldError = useCallback((fieldId: string) => {
    setErrors((prev) => {
      if (!(fieldId in prev.fieldErrors)) {
        return prev;
      }
      const { [fieldId]: _removed, ...rest } = prev.fieldErrors;
      return { ...prev, fieldErrors: rest };
    });
  }, []);

  return { ...errors, clearErrors, clearFieldError, isSubmitting, submit };
}
