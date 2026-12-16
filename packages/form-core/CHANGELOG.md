# @construe/form-core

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
