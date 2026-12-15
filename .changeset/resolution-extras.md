---
"@construe/engine": minor
"@construe/shared": minor
"@construe/form": minor
"@construe/client": minor
"@construe/adapter-tanstack-form": minor
"@construe/adapter-react-hook-form": minor
"@construe/test": minor
---

Extras: developer-declared outputs that ride along with a resolution.
`createConstrueForm({ extras: [{ id, instruction, type?, options?, maxLength? }] })`
asks the model for them in the same call and returns the whitelisted values in
`resolution.extras`. `text` extras are stripped of control, zero-width and bidi characters and
truncated; `enum` extras must match one of `options`; undeclared keys are
dropped and malformed extras never fail or escalate a resolution. The system
prompt is unchanged when no extras are configured.

`ConstrueForm`, `TanStackConstrueForm` and `RHFConstrueForm` accept `hintExtra`,
the id of an extra to render as plain text above the form. `mockProvider`
accepts `extras`. `ModelTask` gains `omitFieldRelevance`.
