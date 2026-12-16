# @construe/react

## 0.3.0

### Minor Changes

- aaf2b5d: New package `@construe/form-core`: the form logic without React, for plain
  TypeScript, Angular, Solid, Vue, Svelte and other UI stacks.

  `createFormController(engine, options)` returns a store-like controller
  (`getState`, `subscribe`, `resolve`, `refine`, `updateValue`, `setValues`,
  `submit`, `reset`, `setIntentText`, `destroy`) with immutable state snapshots:
  status, model, values, visible fields, live rule results, validation errors and
  live suggestions.

  The pure pieces moved there from `@construe/form` (`validateSubmission`,
  `pickFieldValues`, `suggestionLines`, `pickHintExtra`, labels and the
  `FormModel` / `FieldDefinition` types). `@construe/form` re-exports all of them,
  so existing imports keep working, and now depends on `@construe/form-core`.

  `useConstrueForm`, `useIntentSuggestion` and `useSubmission` are now thin React
  bindings over the core (`createFormController`, `createSuggestionWatcher`,
  `runSubmission`), so the logic exists once. Behaviour is unchanged, with one
  fix: an `engine` prop that is a new object on every render no longer re-runs a
  controlled `prompt`. The `@construe/form` size budget goes from 7 kB to 8 kB
  (the bundle is 7.46 kB).

### Patch Changes

- Updated dependencies [aaf2b5d]
  - @construe/form-core@0.3.0

## 0.2.0

### Minor Changes

- 7586d7d: Rename to Construe family: extract reusable `@construe/engine` kernel, rename core→engine and react→form, add `@construe/provider-vercel` and scaffold `@construe/query`.

  This is a breaking release. The npm scope is now `@construe/*`. The former `@construe/core` package is renamed to `@construe/engine` (a reusable intent→structured-output kernel) and `@construe/react` is renamed to `@construe/form`. Two new packages are introduced: `@construe/provider-vercel` (Vercel AI SDK provider) and `@construe/query` (scaffold). Consumers must update all imports to the new package names.

- 0c433b5: Form runtime hardening. Conditional rules (show/hide/require/unrequire) are now re-evaluated against the current values on every change in all three renderers and hooks, instead of being frozen at resolve time. The base `<ConstrueForm>` now validates on submit (required fields plus the model schema) and shows per-field errors; hidden fields never block submit and their values are stripped from the submitted payload. Default renderers and form shells gain unique per-instance ids, `aria-required`/`aria-invalid`/`aria-describedby`, `role="alert"` errors, a `role="status"` loading state and a visible required indicator. Additive API: `labels` and `onSubmitError` props, `isSubmitting`/`submitError`/`fieldErrors` from the hooks, abortable `resolve()` that ignores stale responses, and shared `useLiveRules`, `useSubmission`, `validateSubmission`, `FieldFrame` helpers exported from `@construe/form`. Custom field components receive extra optional `id`, `invalid` and `errorId` props and should use `id` instead of `field.id`; forms now set `noValidate` so native browser validation no longer pre-empts the accessible messages.

  Further hardening: an emptied number input now means "no value" (`undefined` in the base renderer and react-hook-form adapter, `NaN` in the TanStack adapter because TanStack Form restores defaults for `undefined`); `validateSubmission` treats `NaN` as absent instead of passing it to the schema or submitting `0`. The submitted payload and the seeded form state contain only declared field ids of the model (model output is untrusted; `__proto__`/`constructor`/`prototype` are never copied), and when a schema succeeds its parsed output is submitted minus hidden keys; if the schema fails only on hidden fields the raw visible values are submitted. Schema issues on a key that is not a visible model field are shown as form-level errors instead of silently blocking submit. `reset()` and `resolve()` clear previous field, form and submit errors (`useSubmission` gains `clearErrors`). `resolve(prompt, { context })` forwards the optional `context` to the engine in the base hook and both adapter hooks; `pickFieldValues` is exported. `@construe/debug-ui`: the panel renders nothing when `process.env.NODE_ENV === "production"` unless the new `enableInProduction` prop is set.

  Intent input and follow-ups. `<ConstrueForm>`, `<TanStackConstrueForm>` and `<RHFConstrueForm>` previously rendered an empty div when no `prompt` prop was given, so there was no way to type an intent. They now render a labelled textarea and submit button (Enter submits) above the form, and keep it there so the user can re-prompt; with a `prompt` prop (including `""`) they stay controlled and render no input. New labels `promptLabel`, `promptPlaceholder` and `promptSubmit`, and an exported `IntentInput` component, are shared by all three. New `refine(prompt, { context? })` on `useConstrueForm`, `useTanStackConstrueForm` and `useRHFConstrueForm`: it sends `currentModelId` and `currentValues` (visible declared values) as `context` and, when the engine returns the same model, merges the result over the current values instead of replacing them, so "actually make it Friday" no longer clears every other field; if the model changes or nothing is resolved yet it behaves like `resolve`. It shares `resolve`'s abort and stale-response protection. Over `@construe/client` the server must enable `allowClientContext` for the model to see the current values; the merge works without it. `UseConstrueFormOptions` gains `getCurrentValues` for adapters whose live values sit outside the base hook.

- ec92ec6: Live suggestions while the user types. The new `@construe/suggest` package
  provides `createConstrueSuggest({ provider, models, extras?, maxMissing? })`, a
  light mode with a single provider and no escalation that returns
  `{ modelId, confidence, missingFields, extras? }`.

  - `@construe/server`: `createConstrueSuggestRoute` and
    `createConstrueSuggestServerFnHandlers`; client `context` is never accepted and the
    prompt is capped at 500 characters by default.
  - `@construe/server-http`: `createServer({ suggest: { engine, path? } })` serves
    suggestions behind the same auth and CORS gates, with its own in-flight
    limit (`suggest.maxConcurrent`).
  - `@construe/client`: `createClientConstrueSuggest({ endpoint })`.
  - `@construe/form`: `useIntentSuggestion`, `useSuggestionHint`,
    `IntentSuggestionHint`, the `suggest` prop on `ConstrueForm` (also on both
    adapter components), `IntentInput` props `hint` and `onTextChange`, and the
    labels `suggestionModel` and `suggestionMissing`.

  The endpoint is called on every typing pause: put it behind `authorize` with
  rate limiting.

- ec92ec6: Extras: developer-declared outputs that ride along with a resolution.
  `createConstrueForm({ extras: [{ id, instruction, type?, options?, maxLength? }] })`
  asks the model for them in the same call and returns the whitelisted values in
  `resolution.extras`. `text` extras are stripped of control, zero-width and bidi characters and
  truncated; `enum` extras must match one of `options`; undeclared keys are
  dropped and malformed extras never fail or escalate a resolution. The system
  prompt is unchanged when no extras are configured.

  `ConstrueForm`, `TanStackConstrueForm` and `RHFConstrueForm` accept `hintExtra`,
  the id of an extra to render as plain text above the form. `mockProvider`
  accepts `extras`. `ModelTask` gains `omitFieldRelevance`.

- ec92ec6: Rule conditions `in` and `notIn`, and a hidden-controller cascade.

  - `when("field").in([...])`, `.notIn([...])` and `.is(value)` join the existing
    `when("field", value)`. `notIn` is true for an empty value, so "show X only
    when F is A or B" is one rule: `when("F").notIn(["A", "B"]).hide("X")`. For a
    multiselect value, `in` matches when any selected item is a candidate.
    `RuleCondition` gains an optional `operator`; rules built with
    `when("field", value)` serialise exactly as before.

  Behaviour change: when a rule's controller field is itself hidden, the targets
  of its `hide` rules are now hidden too (transitively) instead of reappearing,
  and a hidden field is never required. The `show`, `require` and `unrequire`
  rules of a hidden controller are still ignored. Models that relied on a
  dependent field popping back into view when its controller was hidden need an
  explicit `show` rule from a visible controller.

### Patch Changes

- Updated dependencies [7586d7d]
- Updated dependencies [0c433b5]
- Updated dependencies [ec92ec6]
- Updated dependencies [ec92ec6]
- Updated dependencies [ec92ec6]
- Updated dependencies [ec92ec6]
  - @construe/engine@0.2.0
  - @construe/shared@0.2.0

## 0.1.0

### Minor Changes

- 25962cd: Initial public release. Full feature set: intent resolution engine with confidence tier routing, conditional rules DSL, Standard Schema validation, TanStack Form and React Hook Form adapters, four AI providers (OpenAI, Anthropic, Google, Ollama), debug UI panel, server-side proxy helper, and test utilities.

### Patch Changes

- First release
- Updated dependencies [25962cd]
- Updated dependencies
  - @construe/core@0.1.0
  - @construe/shared@0.1.0
