# Security Policy

## Supported versions

Construe is pre-1.0. Only the latest minor release line (the highest `0.x` version
published to npm) receives security fixes. Older `0.x` minors do not.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub Security Advisories:

<https://github.com/wraithyy/construe/security/advisories/new>

Do not open a public issue or pull request for a suspected vulnerability. Include:

- the affected package(s) and version(s);
- a description of the impact and the conditions needed to trigger it;
- steps or a minimal proof of concept to reproduce it;
- any suggested mitigation, if you have one.

Please keep the details private until a fix is released.

## Scope

In scope:

- the `@construe/*` packages in this repository (engine, form, query, adapters,
  providers, server, client, server-http, shared, debug-ui, test);
- the documentation site when it shows unsafe code that a reader would copy.

Out of scope:

- vulnerabilities in third-party AI providers, SDKs or frameworks, which should be
  reported to their maintainers;
- the security of an application built on Construe, including its authentication,
  authorization and rate limiting, unless the defect is in Construe's own handler;
- denial of service that only comes from sending many requests to a route you have
  left unauthenticated and unlimited (see below);
- prompt injection that makes a model return a wrong but schema-valid value. This
  is a known limitation described below, not a vulnerability by itself.

## Security model in brief

- **The HTTP route is unauthenticated and not rate limited by default.** Every
  accepted request spends LLM tokens. Deployers must add authentication (the
  `authorize` hook, or middleware) and rate limiting in front of it. The
  `server-http` sidecar requires a bearer token unless it is explicitly disabled.
- **Prompts and metadata leave the process.** The user's prompt, the registered
  model and field descriptions, and any `context` are sent to the configured AI
  provider. Deployers are responsible for the provider's data terms.
- **Model output is untrusted.** Replies are parsed against a fixed envelope,
  limited to the model's declared fields, and validated against the model schema.
  The engine never executes model output. The form renders with components the
  application provides, and query specs are turned into parameterized SQL.
- **Prompt injection cannot be ruled out.** Validation limits the shape and types of
  what a model can return, not its meaning. Applications must treat resolved values
  as user input and validate them again on the server.
- **Provider keys belong on the server.** The browser client holds no key. Keys
  are scrubbed from provider error messages, and the HTTP route returns fixed error
  messages rather than provider text.

The full guidance, including a production checklist, is in the
[security guide](https://wraithyy.github.io/construe/deploy/security/).
