---
"@construe/engine": major
"@construe/form": major
"@construe/shared": major
"@construe/client": major
"@construe/server": major
"@construe/server-http": major
"@construe/query": major
"@construe/provider-vercel": major
"@construe/provider-openai": major
"@construe/provider-anthropic": major
"@construe/provider-google": major
"@construe/provider-ollama": major
"@construe/adapter-tanstack-form": major
"@construe/adapter-react-hook-form": major
"@construe/debug-ui": major
"@construe/test": major
---

Rename to Construe family: extract reusable `@construe/engine` kernel, rename core→engine and react→form, add `@construe/provider-vercel` and scaffold `@construe/query`.

This is a breaking release. The npm scope is now `@construe/*`. The former `@construe/core` package is renamed to `@construe/engine` (a reusable intent→structured-output kernel) and `@construe/react` is renamed to `@construe/form`. Two new packages are introduced: `@construe/provider-vercel` (Vercel AI SDK provider) and `@construe/query` (scaffold). Consumers must update all imports to the new package names.
