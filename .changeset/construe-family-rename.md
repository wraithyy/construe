---
"@construe/engine": minor
"@construe/form": minor
"@construe/shared": minor
"@construe/client": minor
"@construe/server": minor
"@construe/server-http": minor
"@construe/query": minor
"@construe/provider-vercel": minor
"@construe/provider-openai": minor
"@construe/provider-anthropic": minor
"@construe/provider-google": minor
"@construe/provider-ollama": minor
"@construe/adapter-tanstack-form": minor
"@construe/adapter-react-hook-form": minor
"@construe/debug-ui": minor
"@construe/test": minor
---

Rename to Construe family: extract reusable `@construe/engine` kernel, rename core→engine and react→form, add `@construe/provider-vercel` and scaffold `@construe/query`.

This is a breaking release. The npm scope is now `@construe/*`. The former `@construe/core` package is renamed to `@construe/engine` (a reusable intent→structured-output kernel) and `@construe/react` is renamed to `@construe/form`. Two new packages are introduced: `@construe/provider-vercel` (Vercel AI SDK provider) and `@construe/query` (scaffold). Consumers must update all imports to the new package names.
