import { z } from "zod";

export interface ServerConfig {
  apiKey: string;
  authToken: string | undefined;
  corsOrigins: string[] | undefined;
  host: string;
  logLevel: "debug" | "info" | "warn" | "error";
  modelsPath: string;
  ollamaBaseUrl: string | undefined;
  path: string;
  port: number;
  provider: "openai" | "anthropic" | "google" | "ollama";
}

const providerSchema = z.enum(["openai", "anthropic", "google", "ollama"]);

function resolveApiKey(
  provider: "openai" | "anthropic" | "google" | "ollama",
  env: NodeJS.ProcessEnv
): string {
  const providerKeyMap: Record<string, string | undefined> = {
    openai: env.OPENAI_API_KEY,
    anthropic: env.ANTHROPIC_API_KEY,
    google: env.GOOGLE_API_KEY,
    ollama: undefined,
  };
  const providerKey = providerKeyMap[provider];
  const fallback = env.CONSTRUE_API_KEY;
  const resolved = providerKey ?? fallback ?? "";
  return resolved;
}

function parseCorsOrigins(raw: string | undefined): string[] | undefined {
  if (!raw) {
    return;
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const envSchema = z.object({
  CONSTRUE_PROVIDER: z
    .string()
    .optional()
    .default("openai")
    .pipe(providerSchema),
  CONSTRUE_MODELS_PATH: z.string().min(1, "CONSTRUE_MODELS_PATH is required"),
  CONSTRUE_PORT: z.coerce.number().int().positive().default(3001),
  CONSTRUE_HOST: z.string().optional().default("0.0.0.0"),
  CONSTRUE_PATH: z.string().optional().default("/api/intent"),
  CONSTRUE_AUTH_TOKEN: z.string().optional(),
  CONSTRUE_CORS_ORIGIN: z.string().optional(),
  CONSTRUE_OLLAMA_BASE_URL: z.string().url().optional(),
  CONSTRUE_LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error"])
    .optional()
    .default("info"),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const missing = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join(", ");
    process.stderr.write(`Configuration error — ${missing}\n`);
    process.exit(1);
  }

  const data = result.data;
  const provider = data.CONSTRUE_PROVIDER;
  const apiKey = resolveApiKey(provider, env);

  if (provider !== "ollama" && !apiKey) {
    process.stderr.write(
      `Configuration error — API key required for provider "${provider}". ` +
        `Set ${provider.toUpperCase()}_API_KEY or CONSTRUE_API_KEY.\n`
    );
    process.exit(1);
  }

  return {
    provider,
    apiKey,
    ollamaBaseUrl: data.CONSTRUE_OLLAMA_BASE_URL,
    modelsPath: data.CONSTRUE_MODELS_PATH,
    port: data.CONSTRUE_PORT,
    host: data.CONSTRUE_HOST,
    path: data.CONSTRUE_PATH,
    authToken: data.CONSTRUE_AUTH_TOKEN,
    corsOrigins: parseCorsOrigins(data.CONSTRUE_CORS_ORIGIN),
    logLevel: data.CONSTRUE_LOG_LEVEL,
  };
}
