---
"@construe/query": minor
---

`createConstrueQuery` accepts `models` (several query models, for example one
per table) as an alternative to `model`. The provider picks the matching model
and the new `engine.resolve(input)` returns `{ modelId, spec }`, with the spec
validated against that model. Naming an unregistered model rejects with
`UNKNOWN_MODEL`, or escalates to the next tier when tiers are configured.
`engine.parse` is unchanged.
