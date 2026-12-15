#!/usr/bin/env node
import { createConstrueForm } from "@construe/engine";
import type { AuthConfig } from "./auth.js";
import { loadConfig } from "./config.js";
import type { CorsConfig } from "./cors.js";
import { createServer } from "./create-server.js";
import { loadModels } from "./load-models.js";

async function main(): Promise<void> {
  const config = loadConfig();

  if (!config.authToken) {
    process.stderr.write(
      "WARNING: running WITHOUT authentication (CONSTRUE_ALLOW_NO_AUTH=true). " +
        "Anyone who can reach this port can spend your LLM tokens.\n"
    );
  }

  const models = await loadModels(config.modelsPath);

  const providerMap = {
    openai: () =>
      import("@construe/provider-openai").then((m) =>
        m.openaiProvider({ apiKey: config.apiKey })
      ),
    anthropic: () =>
      import("@construe/provider-anthropic").then((m) =>
        m.anthropicProvider({ apiKey: config.apiKey })
      ),
    google: () =>
      import("@construe/provider-google").then((m) =>
        m.googleProvider({ apiKey: config.apiKey })
      ),
    ollama: () =>
      import("@construe/provider-ollama").then((m) =>
        m.ollamaProvider({
          model: "llama3.2",
          ...(config.ollamaBaseUrl ? { baseUrl: config.ollamaBaseUrl } : {}),
        })
      ),
  };

  const provider = await providerMap[config.provider]();

  const engine = createConstrueForm({ provider, models });

  const auth: AuthConfig = config.authToken
    ? { type: "bearer", token: config.authToken }
    : false;

  const cors: CorsConfig | undefined = config.corsOrigins
    ? { origin: config.corsOrigins }
    : undefined;

  // Provider SDK errors can echo request details; never log our own secrets.
  const secrets = [config.apiKey, config.authToken].filter(
    (v): v is string => typeof v === "string" && v.length > 0
  );
  const redact = (text: string): string =>
    secrets.reduce((acc, s) => acc.split(s).join("[redacted]"), text);

  const server = createServer({
    engine,
    onError: (err) => {
      const text =
        err instanceof Error ? `${err.name}: ${err.message}` : "error";
      process.stderr.write(`${redact(text)}\n`);
    },
    port: config.port,
    host: config.host,
    path: config.path,
    auth,
    allowUnauthenticatedNonLoopback: config.allowPublicNoAuth,
    maxConcurrent: config.maxConcurrent,
    ...(cors === undefined ? {} : { cors }),
  });

  await server.listen();

  process.stdout.write(
    `@construe/server-http listening on http://${config.host}:${server.port}${config.path}\n`
  );

  let shuttingDown = false;
  function shutdown(): void {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    server
      .close()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  }

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`Fatal error: ${message}\n`);
  process.exit(1);
});
