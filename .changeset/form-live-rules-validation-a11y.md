---
"@construe/form": minor
"@construe/adapter-tanstack-form": minor
"@construe/adapter-react-hook-form": minor
---

Form runtime hardening. Conditional rules (show/hide/require/unrequire) are now re-evaluated against the current values on every change in all three renderers and hooks, instead of being frozen at resolve time. The base `<ConstrueForm>` now validates on submit (required fields plus the model schema) and shows per-field errors; hidden fields never block submit and their values are stripped from the submitted payload. Default renderers and form shells gain unique per-instance ids, `aria-required`/`aria-invalid`/`aria-describedby`, `role="alert"` errors, a `role="status"` loading state and a visible required indicator. Additive API: `labels` and `onSubmitError` props, `isSubmitting`/`submitError`/`fieldErrors` from the hooks, abortable `resolve()` that ignores stale responses, and shared `useLiveRules`, `useSubmission`, `validateSubmission`, `FieldFrame` helpers exported from `@construe/form`. Custom field components receive extra optional `id`, `invalid` and `errorId` props and should use `id` instead of `field.id`; forms now set `noValidate` so native browser validation no longer pre-empts the accessible messages.
