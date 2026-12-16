import type { ConstrueFormLabels } from "./labels.js";
import type { FormModel } from "./types.js";
import { validateSubmission } from "./validate-submission.js";

export interface SubmissionErrors {
  fieldErrors: Record<string, string>;
  formErrors: string[];
  submitError: string | null;
}

export const NO_SUBMISSION_ERRORS: SubmissionErrors = {
  fieldErrors: {},
  formErrors: [],
  submitError: null,
};

export interface SubmissionInput {
  hiddenFields: ReadonlySet<string>;
  labels: ConstrueFormLabels;
  model: FormModel;
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  onSubmitError?: ((error: unknown) => void) | undefined;
  requiredFields: ReadonlySet<string>;
  values: Record<string, unknown>;
}

/**
 * The submit pipeline shared by every renderer: validate, call onSubmit, and
 * turn a rejected onSubmit into reported errors instead of an unhandled
 * rejection. `report` may be called before onSubmit settles, so stale
 * validation errors disappear while the submit is in flight.
 */
export async function runSubmission(
  input: SubmissionInput,
  report: (errors: SubmissionErrors) => void
): Promise<void> {
  try {
    const result = await validateSubmission(
      input.model,
      input.values,
      input.hiddenFields,
      input.requiredFields,
      input.labels
    );
    if (!result.ok) {
      report({
        ...NO_SUBMISSION_ERRORS,
        fieldErrors: result.fieldErrors,
        formErrors: result.formErrors,
      });
      return;
    }
    report(NO_SUBMISSION_ERRORS);
    await input.onSubmit?.(result.values);
  } catch (err) {
    // Generic text on purpose: raw error messages may carry internals.
    report({
      ...NO_SUBMISSION_ERRORS,
      submitError: input.labels.submitFailed,
    });
    try {
      input.onSubmitError?.(err);
    } catch {
      // An error handler that throws must not turn submit into a rejection.
    }
  }
}
