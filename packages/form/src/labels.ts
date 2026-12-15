/** Overridable UI strings. Pass a partial object via the `labels` prop to localize. */
export interface ConstrueFormLabels {
  loading: string;
  promptLabel: string;
  promptPlaceholder: string;
  promptSubmit: string;
  required: (fieldLabel: string) => string;
  resolveFailed: string;
  selectPlaceholder: string;
  submit: string;
  submitFailed: string;
  submitting: string;
}

export const DEFAULT_LABELS: ConstrueFormLabels = {
  loading: "Loading…",
  promptLabel: "Describe what you need",
  promptPlaceholder: "e.g. Report a car accident that happened yesterday",
  promptSubmit: "Generate",
  required: (fieldLabel) => `${fieldLabel} is required`,
  resolveFailed: "Unknown error",
  selectPlaceholder: "-- select --",
  submit: "Submit",
  submitFailed: "Submission failed. Please try again.",
  submitting: "Submitting…",
};

export function resolveLabels(
  labels?: Partial<ConstrueFormLabels>
): ConstrueFormLabels {
  return { ...DEFAULT_LABELS, ...labels };
}
