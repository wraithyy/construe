---
"@construe/adapter-tanstack-form": minor
---

Support TanStack Form 1.x. BREAKING for 0.x users: the peer range of `@tanstack/react-form` is now `>=1.0.0`, so TanStack Form 0.x is no longer supported. An emptied number input now sends `undefined` (as the base renderer and the React Hook Form adapter do) instead of `NaN`.
